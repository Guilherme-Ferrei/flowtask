from drf_spectacular.extensions import OpenApiAuthenticationExtension
from rest_framework import serializers


class JWTAuthenticationSchema(OpenApiAuthenticationExtension):
    target_class = "core.authentication.VersionedJWTAuthentication"
    name = "jwtAuth"

    def get_security_definition(self, auto_schema):
        return {"type": "http", "scheme": "bearer", "bearerFormat": "JWT"}


class EmptySerializer(serializers.Serializer):
    pass


class MessageSerializer(serializers.Serializer):
    detail = serializers.CharField()


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=10)


class RecoverySerializer(serializers.Serializer):
    email = serializers.EmailField()


class ResetPasswordSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    password = serializers.CharField(write_only=True, min_length=10)


class InviteSerializer(serializers.Serializer):
    email = serializers.EmailField()
    role = serializers.ChoiceField(choices=["MANAGER", "MEMBER"])


class AcceptInviteSerializer(serializers.Serializer):
    token = serializers.CharField()


class OrganizationIdSerializer(serializers.Serializer):
    organization = serializers.UUIDField()


class ReorderSerializer(serializers.Serializer):
    ids = serializers.ListField(child=serializers.UUIDField())
    version = serializers.IntegerField(min_value=0)


class MoveSerializer(serializers.Serializer):
    column = serializers.UUIDField()
    position = serializers.IntegerField(min_value=0)
    version = serializers.IntegerField(min_value=0)
    board_version = serializers.IntegerField(min_value=0)


class DependenciesSerializer(serializers.Serializer):
    ids = serializers.ListField(child=serializers.UUIDField())


class UploadSerializer(serializers.Serializer):
    file = serializers.FileField()


class AnalyticsSerializer(serializers.Serializer):
    active_projects = serializers.IntegerField()
    total_tasks = serializers.IntegerField()
    completed_tasks = serializers.IntegerField()
    overdue_tasks = serializers.IntegerField()
    average_completion_hours = serializers.FloatField()
    weekly_productivity = serializers.ListField(child=serializers.DictField())
    by_assignee = serializers.ListField(child=serializers.DictField())
    bottlenecks = serializers.ListField(child=serializers.DictField())


class HealthSerializer(serializers.Serializer):
    status = serializers.CharField()
