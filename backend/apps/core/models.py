"""
Read-only Django mappings of tables owned by Supabase (schema in Supabase, migrations in
supabase/migrations). `managed = False` means Django never creates, alters or drops them.

Only the columns the API needs are mapped; add more as endpoints need them. Column names match
types/index.ts in the Next.js app.
"""

from django.db import models

from .fields import TextArrayField


class SupabaseModel(models.Model):
    class Meta:
        abstract = True
        managed = False


class Profile(SupabaseModel):
    """public.profiles: one row per auth.users id."""

    id = models.UUIDField(primary_key=True)
    role = models.TextField()  # student | recruiter | admin | university
    full_name = models.TextField(null=True)
    avatar_url = models.TextField(null=True)
    bio = models.TextField(null=True)
    job_title = models.TextField(null=True)
    created_at = models.DateTimeField()
    updated_at = models.DateTimeField()

    class Meta(SupabaseModel.Meta):
        db_table = "profiles"

    def __str__(self) -> str:
        return self.full_name or str(self.id)


class RecruiterProfile(SupabaseModel):
    """public.recruiter_profiles: the employer/company record (id = profiles.id)."""

    profile = models.OneToOneField(
        Profile, primary_key=True, db_column="id", on_delete=models.DO_NOTHING, related_name="recruiter"
    )
    company_name = models.TextField()
    logo_url = models.TextField(null=True)
    industry = models.TextField(null=True)
    website_url = models.TextField(null=True)
    is_approved = models.BooleanField(default=False)
    created_at = models.DateTimeField()
    updated_at = models.DateTimeField()

    class Meta(SupabaseModel.Meta):
        db_table = "recruiter_profiles"

    def __str__(self) -> str:
        return self.company_name


class JobQuerySet(models.QuerySet):
    def open(self):
        """
        Jobs any visitor may see: live, not closed or deleted, approved network-wide, and not past
        the application deadline. Campus-only approvals (job_reviews) are not considered here.
        """
        from django.db.models import Q
        from django.utils import timezone

        today = timezone.now().date()
        return self.filter(
            is_active=True,
            closed_at__isnull=True,
            deleted_at__isnull=True,
            moderation_status="approved",
        ).filter(Q(application_deadline__isnull=True) | Q(application_deadline__gte=today))


class Job(SupabaseModel):
    """public.jobs"""

    id = models.UUIDField(primary_key=True)
    recruiter = models.ForeignKey(
        RecruiterProfile, db_column="recruiter_id", on_delete=models.DO_NOTHING, related_name="jobs"
    )
    title = models.TextField()
    description = models.TextField(null=True)
    job_type = models.TextField()
    location = models.TextField(null=True)
    category = models.TextField(null=True)
    is_remote = models.BooleanField(default=False)
    is_hybrid = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    required_skills = TextArrayField(default=list)
    salary_min = models.IntegerField(null=True)
    salary_max = models.IntegerField(null=True)
    salary_currency = models.TextField(null=True)
    experience_level = models.TextField(default="any")
    moderation_status = models.TextField(default="pending")
    application_deadline = models.DateField(null=True)
    closed_at = models.DateTimeField(null=True)
    deleted_at = models.DateTimeField(null=True)
    created_at = models.DateTimeField()
    updated_at = models.DateTimeField()

    objects = JobQuerySet.as_manager()

    class Meta(SupabaseModel.Meta):
        db_table = "jobs"
        ordering = ["-created_at", "id"]

    def __str__(self) -> str:
        return self.title


class JobSwipe(SupabaseModel):
    """public.job_swipes: a student's swipe on a job (right = applied, left = pass, saved)."""

    id = models.UUIDField(primary_key=True)
    student = models.ForeignKey(
        Profile, db_column="student_id", on_delete=models.DO_NOTHING, related_name="job_swipes"
    )
    job = models.ForeignKey(Job, db_column="job_id", on_delete=models.DO_NOTHING, related_name="swipes")
    direction = models.TextField()
    created_at = models.DateTimeField()

    class Meta(SupabaseModel.Meta):
        db_table = "job_swipes"

    def __str__(self) -> str:
        return f"{self.student_id} {self.direction} {self.job_id}"
