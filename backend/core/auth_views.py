from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.db import transaction
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_encode, urlsafe_base64_decode
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from rest_framework_simplejwt.token_blacklist.models import OutstandingToken
from rest_framework_simplejwt.tokens import UntypedToken
from rest_framework_simplejwt.exceptions import TokenError, InvalidToken
from .models import User
from .serializers import RegisterSerializer, UserSerializer, validate_password
from .services import revoke_sessions
from .throttles import AuthThrottle, RecoveryThrottle
from .schema import (
    EmptySerializer,
    ChangePasswordSerializer,
    RecoverySerializer,
    ResetPasswordSerializer,
)


class LoginView(TokenObtainPairView):
    throttle_classes = [AuthThrottle]


class RefreshView(TokenRefreshView):
    throttle_classes = [AuthThrottle]

    @transaction.atomic
    def post(self, request, *args, **kwargs):
        # Serialize refresh consumption by JTI. The serializer rechecks the
        # blacklist under this lock, so concurrent reuse cannot mint two pairs.
        raw = serializers.CharField(max_length=4096).run_validation(
            request.data.get("refresh")
        )
        try:
            token = UntypedToken(raw)
        except TokenError as exc:
            raise InvalidToken("Token inválido ou expirado.") from exc
        list(OutstandingToken.objects.select_for_update().filter(jti=token["jti"]))
        return super().post(request, *args, **kwargs)


class RegisterView(APIView):
    serializer_class = RegisterSerializer
    permission_classes = [AllowAny]
    throttle_classes = [AuthThrottle]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(UserSerializer(serializer.save()).data, status=201)


class ProfileView(APIView):
    serializer_class = UserSerializer

    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        serializer = UserSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class LogoutView(APIView):
    serializer_class = EmptySerializer

    def post(self, request):
        # Revokes all access/refresh tokens immediately using the user version.
        revoke_sessions(request.user)
        return Response(status=204)


class ChangePasswordView(APIView):
    serializer_class = ChangePasswordSerializer

    @transaction.atomic
    def post(self, request):
        old = request.data.get("old_password", "")
        new = request.data.get("new_password", "")
        if not isinstance(new, str) or not request.user.check_password(old):
            raise serializers.ValidationError("Senha atual inválida.")
        validate_password(new, request.user)
        request.user.set_password(new)
        request.user.save(update_fields=["password"])
        revoke_sessions(request.user)
        return Response(status=204)


class RecoveryView(APIView):
    serializer_class = RecoverySerializer
    permission_classes = [AllowAny]
    throttle_classes = [RecoveryThrottle]

    def post(self, request):
        email = serializers.EmailField().run_validation(request.data.get("email"))
        user = User.objects.filter(email=email.lower(), is_active=True).first()
        if user:
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = default_token_generator.make_token(user)
            send_mail(
                "FlowTask — recuperação de senha",
                f"{settings.FRONTEND_URL}/reset-password?uid={uid}&token={token}",
                settings.DEFAULT_FROM_EMAIL,
                [email],
            )
        return Response(
            {"detail": "Se o e-mail estiver cadastrado, você receberá as instruções."}
        )


class ResetPasswordView(APIView):
    serializer_class = ResetPasswordSerializer
    permission_classes = [AllowAny]
    throttle_classes = [RecoveryThrottle]

    @transaction.atomic
    def post(self, request):
        try:
            uid = force_str(urlsafe_base64_decode(request.data.get("uid", "")))
            user = User.objects.select_for_update().get(pk=uid)
        except (ValueError, TypeError, User.DoesNotExist, UnicodeDecodeError):
            raise serializers.ValidationError("Link inválido.")
        if not default_token_generator.check_token(user, request.data.get("token", "")):
            raise serializers.ValidationError("Link inválido ou expirado.")
        password = serializers.CharField(max_length=128).run_validation(
            request.data.get("password")
        )
        validate_password(password, user)
        user.set_password(password)
        user.save(update_fields=["password"])
        revoke_sessions(user)
        return Response(status=204)
