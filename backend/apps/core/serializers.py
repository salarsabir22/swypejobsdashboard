from rest_framework import serializers

from .models import Job, Profile


class ProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = Profile
        fields = ["id", "role", "full_name", "avatar_url", "bio", "job_title", "created_at", "updated_at"]


class JobSerializer(serializers.ModelSerializer):
    recruiter_id = serializers.UUIDField(read_only=True)
    required_skills = serializers.ListField(child=serializers.CharField(), read_only=True)
    company_name = serializers.CharField(source="recruiter.company_name", read_only=True)
    company_logo_url = serializers.CharField(source="recruiter.logo_url", read_only=True, allow_null=True)

    class Meta:
        model = Job
        fields = [
            "id",
            "title",
            "description",
            "job_type",
            "location",
            "category",
            "is_remote",
            "is_hybrid",
            "required_skills",
            "salary_min",
            "salary_max",
            "salary_currency",
            "experience_level",
            "application_deadline",
            "recruiter_id",
            "company_name",
            "company_logo_url",
            "created_at",
        ]
        read_only_fields = fields
