from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from .factories import make_job, make_recruiter


@pytest.mark.django_db
def test_jobs_lists_only_open_jobs():
    recruiter = make_recruiter(company_name="Acme")
    now = timezone.now()
    today = now.date()
    open_job = make_job(recruiter, title="Open")
    make_job(recruiter, title="Future deadline", application_deadline=today + timedelta(days=3))
    make_job(recruiter, title="Inactive", is_active=False)
    make_job(recruiter, title="Pending", moderation_status="pending")
    make_job(recruiter, title="Rejected", moderation_status="rejected")
    make_job(recruiter, title="Closed", closed_at=now)
    make_job(recruiter, title="Deleted", deleted_at=now)
    make_job(recruiter, title="Past deadline", application_deadline=today - timedelta(days=1))

    response = APIClient().get("/api/jobs/")
    assert response.status_code == 200
    body = response.json()
    titles = {job["title"] for job in body["results"]}
    assert titles == {"Open", "Future deadline"}
    assert body["count"] == 2

    job = next(j for j in body["results"] if j["title"] == "Open")
    assert job["id"] == str(open_job.id)
    assert job["company_name"] == "Acme"
    assert job["recruiter_id"] == str(recruiter.pk)
    assert job["required_skills"] == ["python", "sql"]


@pytest.mark.django_db
def test_jobs_are_paginated_newest_first(settings):
    recruiter = make_recruiter()
    for i in range(25):
        make_job(recruiter, title=f"Job {i}", minutes_ago=i)

    client = APIClient()
    first = client.get("/api/jobs/").json()
    assert first["count"] == 25
    assert len(first["results"]) == 20
    assert first["results"][0]["title"] == "Job 0"
    assert first["next"] is not None

    second = client.get("/api/jobs/?page=2").json()
    assert len(second["results"]) == 5
    assert second["results"][-1]["title"] == "Job 24"


@pytest.mark.django_db
def test_jobs_is_read_only():
    response = APIClient().post("/api/jobs/", {"title": "x"}, format="json")
    assert response.status_code == 405
