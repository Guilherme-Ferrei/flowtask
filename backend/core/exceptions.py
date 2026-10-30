from django.db import IntegrityError
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_handler


def exception_handler(exc, context):
    if isinstance(exc, IntegrityError):
        return Response(
            {"detail": "Conflito de integridade. Atualize os dados e tente novamente."},
            status=409,
        )
    return drf_handler(exc, context)
