import logging

from django.db import DatabaseError, connection
from rest_framework import generics, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Job, Profile
from .serializers import JobSerializer, ProfileSerializer

logger = logging.getLogger(__name__)


class HealthView(APIView):
    """GET /api/health/ - liveness plus a `SELECT 1` against the database."""

    authentication_classes: list = []
    permission_classes = [AllowAny]

    def get(self, request):
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
        except DatabaseError:
            logger.exception("Health check: database unreachable")
            return Response(
                {"status": "error", "database": "unavailable"},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        return Response({"status": "ok", "database": connection.vendor})


class MeView(APIView):
    """GET /api/me/ - the caller's Supabase user id (JWT sub) and their profiles row, if any."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        profile = Profile.objects.filter(pk=user.id).first()
        return Response(
            {
                "id": str(user.id),
                "email": user.email,
                "role": user.role,
                "profile": ProfileSerializer(profile).data if profile else None,
            }
        )


class JobListView(generics.ListAPIView):
    """GET /api/jobs/ - paginated open jobs (see JobQuerySet.open)."""

    permission_classes = [AllowAny]
    serializer_class = JobSerializer

    def get_queryset(self):
        return Job.objects.open().select_related("recruiter")
