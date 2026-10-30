import re
from datetime import timedelta
import pytest
from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection
from django.utils import timezone
from rest_framework.test import APIClient
from core.models import User, Task, Column, Member, Notification, Label
from core.services import deadline_notifications, move_task, Conflict

pytestmark = pytest.mark.django_db


def create_task(data, **kwargs):
    return Task.objects.create(
        project=data["project"], column=data["todo"], title="Implementar API", **kwargs
    )


def test_registration_login_refresh_logout():
    client = APIClient()
    response = client.post(
        "/api/auth/register/",
        {"name": "Ana", "email": "ANA@example.test", "password": "SafePassWord!123"},
    )
    assert response.status_code == 201
    assert User.objects.get().email == "ana@example.test"
    assert User.objects.get().password != "SafePassWord!123"
    login = client.post(
        "/api/auth/login/",
        {"email": "ana@example.test", "password": "SafePassWord!123"},
    )
    assert login.status_code == 200
    refreshed = client.post("/api/auth/refresh/", {"refresh": login.data["refresh"]})
    assert refreshed.status_code == 200
    assert (
        client.post(
            "/api/auth/refresh/", {"refresh": login.data["refresh"]}
        ).status_code
        == 401
    )
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {refreshed.data['access']}")
    assert client.get("/api/auth/me/").status_code == 200
    assert client.post("/api/auth/logout/").status_code == 204
    assert client.get("/api/auth/me/").status_code == 401
    client.credentials()
    assert (
        client.post(
            "/api/auth/refresh/", {"refresh": refreshed.data["refresh"]}
        ).status_code
        == 401
    )


def test_weak_password_and_anonymous_denied():
    client = APIClient()
    assert (
        client.post(
            "/api/auth/register/",
            {"name": "Ana", "email": "a@b.com", "password": "1234567890"},
        ).status_code
        == 400
    )
    assert client.get("/api/projects/").status_code == 401
    assert client.get("/api/organizations/not-a-uuid/").status_code == 401
    assert client.get("/api/docs/").status_code == 200
    assert client.get("/api/schema/").status_code == 200


def test_change_password_revokes_tokens(setup_data):
    d = setup_data
    client = APIClient()
    login = client.post(
        "/api/auth/login/",
        {"email": d["admin"].email, "password": "StrongPassword!123"},
    ).data
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {login['access']}")
    assert (
        client.post(
            "/api/auth/change-password/",
            {"old_password": "wrong", "new_password": "NewStrong!234"},
        ).status_code
        == 400
    )
    assert (
        client.post(
            "/api/auth/change-password/",
            {"old_password": "StrongPassword!123", "new_password": "NewStrong!234"},
        ).status_code
        == 204
    )
    assert client.get("/api/auth/me/").status_code == 401


def test_password_recovery_one_time(setup_data):
    client = APIClient()
    assert (
        client.post(
            "/api/auth/recovery/", {"email": "missing@example.test"}
        ).status_code
        == 200
    )
    assert len(mail.outbox) == 0
    assert (
        client.post(
            "/api/auth/recovery/", {"email": setup_data["admin"].email}
        ).status_code
        == 200
    )
    link = mail.outbox[0].body
    uid = re.search(r"uid=([^&]+)", link).group(1)
    token = re.search(r"token=([^\s]+)", link).group(1)
    values = {"uid": uid, "token": token, "password": "NewStrong!234"}
    assert client.post("/api/auth/reset-password/", values).status_code == 204
    assert client.post("/api/auth/reset-password/", values).status_code == 400


def test_org_and_member_permissions(setup_data):
    d = setup_data
    client = d["client"]
    assert client.get("/api/analytics/?organization=invalid").status_code == 400
    assert client.get(f"/api/organizations/{d['other_org'].id}/").status_code == 404
    response = client.post("/api/organizations/", {"name": "Nova"})
    assert response.status_code == 201
    assert Member.objects.filter(
        organization_id=response.data["id"], user=d["admin"], role="ADMIN"
    ).exists()
    admin_member = Member.objects.get(organization=d["org"], user=d["admin"])
    assert (
        client.delete(
            f"/api/organizations/{d['org'].id}/members/{admin_member.id}/"
        ).status_code
        == 400
    )
    client.force_authenticate(d["member"])
    assert (
        client.patch(f"/api/organizations/{d['org'].id}/", {"name": "Hack"}).status_code
        == 403
    )
    assert (
        client.post(
            "/api/projects/", {"name": "Hack", "organization": d["org"].id}
        ).status_code
        == 403
    )


def test_invitation_bound_email_and_single_use(setup_data):
    d = setup_data
    client = d["client"]
    assert (
        client.post(
            f"/api/organizations/{d['org'].id}/invite/",
            {"email": d["outsider"].email, "role": "MANAGER"},
        ).status_code
        == 201
    )
    token = mail.outbox[0].body.split("token=")[1]
    assert client.post("/api/invitations/accept/", {"token": token}).status_code == 403
    client.force_authenticate(d["outsider"])
    assert client.post("/api/invitations/accept/", {"token": token}).status_code == 200
    assert client.post("/api/invitations/accept/", {"token": token}).status_code == 404


def test_project_crud_filters_and_tenant_isolation(setup_data):
    d = setup_data
    client = d["client"]
    response = client.post(
        "/api/projects/",
        {
            "organization": str(d["org"].id),
            "name": "Website",
            "priority": "HIGH",
            "participants": [str(d["member"].id)],
        },
        format="json",
    )
    assert response.status_code == 201, response.data
    project_id = response.data["id"]
    assert Column.objects.filter(project_id=project_id).count() == 4
    assert client.get(f"/api/projects/{d['other_project'].id}/").status_code == 404
    assert (
        client.patch(
            f"/api/projects/{project_id}/", {"owner": str(d["outsider"].id)}
        ).status_code
        == 400
    )
    assert (
        client.patch(f"/api/projects/{project_id}/", {"archived": True}).status_code
        == 200
    )
    assert client.get("/api/projects/?archived=true&search=Website").data["count"] == 1
    assert client.delete(f"/api/projects/{project_id}/").status_code == 204


def test_task_crud_cross_tenant_assignments_and_columns(setup_data):
    d = setup_data
    client = d["client"]
    payload = {
        "project": str(d["project"].id),
        "column": str(d["todo"].id),
        "title": "Testar",
    }
    response = client.post("/api/tasks/", payload)
    assert response.status_code == 201
    task_id = response.data["id"]
    assert (
        client.patch(
            f"/api/tasks/{task_id}/", {"version": 0, "title": "Atualizada"}
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"/api/tasks/{task_id}/", {"version": 0, "title": "Obsoleta"}
        ).status_code
        == 409
    )
    assert (
        client.patch(
            f"/api/tasks/{task_id}/", {"version": 1, "assignee": str(d["outsider"].id)}
        ).status_code
        == 400
    )
    assert (
        client.post(
            "/api/tasks/", {**payload, "column": str(d["other_column"].id)}
        ).status_code
        == 400
    )
    foreign_label = Label.objects.create(organization=d["other_org"], name="Privada")
    assert (
        client.patch(
            f"/api/tasks/{task_id}/",
            {"version": 1, "labels": [str(foreign_label.id)]},
            format="json",
        ).status_code
        == 400
    )
    client.force_authenticate(d["outsider"])
    assert client.get(f"/api/tasks/{task_id}/").status_code == 404


def test_kanban_order_completion_and_stale_version(setup_data):
    d = setup_data
    task = create_task(d)
    second = create_task(d, position=1)
    moved = move_task(d["admin"], task.id, d["done"].id, 0, 0, 0)
    assert moved.completed_at
    second.refresh_from_db()
    assert second.position == 0
    with pytest.raises(Conflict):
        move_task(d["admin"], second.id, d["done"].id, 1, second.version, 0)
    moved = move_task(d["admin"], moved.id, d["todo"].id, 0, moved.version, 1)
    assert moved.completed_at is None


def test_dependencies_prevent_cycles_and_block_completion(setup_data):
    d = setup_data
    first, second = create_task(d), create_task(d)
    c = d["client"]
    assert (
        c.put(
            f"/api/tasks/{first.id}/dependencies/",
            {"ids": [str(second.id)]},
            format="json",
        ).status_code
        == 200
    )
    assert (
        c.put(
            f"/api/tasks/{second.id}/dependencies/",
            {"ids": [str(first.id)]},
            format="json",
        ).status_code
        == 400
    )
    response = c.post(
        f"/api/tasks/{first.id}/move/",
        {"column": str(d["done"].id), "position": 0, "version": 0, "board_version": 0},
    )
    assert response.status_code == 400


def test_columns_reorder_and_cannot_delete_populated(setup_data):
    d = setup_data
    create_task(d)
    c = d["client"]
    assert c.delete(f"/api/columns/{d['todo'].id}/").status_code == 400
    response = c.post(
        f"/api/projects/{d['project'].id}/reorder-columns/",
        {"ids": [str(d["done"].id), str(d["todo"].id)], "version": 0},
        format="json",
    )
    assert response.status_code == 200
    assert list(
        Column.objects.filter(project=d["project"]).values_list("name", flat=True)
    ) == ["Concluído", "A fazer"]


def test_checklist_comments_history_notifications(setup_data):
    d = setup_data
    task = create_task(d, assignee=d["member"])
    c = d["client"]
    response = c.post(f"/api/tasks/{task.id}/checklist/", {"title": "Validar"})
    assert response.status_code == 201
    assert (
        c.patch(
            f"/api/tasks/{task.id}/checklist/{response.data['id']}/", {"done": True}
        ).status_code
        == 200
    )
    assert (
        c.post(
            f"/api/tasks/{task.id}/comments/", {"body": "Pronto para revisar"}
        ).status_code
        == 201
    )
    assert c.get(f"/api/tasks/{task.id}/history/").data["count"] == 3
    assert Notification.objects.filter(user=d["member"], kind="COMMENT").count() == 1
    c.force_authenticate(d["member"])
    notice = c.get("/api/notifications/").data["results"][0]
    assert c.post(f"/api/notifications/{notice['id']}/read/").data["read_at"]


def test_attachments_validate_and_require_membership(setup_data, settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    d = setup_data
    task = create_task(d)
    c = d["client"]
    assert (
        c.post(
            f"/api/tasks/{task.id}/attachments/",
            {"file": SimpleUploadedFile("fake.png", b"not an image")},
        ).status_code
        == 400
    )
    assert (
        c.post(
            f"/api/tasks/{task.id}/attachments/",
            {"file": SimpleUploadedFile("run.exe", b"executable")},
        ).status_code
        == 400
    )
    response = c.post(
        f"/api/tasks/{task.id}/attachments/",
        {"file": SimpleUploadedFile("notes.txt", b"valid notes")},
    )
    assert response.status_code == 201
    url = f"/api/tasks/{task.id}/attachments/{response.data['id']}/"
    assert c.get(url).status_code == 200
    c.force_authenticate(d["outsider"])
    assert c.get(url).status_code == 404


def test_real_analytics_and_deadline_idempotence(setup_data):
    d = setup_data
    d["admin"].name = d["member"].name
    d["admin"].save(update_fields=["name"])
    create_task(
        d, due_date=timezone.localdate() - timedelta(days=2), assignee=d["member"]
    )
    done = create_task(d, completed_at=timezone.now(), assignee=d["admin"])
    Task.objects.filter(id=done.id).update(
        created_at=timezone.now() - timedelta(hours=24)
    )
    assert deadline_notifications() == 1
    assert deadline_notifications() == 0
    response = d["client"].get(f"/api/analytics/?organization={d['org'].id}")
    assert response.data["overdue_tasks"] == 1
    assert response.data["completed_tasks"] == 1
    assert 23 < response.data["average_completion_hours"] < 25
    assert response.data["total_tasks"] == 2
    assert len(response.data["by_assignee"]) == 2
    assert {row["assignee_id"] for row in response.data["by_assignee"]} == {
        d["admin"].id,
        d["member"].id,
    }
    assert (
        d["client"].get(f"/api/analytics/?organization={d['other_org'].id}").status_code
        == 403
    )


def test_member_removal_clears_assignments_and_access(setup_data):
    d = setup_data
    task = create_task(d, assignee=d["member"])
    member = Member.objects.get(organization=d["org"], user=d["member"])
    assert (
        d["client"]
        .delete(f"/api/organizations/{d['org'].id}/members/{member.id}/")
        .status_code
        == 204
    )
    task.refresh_from_db()
    assert task.assignee_id is None
    d["client"].force_authenticate(d["member"])
    assert d["client"].get(f"/api/tasks/{task.id}/").status_code == 404


def test_project_delete_with_tasks(setup_data):
    d = setup_data
    create_task(d)
    assert d["client"].delete(f"/api/projects/{d['project'].id}/").status_code == 204
    assert not Task.objects.exists()


def test_login_rate_limit(settings):
    from django.core.cache import cache

    cache.clear()
    c = APIClient()
    codes = [
        c.post(
            "/api/auth/login/", {"email": "none@example.test", "password": "wrong"}
        ).status_code
        for _ in range(11)
    ]
    assert codes[-1] == 429
    cache.clear()


def test_postgresql_is_used_for_integration():
    if connection.vendor != "postgresql":
        pytest.skip("Fast unit mode; PostgreSQL test executed separately")
    with connection.cursor() as cursor:
        cursor.execute("SELECT version()")
        assert "PostgreSQL" in cursor.fetchone()[0]


@pytest.mark.django_db(transaction=True)
def test_refresh_concurrent_consumption_only_succeeds_once(setup_data):
    if connection.vendor != "postgresql":
        pytest.skip("Requires PostgreSQL row locks")
    from concurrent.futures import ThreadPoolExecutor
    from django.db import close_old_connections

    c = APIClient()
    token = c.post(
        "/api/auth/login/",
        {"email": setup_data["admin"].email, "password": "StrongPassword!123"},
    ).data["refresh"]

    def refresh(_):
        close_old_connections()
        try:
            return (
                APIClient().post("/api/auth/refresh/", {"refresh": token}).status_code
            )
        finally:
            close_old_connections()

    with ThreadPoolExecutor(max_workers=2) as executor:
        results = list(executor.map(refresh, range(2)))
    assert sorted(results) == [200, 401]


@pytest.mark.django_db(transaction=True)
def test_kanban_concurrent_moves_reject_stale_writer(setup_data):
    if connection.vendor != "postgresql":
        pytest.skip("Requires PostgreSQL row locks")
    from concurrent.futures import ThreadPoolExecutor
    from django.db import close_old_connections

    d = setup_data
    task = create_task(d)

    def move(_):
        close_old_connections()
        try:
            move_task(d["admin"], task.id, d["done"].id, 0, 0, 0)
            return 200
        except Conflict:
            return 409
        finally:
            close_old_connections()

    with ThreadPoolExecutor(max_workers=2) as executor:
        results = list(executor.map(move, range(2)))
    assert sorted(results) == [200, 409]
