from unittest import mock

import pytest
from django.db import DatabaseError
from rest_framework.test import APIClient


@pytest.mark.django_db
def test_health_ok():
    response = APIClient().get("/api/health/")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "sqlite"}


@pytest.mark.django_db
def test_health_reports_database_down():
    with mock.patch("apps.core.views.connection.cursor", side_effect=DatabaseError("down")):
        response = APIClient().get("/api/health/")
    assert response.status_code == 503
    assert response.json() == {"status": "error", "database": "unavailable"}


@pytest.mark.django_db
def test_health_ignores_bad_token():
    response = APIClient().get("/api/health/", HTTP_AUTHORIZATION="Bearer garbage")
    assert response.status_code == 200
