from django.core.management.base import BaseCommand
from core.services import deadline_notifications


class Command(BaseCommand):
    help = 'Cria notificações idempotentes de prazos próximos e atrasos.'

    def handle(self, *args, **options):
        self.stdout.write(f'{deadline_notifications()} notificações criadas')
