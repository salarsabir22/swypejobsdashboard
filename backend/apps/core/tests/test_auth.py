import time
import uuid

import jwt
import pytest
from django.conf import settings
from rest_framework.test import APIClient

from .factories import make_profile


def make_token(sub=None, secret=None, exp_offset=3600, aud="authenticated", **claims):
    payload = {
        "sub": str(sub or uuid.uuid4()),
        "aud": aud,
        "role": "authenticated",
        "email": "student@example.com",
        "exp": int(time.time()) + exp_offset,
        **claims,
    }
    return jwt.encode(payload, secret or settings.SUPABASE_JWT_SECRET, algorithm="HS256")


def get_me(token=None, raw_header=None):
    client = APIClient()
    if raw_header is not None:
        client.credentials(HTTP_AUTHORIZATION=raw_header)
    elif token is not None:
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
    return client.get("/api/me/")


@pytest.mark.django_db
def test_me_requires_auth():
    response = get_me()
    assert response.status_code == 401
    assert response["WWW-Authenticate"].startswith("Bearer")


@pytest.mark.django_db
def test_me_accepts_valid_token_without_profile():
    user_id = uuid.uuid4()
    response = get_me(make_token(sub=user_id))
    assert response.status_code == 200
    body = response.json()
    assert body["id"] == str(user_id)
    assert body["email"] == "student@example.com"
    assert body["role"] == "authenticated"
    assert body["profile"] is None


@pytest.mark.django_db
def test_me_returns_profile_row():
    profile = make_profile(role="student", full_name="Ayesha Khan")
    response = get_me(make_token(sub=profile.id))
    assert response.status_code == 200
    assert response.json()["profile"]["full_name"] == "Ayesha Khan"
    assert response.json()["profile"]["role"] == "student"


@pytest.mark.django_db
@pytest.mark.parametrize(
    "token",
    [
        pytest.param(lambda: make_token(secret="wrong-secret-wrong-secret-wrong-secret"), id="bad-signature"),
        pytest.param(lambda: make_token(exp_offset=-60), id="expired"),
        pytest.param(lambda: make_token(aud="anon-audience"), id="wrong-audience"),
        pytest.param(lambda: make_token(sub="not-a-uuid"), id="sub-not-uuid"),
        pytest.param(lambda: "not.a.jwt", id="malformed"),
        pytest.param(
            lambda: jwt.encode(
                {"sub": str(uuid.uuid4()), "aud": "authenticated"}, settings.SUPABASE_JWT_SECRET
            ),
            id="missing-exp",
        ),
        pytest.param(
            lambda: jwt.encode(
                {"sub": str(uuid.uuid4()), "aud": "authenticated", "exp": int(time.time()) + 60},
                key=None,
                algorithm="none",
            ),
            id="alg-none",
        ),
    ],
)
def test_me_rejects_invalid_tokens(token):
    response = get_me(token())
    assert response.status_code == 401


@pytest.mark.django_db
def test_me_rejects_malformed_header():
    assert get_me(raw_header="Bearer a b").status_code == 401
    assert get_me(raw_header="Bearer").status_code == 401


@pytest.mark.django_db
def test_me_rejects_hs256_when_secret_unset(settings):
    token = make_token()
    settings.SUPABASE_JWT_SECRET = ""
    assert get_me(token).status_code == 401
