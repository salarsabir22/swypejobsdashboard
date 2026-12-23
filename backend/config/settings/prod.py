"""Production settings: fail fast on missing config, harden HTTP."""

from .base import *  # noqa: F403
from .base import DATABASE_URL, SECRET_KEY, env_bool, env_int, require

DEBUG = False

require("DJANGO_SECRET_KEY", SECRET_KEY)
require("DATABASE_URL", DATABASE_URL)

SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = env_bool("DJANGO_SECURE_SSL_REDIRECT", True)
SECURE_REDIRECT_EXEMPT = [r"^api/health/$"]  # Platform health checks often hit plain HTTP.
SECURE_HSTS_SECONDS = env_int("DJANGO_HSTS_SECONDS", 60 * 60 * 24 * 30)
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_CONTENT_TYPE_NOSNIFF = True
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
X_FRAME_OPTIONS = "DENY"
