import hashlib
import json
import secrets
from datetime import timedelta
from django.db import transaction
from django.core.serializers.json import DjangoJSONEncoder
from django.db.models import F
from django.utils import timezone
from rest_framework.exceptions import APIException, ValidationError
from .models import Activity, Notification, Project, Task


class Conflict(APIException):
    status_code = 409
    default_detail = "O quadro foi alterado. Atualize e tente novamente."


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def random_token():
    token = secrets.token_urlsafe(32)
    return token, digest(token)


def audit(user, task, action, detail=None):
    safe_detail = json.loads(json.dumps(detail or {}, cls=DjangoJSONEncoder))
    Activity.objects.create(
        organization=task.project.organization,
        task=task,
        actor=user,
        action=action,
        detail=safe_detail,
    )


def notify(task, message, kind, exclude=None):
    recipients = set(task.project.participants.values_list("id", flat=True))
    if task.assignee_id:
        recipients.add(task.assignee_id)
    if task.project.owner_id:
        recipients.add(task.project.owner_id)
    recipients.discard(exclude)
    # Membership is checked again: removed users must not receive new data.
    recipients &= set(
        task.project.organization.members.values_list("user_id", flat=True)
    )
    Notification.objects.bulk_create(
        [
            Notification(
                organization=task.project.organization,
                task=task,
                user_id=user,
                message=message,
                kind=kind,
            )
            for user in recipients
        ]
    )


@transaction.atomic
def move_task(user, task_id, column_id, position, version, board_version):
    initial = Task.objects.get(id=task_id)
    project = Project.objects.select_for_update().get(id=initial.project_id)
    task = Task.objects.select_for_update().get(id=task_id)
    if project.archived:
        raise ValidationError("Projeto arquivado.")
    if task.version != version or project.board_version != board_version:
        raise Conflict()
    column = project.columns.filter(id=column_id).first()
    if not column:
        raise ValidationError("Coluna de outro projeto.")
    if column.done and task.dependencies.filter(completed_at__isnull=True).exists():
        raise ValidationError("Conclua as dependências primeiro.")
    old_column = task.column_id
    destination = list(
        project.tasks.filter(column=column)
        .exclude(id=task.id)
        .order_by("position", "created_at")
    )
    if position < 0 or position > len(destination):
        raise ValidationError("Posição inválida.")
    destination.insert(position, task)
    for index, item in enumerate(destination):
        item.position = index
        if item.id == task.id:
            item.column = column
            item.completed_at = (
                (item.completed_at or timezone.now()) if column.done else None
            )
        item.version += 1
    Task.objects.bulk_update(
        destination, ["position", "column", "completed_at", "version"]
    )
    if old_column != column.id:
        source = list(
            project.tasks.filter(column_id=old_column).order_by(
                "position", "created_at"
            )
        )
        for index, item in enumerate(source):
            item.position = index
            item.version += 1
        Task.objects.bulk_update(source, ["position", "version"])
    project.board_version += 1
    project.save(update_fields=["board_version"])
    audit(user, task, "TASK_MOVED", {"column": str(column.id), "position": position})
    notify(task, f"{task.title}: {column.name}", "STATUS", user.id)
    task.refresh_from_db()
    return task


@transaction.atomic
def set_dependencies(user, task, ids):
    Project.objects.select_for_update().get(id=task.project_id)
    dependencies = list(Task.objects.filter(id__in=ids, project=task.project))
    if len(dependencies) != len(set(ids)):
        raise ValidationError("Dependência inválida ou de outro projeto.")
    for dependency in dependencies:
        frontier = [dependency]
        visited = set()
        while frontier:
            node = frontier.pop()
            if node.id == task.id:
                raise ValidationError("Dependência circular.")
            if node.id not in visited:
                visited.add(node.id)
                frontier.extend(node.dependencies.all())
    if task.completed_at and any(not item.completed_at for item in dependencies):
        raise ValidationError(
            "Tarefa concluída não pode depender de trabalho pendente."
        )
    task.dependencies.set(dependencies)
    audit(user, task, "DEPENDENCIES_UPDATED", {"ids": list(map(str, ids))})


def deadline_notifications():
    from .models import RequestLimit

    RequestLimit.objects.filter(expires_at__lt=timezone.now()).delete()
    today = timezone.localdate()
    count = 0
    for task in Task.objects.filter(
        completed_at__isnull=True,
        project__archived=False,
        due_date__lte=today + timedelta(days=2),
        assignee__isnull=False,
    ).select_related("project"):
        if not task.project.organization.members.filter(
            user_id=task.assignee_id
        ).exists():
            continue
        kind = "OVERDUE" if task.due_date < today else "DUE_SOON"
        _, created = Notification.objects.get_or_create(
            user_id=task.assignee_id,
            task=task,
            kind=kind,
            defaults={
                "organization_id": task.project.organization_id,
                "message": f"{task.title}: {'atrasada' if kind == 'OVERDUE' else 'prazo próximo'}",
            },
        )
        count += int(created)
    return count


def revoke_sessions(user):
    type(user).objects.filter(id=user.id).update(token_version=F("token_version") + 1)
