import json

from django.db import models


class TextArrayField(models.Field):
    """
    Postgres `text[]` column, read as a Python list.

    On PostgreSQL this maps straight to text[] (psycopg adapts lists to arrays). On SQLite, used
    only by the offline test suite, the list is stored as JSON text so the same models work.
    """

    description = "Array of text (text[] on PostgreSQL, JSON text elsewhere)"

    def db_type(self, connection):
        return "text[]" if connection.vendor == "postgresql" else "text"

    def from_db_value(self, value, expression, connection):
        return self.to_python(value)

    def to_python(self, value):
        if value is None or isinstance(value, list):
            return value
        if isinstance(value, tuple):
            return list(value)
        return json.loads(value)

    def get_db_prep_value(self, value, connection, prepared=False):
        if value is None:
            return None
        value = list(value)
        return value if connection.vendor == "postgresql" else json.dumps(value)
