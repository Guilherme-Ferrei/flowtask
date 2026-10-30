from rest_framework.exceptions import PermissionDenied
from .models import Member


def membership(user, organization, manage=False, admin=False):
    member = Member.objects.filter(user=user, organization=organization).first()
    if (
        not member
        or (manage and member.role == "MEMBER")
        or (admin and member.role != "ADMIN")
    ):
        raise PermissionDenied("Sem permissão nesta organização.")
    return member
