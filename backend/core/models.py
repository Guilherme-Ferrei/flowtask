import uuid
from django.contrib.auth.models import AbstractUser
from django.db import models
from django.db.models import Q, F


class User(AbstractUser):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True)
    name = models.CharField(max_length=120)
    token_version = models.PositiveIntegerField(default=0)
    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["username", "name"]

    class Meta:
        db_table = "users"
        constraints = [
            models.CheckConstraint(
                condition=Q(email=models.functions.Lower("email")),
                name="user_lowercase_email",
            )
        ]


class Base(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        abstract = True
        ordering = ["-created_at"]


class Organization(Base):
    name = models.CharField(max_length=120)
    description = models.TextField(blank=True, max_length=5000)

    class Meta(Base.Meta):
        db_table = "organizations"


class Member(models.Model):
    class Role(models.TextChoices):
        ADMIN = "ADMIN", "Administrador"
        MANAGER = "MANAGER", "Gerente"
        MEMBER = "MEMBER", "Membro"

    organization = models.ForeignKey(
        Organization, on_delete=models.CASCADE, related_name="members"
    )
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="memberships")
    role = models.CharField(max_length=8, choices=Role.choices, default=Role.MEMBER)

    class Meta:
        db_table = "organization_members"
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "user"], name="unique_membership"
            )
        ]


class Invitation(Base):
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE)
    email = models.EmailField()
    role = models.CharField(
        max_length=8, choices=[("MANAGER", "Gerente"), ("MEMBER", "Membro")]
    )
    token_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()
    accepted = models.BooleanField(default=False)

    class Meta(Base.Meta):
        db_table = "invitations"


class Priority(models.TextChoices):
    LOW = "LOW", "Baixa"
    MEDIUM = "MEDIUM", "Média"
    HIGH = "HIGH", "Alta"
    URGENT = "URGENT", "Urgente"


class Project(Base):
    organization = models.ForeignKey(
        Organization, on_delete=models.CASCADE, related_name="projects"
    )
    name = models.CharField(max_length=160)
    description = models.TextField(blank=True, max_length=10000)
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    owner = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL)
    priority = models.CharField(
        max_length=8, choices=Priority.choices, default=Priority.MEDIUM
    )
    status = models.CharField(
        max_length=12,
        choices=[(s, s) for s in ["PLANNED", "ACTIVE", "COMPLETED", "ON_HOLD"]],
        default="ACTIVE",
    )
    archived = models.BooleanField(default=False)
    participants = models.ManyToManyField(
        User, related_name="projects", db_table="project_members", blank=True
    )
    board_version = models.PositiveIntegerField(default=0)

    class Meta(Base.Meta):
        db_table = "projects"
        constraints = [
            models.CheckConstraint(
                condition=Q(end_date__isnull=True)
                | Q(start_date__isnull=True)
                | Q(end_date__gte=F("start_date")),
                name="project_date_order",
            )
        ]


class Column(Base):
    project = models.ForeignKey(
        Project, on_delete=models.CASCADE, related_name="columns"
    )
    name = models.CharField(max_length=80)
    position = models.PositiveIntegerField(default=0)
    done = models.BooleanField(default=False)

    class Meta:
        db_table = "task_columns"
        ordering = ["position", "created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["project", "position"],
                name="column_position",
                deferrable=models.Deferrable.DEFERRED,
            )
        ]


class Label(Base):
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE)
    name = models.CharField(max_length=60)
    color = models.CharField(max_length=7, default="#6366f1")

    class Meta(Base.Meta):
        db_table = "task_labels"
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "name"], name="unique_org_label"
            )
        ]


class Task(Base):
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="tasks")
    column = models.ForeignKey(Column, on_delete=models.PROTECT, related_name="tasks")
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, max_length=20000)
    assignee = models.ForeignKey(
        User, null=True, blank=True, on_delete=models.SET_NULL, related_name="tasks"
    )
    priority = models.CharField(
        max_length=8, choices=Priority.choices, default=Priority.MEDIUM
    )
    due_date = models.DateField(null=True, blank=True, db_index=True)
    position = models.PositiveIntegerField(default=0)
    version = models.PositiveIntegerField(default=0)
    completed_at = models.DateTimeField(null=True, blank=True)
    labels = models.ManyToManyField(Label, blank=True, db_table="task_label_relations")
    dependencies = models.ManyToManyField(
        "self", symmetrical=False, blank=True, db_table="task_dependencies"
    )

    class Meta:
        db_table = "tasks"
        ordering = ["position", "created_at"]
        indexes = [models.Index(fields=["project", "column", "position"])]


class Subtask(Base):
    task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="subtasks")
    title = models.CharField(max_length=200)
    done = models.BooleanField(default=False)

    class Meta(Base.Meta):
        db_table = "subtasks"


class Comment(Base):
    task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="comments")
    author = models.ForeignKey(User, on_delete=models.PROTECT)
    body = models.TextField(max_length=10000)

    class Meta(Base.Meta):
        db_table = "task_comments"


def attachment_path(instance, filename):
    return f"{instance.task_id}/{uuid.uuid4()}"


class Attachment(Base):
    task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="attachments")
    uploader = models.ForeignKey(User, on_delete=models.PROTECT)
    file = models.FileField(upload_to=attachment_path)
    name = models.CharField(max_length=255)
    media_type = models.CharField(max_length=100)
    size = models.PositiveIntegerField()

    class Meta(Base.Meta):
        db_table = "task_attachments"


class Notification(Base):
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE)
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    task = models.ForeignKey(Task, null=True, blank=True, on_delete=models.CASCADE)
    message = models.CharField(max_length=500)
    kind = models.CharField(max_length=24)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta(Base.Meta):
        db_table = "notifications"
        indexes = [models.Index(fields=["user", "-created_at"])]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "task", "kind"],
                condition=Q(kind__in=["DUE_SOON", "OVERDUE"]),
                name="unique_deadline_notification",
            )
        ]


class Activity(Base):
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE)
    task = models.ForeignKey(
        Task, null=True, on_delete=models.CASCADE, related_name="activities"
    )
    actor = models.ForeignKey(User, on_delete=models.PROTECT)
    action = models.CharField(max_length=100)
    detail = models.JSONField(default=dict)

    class Meta(Base.Meta):
        db_table = "activity_logs"


class RequestLimit(models.Model):
    key = models.CharField(primary_key=True, max_length=64)
    count = models.PositiveIntegerField(default=0)
    expires_at = models.DateTimeField(db_index=True)

    class Meta:
        db_table = "auth_request_limits"
