from django.urls import path
from . import views

urlpatterns = [
    path("", views.dashboard, name="dashboard"),
    path("reports/new/", views.report_new, name="report_new"),
    path("queue/<int:pk>/", views.queue_detail, name="queue_detail"),
    path("queue/<int:pk>/export/<str:fmt>/", views.export_packet, name="export_packet"),
    path("advisor/", views.advisor, name="advisor"),
]
