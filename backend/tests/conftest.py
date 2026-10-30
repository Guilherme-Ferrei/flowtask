import os

os.environ.setdefault(
    "DJANGO_SECRET_KEY", "test-only-secret-with-more-than-thirty-two-characters"
)
os.environ.setdefault("EMAIL_BACKEND", "django.core.mail.backends.locmem.EmailBackend")
import pytest
from rest_framework.test import APIClient
from core.models import User, Organization, Member, Project, Column


@pytest.fixture
def setup_data(db):
    admin = User.objects.create_user(
        username="admin@example.test",
        email="admin@example.test",
        name="Ana Admin",
        password="StrongPassword!123",
    )
    member = User.objects.create_user(
        username="member@example.test",
        email="member@example.test",
        name="Maria Membro",
        password="StrongPassword!123",
    )
    outsider = User.objects.create_user(
        username="outside@example.test",
        email="outside@example.test",
        name="Outra Pessoa",
        password="StrongPassword!123",
    )
    org = Organization.objects.create(name="Equipe A")
    other_org = Organization.objects.create(name="Equipe B")
    Member.objects.create(organization=org, user=admin, role="ADMIN")
    Member.objects.create(organization=org, user=member, role="MEMBER")
    Member.objects.create(organization=other_org, user=outsider, role="ADMIN")
    project = Project.objects.create(organization=org, name="Projeto A", owner=admin)
    todo = Column.objects.create(project=project, name="A fazer", position=0)
    done = Column.objects.create(
        project=project, name="Concluído", position=1, done=True
    )
    other_project = Project.objects.create(organization=other_org, name="Projeto B")
    other_column = Column.objects.create(
        project=other_project, name="Privado", position=0
    )
    client = APIClient()
    client.force_authenticate(admin)
    return {
        "admin": admin,
        "member": member,
        "outsider": outsider,
        "org": org,
        "other_org": other_org,
        "project": project,
        "todo": todo,
        "done": done,
        "other_project": other_project,
        "other_column": other_column,
        "client": client,
    }
