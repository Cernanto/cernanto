# Copyright (c) 2026 Cernanto.
# SPDX-License-Identifier: Apache-2.0

"""Create a reader in the isolated openIMIS sample company."""

import sys
from django.apps import apps
from django.utils import timezone
from django.db import transaction
from core.models import User, Role, RoleRight, UserRole
from api_fhir_r4 import rights

password = sys.stdin.read().strip()
assert password
username = "cernanto-reader"
district = next(m for m in apps.get_models() if m.__name__ == "UserDistrict")
location = apps.get_model("location", "Location")
now = timezone.now()
with transaction.atomic():
    user = User.objects.filter(username=username).first()
    if user is None:
        user = User.objects.create_user(
            username=username,
            password=password,
            email="reader@insurance.example.test",
            last_name="Reader",
            other_names="Demo",
            validity_from=now,
        )
    if user.is_superuser or not user.check_password(password):
        raise RuntimeError("Demo reader identity changed")
    role, _ = Role.objects.get_or_create(
        name="Cernanto claims reader",
        validity_to=None,
        defaults={"is_system": 0, "is_blocked": False, "validity_from": now},
    )
    for right in rights.CLAIM_VIEW + rights.PRODUCT_VIEW:
        RoleRight.objects.get_or_create(
            role=role,
            right_id=int(right),
            validity_to=None,
            defaults={"validity_from": now},
        )
    UserRole.objects.get_or_create(
        user=user.i_user, role=role, validity_to=None, defaults={"validity_from": now}
    )
    fields = {f.name for f in district._meta.fields}
    for area in location.objects.filter(type="D", validity_to=None):
        district.objects.get_or_create(
            user=user.i_user,
            **{"location" if "location" in fields else "district": area},
            validity_to=None,
            defaults={"validity_from": now, "audit_user_id": user.i_user.pk},
        )
print("Demo reader created with claim and plan view rights")
