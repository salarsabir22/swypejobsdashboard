from django.urls import path

from .views import HealthView, JobListView, MeView

urlpatterns = [
    path("health/", HealthView.as_view(), name="health"),
    path("me/", MeView.as_view(), name="me"),
    path("jobs/", JobListView.as_view(), name="job-list"),
]
