import os
from datetime import timedelta
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone
from core.models import (
    User,
    Organization,
    Member,
    Project,
    Column,
    Task,
    Label,
    Subtask,
)


class Command(BaseCommand):
    help = "Cria dados sintéticos, de forma idempotente. Exige DEMO_PASSWORD."

    @transaction.atomic
    def handle(self, *args, **options):
        password = os.getenv("DEMO_PASSWORD")
        if not password or len(password) < 12:
            raise CommandError("Defina DEMO_PASSWORD com pelo menos 12 caracteres.")
        user, created = User.objects.get_or_create(
            email="demo@flowtask.local",
            defaults={"username": "demo@flowtask.local", "name": "Alex Morgan"},
        )
        if not created:
            self.stdout.write("Conta de demonstração já existe; nenhum dado alterado.")
            return
        user.set_password(password)
        user.save()
        org = Organization.objects.create(
            name="Studio Flow", description="Equipe sintética para explorar o FlowTask."
        )
        Member.objects.create(organization=org, user=user, role="ADMIN")
        teammate = User.objects.create_user(
            username="julia@flowtask.local",
            email="julia@flowtask.local",
            name="Júlia Santos",
            password=password,
        )
        Member.objects.create(organization=org, user=teammate, role="MEMBER")
        label = Label.objects.create(organization=org, name="Design", color="#7864e9")
        today = timezone.localdate()
        for index, name in enumerate(
            [
                "Redesign da plataforma",
                "Lançamento do produto",
                "Experiência do cliente",
            ]
        ):
            project = Project.objects.create(
                organization=org,
                name=name,
                description="Alinhar a equipe, construir com intenção e entregar uma experiência melhor.",
                start_date=today - timedelta(days=20),
                end_date=today + timedelta(days=20),
                owner=user,
                priority=["HIGH", "MEDIUM", "LOW"][index],
            )
            project.participants.set([user, teammate])
            columns = [
                Column.objects.create(project=project, name=n, position=i, done=i == 3)
                for i, n in enumerate(
                    ["A fazer", "Em andamento", "Em revisão", "Concluído"]
                )
            ]
            for i, title in enumerate(
                [
                    "Mapear a jornada do usuário",
                    "Criar o design system",
                    "Desenvolver a nova experiência",
                    "Validar com a equipe",
                    "Preparar o lançamento",
                    "Documentar as decisões",
                    "Revisar acessibilidade",
                    "Alinhar os próximos passos",
                ]
            ):
                task = Task.objects.create(
                    project=project,
                    column=columns[i % 4],
                    title=title,
                    description="Colabore com a equipe, registre decisões e acompanhe a execução nesta tarefa.",
                    assignee=user if i % 2 else teammate,
                    priority=["HIGH", "MEDIUM", "LOW"][i % 3],
                    due_date=today + timedelta(days=i - 2),
                    position=i // 4,
                    completed_at=timezone.now() - timedelta(days=i * 3)
                    if i % 4 == 3
                    else None,
                )
                Task.objects.filter(pk=task.pk).update(
                    created_at=timezone.now() - timedelta(days=30)
                )
                task.labels.add(label)
                Subtask.objects.create(
                    task=task, title="Revisar critérios de aceite", done=i % 2 == 0
                )
        self.stdout.write("Demonstração criada: demo@flowtask.local")
