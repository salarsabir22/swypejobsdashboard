"""
DRF authentication for Supabase access tokens.

The Next.js app sends the user's Supabase session token as `Authorization: Bearer <jwt>`.
We verify it locally:
- HS256 with SUPABASE_JWT_SECRET (Supabase "legacy JWT secret"), and/or
- RS256/ES256 via the project's JWKS at {SUPABASE_URL}/auth/v1/.well-known/jwks.json
  (Supabase asymmetric signing keys), when SUPABASE_JWKS_ENABLED.

On success request.user is a SupabaseUser (not a Django auth user) whose id is the token `sub`
(= auth.users.id = public.profiles.id) and request.auth is the decoded claims dict.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from functools import lru_cache
from typing import Any

import jwt
from django.conf import settings
from rest_framework import authentication, exceptions

ASYMMETRIC_ALGORITHMS = ["RS256", "ES256"]


@dataclass(frozen=True)
class SupabaseUser:
    id: uuid.UUID
    email: str | None = None
    role: str | None = None
    claims: dict[str, Any] = field(default_factory=dict, repr=False, compare=False)

    is_authenticated = True
    is_anonymous = False

    @property
    def pk(self) -> uuid.UUID:
        return self.id

    def __str__(self) -> str:
        return str(self.id)


@lru_cache(maxsize=4)
def _jwks_client(url: str) -> jwt.PyJWKClient:
    return jwt.PyJWKClient(url, cache_keys=True, lifespan=600, timeout=5)


def decode_supabase_token(token: str) -> dict[str, Any]:
    """Verify signature, expiry and audience; return the claims. Raises jwt.PyJWTError."""
    header = jwt.get_unverified_header(token)
    alg = header.get("alg")
    options = {"require": ["exp", "sub"]}
    audience = settings.SUPABASE_JWT_AUDIENCE or None
    if not audience:
        options["verify_aud"] = False

    if alg == "HS256":
        secret = settings.SUPABASE_JWT_SECRET
        if not secret:
            raise jwt.InvalidTokenError("HS256 tokens are not accepted (SUPABASE_JWT_SECRET unset)")
        return jwt.decode(token, secret, algorithms=["HS256"], audience=audience, options=options)

    if alg in ASYMMETRIC_ALGORITHMS and settings.SUPABASE_JWKS_ENABLED and settings.SUPABASE_URL:
        jwks_url = f"{settings.SUPABASE_URL}/auth/v1/.well-known/jwks.json"
        signing_key = _jwks_client(jwks_url).get_signing_key_from_jwt(token)
        issuer = f"{settings.SUPABASE_URL}/auth/v1"
        return jwt.decode(
            token,
            signing_key.key,
            algorithms=ASYMMETRIC_ALGORITHMS,
            audience=audience,
            issuer=issuer,
            options=options,
        )

    raise jwt.InvalidAlgorithmError(f"Unsupported token algorithm: {alg!r}")


class SupabaseJWTAuthentication(authentication.BaseAuthentication):
    keyword = "Bearer"

    def authenticate(self, request):
        header = authentication.get_authorization_header(request).split()
        if not header or header[0].lower() != self.keyword.lower().encode():
            return None  # No credentials: let permissions decide (anonymous).
        if len(header) != 2:
            raise exceptions.AuthenticationFailed("Invalid Authorization header.")
        try:
            token = header[1].decode()
        except UnicodeError as exc:
            raise exceptions.AuthenticationFailed("Invalid token encoding.") from exc

        try:
            claims = decode_supabase_token(token)
        except jwt.ExpiredSignatureError as exc:
            raise exceptions.AuthenticationFailed("Token has expired.") from exc
        except jwt.PyJWTError as exc:
            raise exceptions.AuthenticationFailed("Invalid token.") from exc

        try:
            user_id = uuid.UUID(str(claims["sub"]))
        except (KeyError, ValueError) as exc:
            raise exceptions.AuthenticationFailed("Token subject is not a user id.") from exc

        user = SupabaseUser(id=user_id, email=claims.get("email"), role=claims.get("role"), claims=claims)
        return user, claims

    def authenticate_header(self, request) -> str:
        return f'{self.keyword} realm="api"'
