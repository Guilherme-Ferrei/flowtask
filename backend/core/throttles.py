import time
from datetime import datetime, timezone
from django.db import transaction
from django.conf import settings
from django.utils.crypto import salted_hmac
from rest_framework.throttling import BaseThrottle
from .models import RequestLimit


class AuthThrottle(BaseThrottle):
    limit = 10
    duration = 60
    scope = "auth"

    def allow_request(self, request, view):
        # REMOTE_ADDR is supplied by the trusted application server, never by
        # an arbitrary client-provided X-Forwarded-For value.
        address = request.META.get("REMOTE_ADDR", "")
        if settings.TRUST_PROXY_HEADERS:
            address = request.META.get("HTTP_X_REAL_IP", address)
        window = int(time.time()) // self.duration
        key = salted_hmac(
            "flowtask-auth-limit", f"{self.scope}:{address}:{window}"
        ).hexdigest()
        self.remaining = (window + 1) * self.duration - time.time()
        with transaction.atomic():
            RequestLimit.objects.get_or_create(
                key=key,
                defaults={
                    "expires_at": datetime.fromtimestamp(
                        (window + 1) * self.duration, timezone.utc
                    )
                },
            )
            bucket = RequestLimit.objects.select_for_update().get(key=key)
            if bucket.count >= self.limit:
                return False
            bucket.count += 1
            bucket.save(update_fields=["count"])
        return True

    def wait(self):
        return self.remaining


class RecoveryThrottle(AuthThrottle):
    limit = 5
    duration = 3600
    scope = "recovery"
