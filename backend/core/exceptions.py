from django.db import IntegrityError
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_handler


def exception_handler(exc, context):
    if isinstance(exc, DjangoValidationError):
        return Response({"detail": exc.messages}, status=400)
    if isinstance(exc, IntegrityError):
        return Response(
            {"detail": "Conflito de integridade. Atualize os dados e tente novamente."},
            status=409,
        )
    return drf_handler(exc, context)
