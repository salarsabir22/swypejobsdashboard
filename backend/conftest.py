"""
Test fixtures.

Supabase tables are `managed = False`, so Django's test runner never creates them. Here we create
them in the (SQLite, in-memory) test database once per session so endpoint tests can use the ORM.
"""

import pytest
from django.apps import apps
from django.db import connection


def _unmanaged_core_models():
    return [m for m in apps.get_app_config("core").get_models() if not m._meta.managed]


@pytest.fixture(scope="session")
def django_db_setup(django_db_setup, django_db_blocker):
    with django_db_blocker.unblock():
        with connection.schema_editor() as editor:
            for model in _unmanaged_core_models():
                editor.create_model(model)
    yield
