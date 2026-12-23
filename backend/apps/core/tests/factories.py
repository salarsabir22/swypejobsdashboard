import uuid
from datetime import timedelta

from django.utils import timezone

from apps.core.models import Job, Profile, RecruiterProfile


def make_profile(role="student", **kwargs) -> Profile:
    now = timezone.now()
    defaults = {
        "id": uuid.uuid4(),
        "role": role,
        "full_name": "Test User",
        "created_at": now,
        "updated_at": now,
    }
    defaults.update(kwargs)
    return Profile.objects.create(**defaults)


def make_recruiter(company_name="Acme", **kwargs) -> RecruiterProfile:
    now = timezone.now()
    profile = make_profile(role="recruiter")
    defaults = {"profile": profile, "company_name": company_name, "created_at": now, "updated_at": now}
    defaults.update(kwargs)
    return RecruiterProfile.objects.create(**defaults)


def make_job(recruiter: RecruiterProfile, minutes_ago: int = 0, **kwargs) -> Job:
    created = timezone.now() - timedelta(minutes=minutes_ago)
    defaults = {
        "id": uuid.uuid4(),
        "recruiter": recruiter,
        "title": "Software Intern",
        "job_type": "internship",
        "is_active": True,
        "moderation_status": "approved",
        "required_skills": ["python", "sql"],
        "created_at": created,
        "updated_at": created,
    }
    defaults.update(kwargs)
    return Job.objects.create(**defaults)
