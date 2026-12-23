"""
Create the Postgres schema that holds Django's own tables (auth, admin, sessions, contenttypes).

Runs before every contrib app's first migration so those tables land in DJANGO_DB_SCHEMA
(first on the connection's search_path) instead of Supabase's public schema. No-op on SQLite.
"""

from django.conf import settings
from django.db import migrations


def create_schema(apps, schema_editor):
    schema = getattr(settings, "DJANGO_DB_SCHEMA", "")
    if schema_editor.connection.vendor != "postgresql" or not schema:
        return
    quoted = schema_editor.connection.ops.quote_name(schema)
    schema_editor.execute(f"CREATE SCHEMA IF NOT EXISTS {quoted}")


class Migration(migrations.Migration):
    initial = True
    dependencies = []
    run_before = [
        ("contenttypes", "0001_initial"),
        ("auth", "0001_initial"),
        ("admin", "0001_initial"),
        ("sessions", "0001_initial"),
    ]
    operations = [migrations.RunPython(create_schema, migrations.RunPython.noop)]
