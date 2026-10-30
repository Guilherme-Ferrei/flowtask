from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from rest_framework.routers import DefaultRouter
from rest_framework.permissions import AllowAny
from core import auth_views, views

router = DefaultRouter()
for prefix, view, name in [
    ("organizations", views.OrganizationViewSet, "organization"),
    ("projects", views.ProjectViewSet, "project"),
    ("columns", views.ColumnViewSet, "column"),
    ("tasks", views.TaskViewSet, "task"),
    ("labels", views.LabelViewSet, "label"),
    ("notifications", views.NotificationViewSet, "notification"),
]:
    router.register(prefix, view, basename=name)

urlpatterns = [
    path("api/", include(router.urls)),
    path("api/auth/register/", auth_views.RegisterView.as_view()),
    path("api/auth/login/", auth_views.LoginView.as_view()),
    path("api/auth/refresh/", auth_views.RefreshView.as_view()),
    path("api/auth/logout/", auth_views.LogoutView.as_view()),
    path("api/auth/me/", auth_views.ProfileView.as_view()),
    path("api/auth/change-password/", auth_views.ChangePasswordView.as_view()),
    path("api/auth/recovery/", auth_views.RecoveryView.as_view()),
    path("api/auth/reset-password/", auth_views.ResetPasswordView.as_view()),
    path("api/invitations/accept/", views.accept_invitation),
    path("api/analytics/", views.analytics),
    path("api/health/", views.health),
    path(
        "api/schema/",
        SpectacularAPIView.as_view(permission_classes=[AllowAny]),
        name="schema",
    ),
    path(
        "api/docs/",
        SpectacularSwaggerView.as_view(
            url_name="schema", permission_classes=[AllowAny]
        ),
    ),
]
