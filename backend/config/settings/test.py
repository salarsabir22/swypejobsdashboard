"""Test settings: always SQLite in memory so the suite runs offline."""

from .base import *  # noqa: F403

DEBUG = False
SECRET_KEY = "test-secret-key"  # noqa: S105
ALLOWED_HOSTS = ["testserver", "localhost"]

DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}}

MIDDLEWARE = [m for m in MIDDLEWARE if "whitenoise" not in m]  # noqa: F405

PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}

SUPABASE_URL = ""
SUPABASE_JWT_SECRET = "test-jwt-secret-at-least-32-characters-long"  # noqa: S105
SUPABASE_JWT_AUDIENCE = "authenticated"
SUPABASE_JWKS_ENABLED = False
