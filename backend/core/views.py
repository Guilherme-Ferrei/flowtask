import io
from datetime import timedelta
from pathlib import Path
from django.conf import settings
from django.core.mail import send_mail
from django.db import connection, transaction
from django.db.models import Avg, Count, DurationField, ExpressionWrapper, F, Max
from django.db.models.functions import TruncWeek
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from PIL import Image, UnidentifiedImageError
from rest_framework import serializers, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from .models import (
    Organization,
    Member,
    Invitation,
    Project,
    Column,
    Task,
    Subtask,
    Label,
    Attachment,
    Notification,
)
from .permissions import membership
from .filters import TaskFilter
from drf_spectacular.utils import extend_schema, OpenApiParameter
from .schema import (
    InviteSerializer,
    AcceptInviteSerializer,
    OrganizationIdSerializer,
    ReorderSerializer,
    MoveSerializer,
    DependenciesSerializer,
    UploadSerializer,
    AnalyticsSerializer,
    HealthSerializer,
    MessageSerializer,
)
from .serializers import (
    OrganizationSerializer,
    MemberSerializer,
    ProjectSerializer,
    ColumnSerializer,
    TaskSerializer,
    SubtaskSerializer,
    CommentSerializer,
    LabelSerializer,
    AttachmentSerializer,
    NotificationSerializer,
    ActivitySerializer,
)
from .services import (
    audit,
    notify,
    move_task,
    set_dependencies,
    random_token,
    digest,
    Conflict,
)


class OrganizationViewSet(viewsets.ModelViewSet):
    serializer_class = OrganizationSerializer
    search_fields = ["name"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Organization.objects.none()
        return Organization.objects.filter(members__user=self.request.user)

    @transaction.atomic
    def perform_create(self, serializer):
        org = serializer.save()
        Member.objects.create(organization=org, user=self.request.user, role="ADMIN")

    def perform_update(self, serializer):
        membership(self.request.user, serializer.instance, admin=True)
        serializer.save()

    def destroy(self, request, *args, **kwargs):
        raise PermissionDenied("Organizações não podem ser excluídas pela API.")

    @extend_schema(responses=MemberSerializer(many=True))
    @action(detail=True, methods=["get"])
    def members(self, request, pk=None):
        org = self.get_object()
        return Response(
            MemberSerializer(
                org.members.select_related("user").order_by("user__name"), many=True
            ).data
        )

    @extend_schema(request=InviteSerializer, responses={201: MessageSerializer})
    @action(detail=True, methods=["post"])
    def invite(self, request, pk=None):
        org = self.get_object()
        membership(request.user, org, admin=True)
        email = (
            serializers.EmailField().run_validation(request.data.get("email")).lower()
        )
        role = serializers.ChoiceField(choices=["MANAGER", "MEMBER"]).run_validation(
            request.data.get("role", "MEMBER")
        )
        if org.members.filter(user__email=email).exists():
            raise ValidationError("Usuário já pertence à organização.")
        token, hashed = random_token()
        Invitation.objects.create(
            organization=org,
            email=email,
            role=role,
            token_hash=hashed,
            expires_at=timezone.now() + timedelta(days=7),
        )
        send_mail(
            f"Convite — {org.name}",
            f"{settings.FRONTEND_URL}/invitations?token={token}",
            settings.DEFAULT_FROM_EMAIL,
            [email],
        )
        return Response({"detail": "Convite enviado."}, status=201)

    @extend_schema(
        parameters=[OpenApiParameter("member_id", int, OpenApiParameter.PATH)],
        request=MemberSerializer,
        responses=MemberSerializer,
    )
    @action(
        detail=True,
        methods=["patch", "delete"],
        url_path=r"members/(?P<member_id>\d+)",
    )
    @transaction.atomic
    def member(self, request, pk=None, member_id=None):
        org = self.get_object()
        Organization.objects.select_for_update().get(pk=org.pk)
        membership(request.user, org, admin=True)
        member = get_object_or_404(Member, id=member_id, organization=org)
        new_role = request.data.get("role") if request.method == "PATCH" else None
        if (
            member.role == "ADMIN"
            and new_role != "ADMIN"
            and org.members.filter(role="ADMIN").count() <= 1
        ):
            raise ValidationError("Mantenha pelo menos um administrador.")
        if request.method == "DELETE":
            # Remove project participation and assignments along with membership.
            for project in org.projects.filter(participants=member.user):
                project.participants.remove(member.user)
            org.projects.filter(owner=member.user).update(owner=None)
            Task.objects.filter(project__organization=org, assignee=member.user).update(
                assignee=None
            )
            Notification.objects.filter(user=member.user, organization=org).delete()
            member.delete()
            return Response(status=204)
        serializer = MemberSerializer(member, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


@extend_schema(request=AcceptInviteSerializer, responses=OrganizationIdSerializer)
@api_view(["POST"])
@transaction.atomic
def accept_invitation(request):
    token = serializers.CharField(max_length=200).run_validation(
        request.data.get("token")
    )
    invitation = get_object_or_404(
        Invitation.objects.select_for_update(),
        token_hash=digest(token),
        accepted=False,
        expires_at__gt=timezone.now(),
    )
    if invitation.email != request.user.email:
        raise PermissionDenied("Convite destinado a outro e-mail.")
    Member.objects.get_or_create(
        organization=invitation.organization,
        user=request.user,
        defaults={"role": invitation.role},
    )
    invitation.accepted = True
    invitation.save(update_fields=["accepted"])
    return Response({"organization": str(invitation.organization_id)})


class ProjectViewSet(viewsets.ModelViewSet):
    serializer_class = ProjectSerializer
    filterset_fields = ["organization", "archived", "status", "priority"]
    search_fields = ["name", "description"]
    ordering_fields = ["created_at", "name", "end_date"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Project.objects.none()
        return (
            Project.objects.filter(organization__members__user=self.request.user)
            .select_related("organization")
            .prefetch_related("participants")
        )

    @transaction.atomic
    def perform_create(self, serializer):
        project = serializer.save()
        for i, name in enumerate(
            ["A fazer", "Em andamento", "Em revisão", "Concluído"]
        ):
            Column.objects.create(project=project, name=name, position=i, done=i == 3)

    @transaction.atomic
    def perform_destroy(self, instance):
        membership(self.request.user, instance.organization, manage=True)
        # PROTECT prevents accidental deletion of a populated column; delete tasks first.
        instance.tasks.all().delete()
        instance.delete()

    @action(detail=True, methods=["get"])
    def board(self, request, pk=None):
        project = self.get_object()
        return Response(
            {
                "version": project.board_version,
                "columns": ColumnSerializer(project.columns.all(), many=True).data,
                "tasks": TaskSerializer(
                    project.tasks.select_related("assignee").prefetch_related(
                        "labels", "dependencies", "subtasks"
                    ),
                    many=True,
                ).data,
            }
        )

    @extend_schema(request=ReorderSerializer, responses=ReorderSerializer)
    @action(detail=True, methods=["post"], url_path="reorder-columns")
    @transaction.atomic
    def reorder_columns(self, request, pk=None):
        project = self.get_object()
        membership(request.user, project.organization, manage=True)
        project = Project.objects.select_for_update().get(id=project.id)
        version = serializers.IntegerField(min_value=0).run_validation(
            request.data.get("version")
        )
        if version != project.board_version:
            raise Conflict()
        ids = serializers.ListField(child=serializers.UUIDField()).run_validation(
            request.data.get("ids")
        )
        columns = list(project.columns.all())
        if len(ids) != len(set(ids)) or set(ids) != {c.id for c in columns}:
            raise ValidationError("Informe todas as colunas, sem repetição.")
        for column in columns:
            column.position = ids.index(column.id)
        Column.objects.bulk_update(columns, ["position"])
        project.board_version += 1
        project.save(update_fields=["board_version"])
        return Response({"version": project.board_version})


class ColumnViewSet(viewsets.ModelViewSet):
    serializer_class = ColumnSerializer
    filterset_fields = ["project"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Column.objects.none()
        return Column.objects.filter(
            project__organization__members__user=self.request.user
        ).select_related("project__organization")

    @transaction.atomic
    def perform_create(self, serializer):
        project = Project.objects.select_for_update().get(
            pk=serializer.validated_data["project"].pk
        )
        position = (project.columns.aggregate(value=Max("position"))["value"] or 0) + 1
        serializer.save(position=position)
        project.board_version += 1
        project.save(update_fields=["board_version"])

    @transaction.atomic
    def perform_update(self, serializer):
        column = serializer.instance
        project = Project.objects.select_for_update().get(id=column.project_id)
        if (
            "done" in serializer.validated_data
            and serializer.validated_data["done"] != column.done
            and column.tasks.exists()
        ):
            raise ValidationError(
                "Esvazie a coluna antes de alterar seu estado de conclusão."
            )
        serializer.save()
        project.board_version += 1
        project.save(update_fields=["board_version"])

    @transaction.atomic
    def perform_destroy(self, instance):
        membership(self.request.user, instance.project.organization, manage=True)
        project = Project.objects.select_for_update().get(id=instance.project_id)
        if instance.tasks.exists() or project.columns.count() <= 1:
            raise ValidationError(
                "A coluna deve estar vazia e o projeto precisa de outra coluna."
            )
        instance.delete()
        project.board_version += 1
        project.save(update_fields=["board_version"])


class LabelViewSet(viewsets.ModelViewSet):
    serializer_class = LabelSerializer
    filterset_fields = ["organization"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Label.objects.none()
        return Label.objects.filter(organization__members__user=self.request.user)

    def perform_destroy(self, instance):
        membership(self.request.user, instance.organization, manage=True)
        instance.delete()


class TaskViewSet(viewsets.ModelViewSet):
    serializer_class = TaskSerializer
    filterset_class = TaskFilter
    search_fields = ["title", "description"]
    ordering_fields = ["position", "created_at", "due_date", "title"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Task.objects.none()
        return (
            Task.objects.filter(project__organization__members__user=self.request.user)
            .select_related("project__organization", "column", "assignee")
            .prefetch_related("labels", "dependencies", "subtasks")
        )

    @transaction.atomic
    def perform_create(self, serializer):
        project = Project.objects.select_for_update().get(
            pk=serializer.validated_data["project"].pk
        )
        column = serializer.validated_data["column"]
        position = (
            project.tasks.filter(column=column).aggregate(value=Max("position"))[
                "value"
            ]
            or 0
        ) + 1
        task = serializer.save(
            position=position, completed_at=timezone.now() if column.done else None
        )
        project.board_version += 1
        project.save(update_fields=["board_version"])
        audit(self.request.user, task, "TASK_CREATED", {"title": task.title})
        notify(
            task, f"Tarefa atribuída: {task.title}", "ASSIGNED", self.request.user.id
        )

    @transaction.atomic
    def update(self, request, *args, **kwargs):
        initial = self.get_object()
        project = Project.objects.select_for_update().get(id=initial.project_id)
        task = Task.objects.select_for_update().get(id=initial.id)
        version = serializers.IntegerField(min_value=0).run_validation(
            request.data.get("version")
        )
        if version != task.version:
            raise Conflict()
        serializer = self.get_serializer(
            task, data=request.data, partial=kwargs.get("partial", False)
        )
        serializer.is_valid(raise_exception=True)
        changed = {key: str(value) for key, value in serializer.validated_data.items()}
        task = serializer.save(version=task.version + 1)
        project.board_version += 1
        project.save(update_fields=["board_version"])
        audit(request.user, task, "TASK_UPDATED", changed)
        notify(task, f"Tarefa atualizada: {task.title}", "UPDATED", request.user.id)
        return Response(serializer.data)

    @transaction.atomic
    def perform_destroy(self, instance):
        project = Project.objects.select_for_update().get(id=instance.project_id)
        instance.delete()
        project.board_version += 1
        project.save(update_fields=["board_version"])

    @extend_schema(request=MoveSerializer, responses=TaskSerializer)
    @action(detail=True, methods=["post"])
    def move(self, request, pk=None):
        task = self.get_object()
        fields = {
            "column": serializers.UUIDField(),
            "position": serializers.IntegerField(min_value=0),
            "version": serializers.IntegerField(min_value=0),
            "board_version": serializers.IntegerField(min_value=0),
        }
        values = {
            key: field.run_validation(request.data.get(key))
            for key, field in fields.items()
        }
        moved = move_task(
            request.user,
            task.id,
            values["column"],
            values["position"],
            values["version"],
            values["board_version"],
        )
        return Response(self.get_serializer(moved).data)

    @extend_schema(request=DependenciesSerializer, responses=TaskSerializer)
    @action(detail=True, methods=["put"])
    def dependencies(self, request, pk=None):
        task = self.get_object()
        ids = serializers.ListField(
            child=serializers.UUIDField(), max_length=100
        ).run_validation(request.data.get("ids"))
        set_dependencies(request.user, task, ids)
        return Response(self.get_serializer(task).data)

    @extend_schema(methods=["GET"], responses=SubtaskSerializer(many=True))
    @extend_schema(
        methods=["POST"], request=SubtaskSerializer, responses={201: SubtaskSerializer}
    )
    @action(detail=True, methods=["get", "post"])
    def checklist(self, request, pk=None):
        task = self.get_object()
        if request.method == "GET":
            return Response(SubtaskSerializer(task.subtasks.all(), many=True).data)
        serializer = SubtaskSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(task=task)
        audit(request.user, task, "CHECKLIST_ADDED")
        return Response(serializer.data, status=201)

    @extend_schema(
        parameters=[OpenApiParameter("item_id", str, OpenApiParameter.PATH)],
        request=SubtaskSerializer,
        responses=SubtaskSerializer,
    )
    @action(
        detail=True,
        methods=["patch", "delete"],
        url_path=r"checklist/(?P<item_id>[^/.]+)",
    )
    def checklist_item(self, request, pk=None, item_id=None):
        task = self.get_object()
        item = get_object_or_404(Subtask, id=item_id, task=task)
        if request.method == "DELETE":
            item.delete()
            audit(request.user, task, "CHECKLIST_DELETED")
            return Response(status=204)
        serializer = SubtaskSerializer(item, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        audit(request.user, task, "CHECKLIST_UPDATED", serializer.data)
        return Response(serializer.data)

    @extend_schema(request=CommentSerializer, responses=CommentSerializer(many=True))
    @action(detail=True, methods=["get", "post"])
    def comments(self, request, pk=None):
        task = self.get_object()
        if request.method == "GET":
            page = self.paginate_queryset(task.comments.select_related("author"))
            return self.get_paginated_response(CommentSerializer(page, many=True).data)
        serializer = CommentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(task=task, author=request.user)
        audit(request.user, task, "COMMENT_ADDED")
        notify(task, f"Novo comentário em {task.title}", "COMMENT", request.user.id)
        return Response(serializer.data, status=201)

    @extend_schema(responses=ActivitySerializer(many=True))
    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        task = self.get_object()
        page = self.paginate_queryset(task.activities.select_related("actor"))
        return self.get_paginated_response(ActivitySerializer(page, many=True).data)

    @extend_schema(
        methods=["GET"],
        responses=AttachmentSerializer(many=True),
        operation_id="task_attachment_list",
    )
    @extend_schema(
        methods=["POST"],
        request={"multipart/form-data": UploadSerializer},
        responses={201: AttachmentSerializer},
    )
    @action(detail=True, methods=["get", "post"])
    def attachments(self, request, pk=None):
        task = self.get_object()
        if request.method == "GET":
            return Response(
                AttachmentSerializer(task.attachments.all(), many=True).data
            )
        upload = request.FILES.get("file")
        if not upload or not 0 < upload.size <= 5 * 1024 * 1024:
            raise ValidationError("Envie um arquivo de até 5 MB.")
        suffix = Path(upload.name).suffix.lower()
        content = upload.read()
        if suffix == ".pdf" and content.startswith(b"%PDF-"):
            media = "application/pdf"
        elif suffix in [".png", ".jpg", ".jpeg"]:
            try:
                image = Image.open(io.BytesIO(content))
                image.verify()
                if image.format not in ["PNG", "JPEG"]:
                    raise ValueError()
                media = "image/png" if image.format == "PNG" else "image/jpeg"
            except (UnidentifiedImageError, OSError, ValueError):
                raise ValidationError("Imagem inválida.")
        elif suffix == ".txt":
            try:
                content.decode("utf-8")
                if b"\x00" in content:
                    raise ValueError()
            except (UnicodeDecodeError, ValueError):
                raise ValidationError("Texto UTF-8 inválido.")
            media = "text/plain"
        else:
            raise ValidationError("Tipos aceitos: PDF, PNG, JPEG e TXT.")
        upload.seek(0)
        attachment = Attachment.objects.create(
            task=task,
            uploader=request.user,
            file=upload,
            name=Path(upload.name).name[:255],
            media_type=media,
            size=upload.size,
        )
        audit(request.user, task, "ATTACHMENT_ADDED", {"name": attachment.name})
        return Response(AttachmentSerializer(attachment).data, status=201)

    @extend_schema(
        parameters=[OpenApiParameter("attachment_id", str, OpenApiParameter.PATH)],
        responses={(200, "application/octet-stream"): bytes},
    )
    @action(
        detail=True,
        methods=["get", "delete"],
        url_path=r"attachments/(?P<attachment_id>[^/.]+)",
    )
    def attachment(self, request, pk=None, attachment_id=None):
        task = self.get_object()
        attachment = get_object_or_404(Attachment, pk=attachment_id, task=task)
        if request.method == "DELETE":
            attachment.delete()
            audit(request.user, task, "ATTACHMENT_DELETED")
            return Response(status=204)
        response = FileResponse(
            attachment.file.open("rb"),
            as_attachment=True,
            filename=attachment.name,
            content_type=attachment.media_type,
        )
        response["X-Content-Type-Options"] = "nosniff"
        response["Cache-Control"] = "private, no-store"
        return response


class NotificationViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = NotificationSerializer
    filterset_fields = ["organization"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Notification.objects.none()
        return Notification.objects.filter(
            user=self.request.user, organization__members__user=self.request.user
        )

    @action(detail=True, methods=["post"])
    def read(self, request, pk=None):
        item = self.get_object()
        item.read_at = timezone.now()
        item.save(update_fields=["read_at"])
        return Response(self.get_serializer(item).data)

    @action(detail=False, methods=["post"], url_path="read-all")
    def read_all(self, request):
        self.get_queryset().filter(read_at__isnull=True).update(read_at=timezone.now())
        return Response(status=204)


@extend_schema(
    parameters=[OpenApiParameter("organization", str, required=True)],
    responses=AnalyticsSerializer,
)
@api_view(["GET"])
def analytics(request):
    org = get_object_or_404(Organization, id=request.query_params.get("organization"))
    membership(request.user, org)
    projects = org.projects.filter(archived=False)
    tasks = Task.objects.filter(project__in=projects)
    completed = tasks.filter(completed_at__isnull=False)
    average = completed.aggregate(
        value=Avg(
            ExpressionWrapper(
                F("completed_at") - F("created_at"), output_field=DurationField()
            )
        )
    )["value"]
    weeks = (
        completed.filter(completed_at__gte=timezone.now() - timedelta(weeks=8))
        .annotate(week=TruncWeek("completed_at"))
        .values("week")
        .annotate(count=Count("id"))
        .order_by("week")
    )
    distribution = (
        tasks.values("assignee_id", "assignee__name")
        .annotate(count=Count("id"))
        .order_by("-count")
    )
    bottlenecks = (
        tasks.filter(completed_at__isnull=True)
        .values("column__name")
        .annotate(count=Count("id"))
        .order_by("-count")
    )
    return Response(
        {
            "active_projects": projects.filter(status="ACTIVE").count(),
            "total_tasks": tasks.count(),
            "completed_tasks": completed.count(),
            "overdue_tasks": tasks.filter(
                completed_at__isnull=True, due_date__lt=timezone.localdate()
            ).count(),
            "average_completion_hours": round(average.total_seconds() / 3600, 2)
            if average
            else 0,
            "weekly_productivity": list(weeks),
            "by_assignee": list(distribution),
            "bottlenecks": list(bottlenecks),
        }
    )


@extend_schema(responses=HealthSerializer, auth=[])
@api_view(["GET"])
@permission_classes([AllowAny])
def health(request):
    with connection.cursor() as cursor:
        cursor.execute("SELECT 1")
    return Response({"status": "ok"})
