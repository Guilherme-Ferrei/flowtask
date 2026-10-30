import django_filters
from .models import Task


class TaskFilter(django_filters.FilterSet):
    completed = django_filters.BooleanFilter(method="filter_completed")

    def filter_completed(self, queryset, name, value):
        return queryset.filter(completed_at__isnull=not value)

    class Meta:
        model = Task
        fields = ["project", "column", "assignee", "priority", "project__organization"]
