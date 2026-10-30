import re
from django.contrib.auth import password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers
from rest_framework_simplejwt.serializers import (
    TokenObtainPairSerializer,
    TokenRefreshSerializer,
)
from rest_framework_simplejwt.exceptions import InvalidToken
from .models import (
    User,
    Organization,
    Member,
    Project,
    Column,
    Task,
    Subtask,
    Comment,
    Label,
    Attachment,
    Notification,
    Activity,
)
from .permissions import membership


def validate_password(value, user=None):
    try:
        password_validation.validate_password(value, user)
    except DjangoValidationError as exc:
        raise serializers.ValidationError(exc.messages) from exc
    return value


class LoginSerializer(TokenObtainPairSerializer):
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["ver"] = user.token_version
        return token


class RefreshSerializer(TokenRefreshSerializer):
    def validate(self, attrs):
        token = self.token_class(attrs["refresh"])
        if not User.objects.filter(
            id=token["user_id"], token_version=token.get("ver"), is_active=True
        ).exists():
            raise InvalidToken("Sessão revogada.")
        return super().validate(attrs)


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "name", "email"]
        read_only_fields = ["id", "email"]


class RegisterSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=10, max_length=128)

    def validate_email(self, value):
        value = value.lower()
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError("E-mail indisponível.")
        return value

    def validate_password(self, value):
        return validate_password(value)

    def create(self, validated_data):
        return User.objects.create_user(
            username=validated_data["email"], **validated_data
        )


class OrganizationSerializer(serializers.ModelSerializer):
    role = serializers.SerializerMethodField()
    member_count = serializers.IntegerField(source="members.count", read_only=True)

    def get_role(self, obj) -> str:
        return (
            obj.members.filter(user=self.context["request"].user)
            .values_list("role", flat=True)
            .first()
        )

    class Meta:
        model = Organization
        fields = ["id", "name", "description", "role", "member_count", "created_at"]
        read_only_fields = ["id", "created_at"]


class MemberSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)

    class Meta:
        model = Member
        fields = ["id", "organization", "user", "role"]
        read_only_fields = ["id", "organization", "user"]


class ProjectSerializer(serializers.ModelSerializer):
    task_count = serializers.IntegerField(source="tasks.count", read_only=True)
    completed_count = serializers.SerializerMethodField()

    def get_completed_count(self, obj) -> int:
        return obj.tasks.filter(completed_at__isnull=False).count()

    def validate(self, attrs):
        org = attrs.get("organization", getattr(self.instance, "organization", None))
        membership(self.context["request"].user, org, manage=True)
        if self.instance and org != self.instance.organization:
            raise serializers.ValidationError(
                "Não é possível transferir projetos entre organizações."
            )
        for user in ([attrs["owner"]] if attrs.get("owner") else []) + list(
            attrs.get("participants", [])
        ):
            if not Member.objects.filter(organization=org, user=user).exists():
                raise serializers.ValidationError(
                    "Responsável e participantes devem pertencer à organização."
                )
        start = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end = attrs.get("end_date", getattr(self.instance, "end_date", None))
        if start and end and end < start:
            raise serializers.ValidationError({"end_date": "Data anterior ao início."})
        return attrs

    class Meta:
        model = Project
        fields = [
            "id",
            "organization",
            "name",
            "description",
            "start_date",
            "end_date",
            "owner",
            "priority",
            "status",
            "archived",
            "participants",
            "board_version",
            "task_count",
            "completed_count",
            "created_at",
        ]
        read_only_fields = ["id", "board_version", "created_at"]


class ColumnSerializer(serializers.ModelSerializer):
    def validate(self, attrs):
        project = attrs.get("project", getattr(self.instance, "project", None))
        membership(self.context["request"].user, project.organization, manage=True)
        if self.instance and project != self.instance.project:
            raise serializers.ValidationError("Projeto imutável.")
        return attrs

    class Meta:
        model = Column
        fields = ["id", "project", "name", "position", "done"]
        read_only_fields = ["id", "position"]


class LabelSerializer(serializers.ModelSerializer):
    def validate(self, attrs):
        org = attrs.get("organization", getattr(self.instance, "organization", None))
        membership(self.context["request"].user, org, manage=True)
        if self.instance and org != self.instance.organization:
            raise serializers.ValidationError("Organização imutável.")
        return attrs

    def validate_color(self, value):
        if not re.fullmatch(r"#[0-9a-fA-F]{6}", value):
            raise serializers.ValidationError("Use uma cor hexadecimal.")
        return value

    class Meta:
        model = Label
        fields = ["id", "organization", "name", "color"]


class TaskSerializer(serializers.ModelSerializer):
    assignee_name = serializers.CharField(
        source="assignee.name", read_only=True, default=None
    )
    label_details = LabelSerializer(source="labels", many=True, read_only=True)
    checklist_count = serializers.IntegerField(source="subtasks.count", read_only=True)

    def validate(self, attrs):
        project = attrs.get("project", getattr(self.instance, "project", None))
        membership(self.context["request"].user, project.organization)
        if project.archived:
            raise serializers.ValidationError("Projeto arquivado.")
        if self.instance and project != self.instance.project:
            raise serializers.ValidationError("Projeto imutável.")
        if self.instance and ("column" in attrs or "position" in attrs):
            raise serializers.ValidationError(
                "Use o endpoint move para alterar o Kanban."
            )
        column = attrs.get("column", getattr(self.instance, "column", None))
        if column and column.project_id != project.id:
            raise serializers.ValidationError("Coluna de outro projeto.")
        assignee = attrs.get("assignee", getattr(self.instance, "assignee", None))
        if (
            assignee
            and not Member.objects.filter(
                organization=project.organization, user=assignee
            ).exists()
        ):
            raise serializers.ValidationError("Responsável de outra organização.")
        if any(
            label.organization_id != project.organization_id
            for label in attrs.get("labels", [])
        ):
            raise serializers.ValidationError("Etiqueta de outra organização.")
        return attrs

    class Meta:
        model = Task
        fields = [
            "id",
            "project",
            "column",
            "title",
            "description",
            "assignee",
            "assignee_name",
            "priority",
            "due_date",
            "position",
            "version",
            "completed_at",
            "labels",
            "label_details",
            "dependencies",
            "checklist_count",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "position",
            "version",
            "completed_at",
            "dependencies",
            "created_at",
        ]


class SubtaskSerializer(serializers.ModelSerializer):
    class Meta:
        model = Subtask
        fields = ["id", "task", "title", "done"]
        read_only_fields = ["id", "task"]


class CommentSerializer(serializers.ModelSerializer):
    author_name = serializers.CharField(source="author.name", read_only=True)

    class Meta:
        model = Comment
        fields = ["id", "body", "author", "author_name", "created_at"]
        read_only_fields = ["id", "author", "created_at"]


class AttachmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Attachment
        fields = ["id", "name", "media_type", "size", "created_at"]


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = [
            "id",
            "organization",
            "task",
            "message",
            "kind",
            "read_at",
            "created_at",
        ]
        read_only_fields = fields


class ActivitySerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.name", read_only=True)

    class Meta:
        model = Activity
        fields = ["id", "actor_name", "action", "detail", "created_at"]
