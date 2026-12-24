"""Django models for TeduhMY (SQLite default, PostGIS-ready lat/lng coordinates)."""
from django.db import models


class APIStationSnapshot(models.Model):
    station_code = models.CharField(max_length=24, unique=True)
    name = models.CharField(max_length=120)
    district = models.CharField(max_length=100, db_index=True)
    state = models.CharField(max_length=80)
    lat = models.FloatField()
    lng = models.FloatField()
    ipu = models.PositiveIntegerField()
    band = models.CharField(max_length=32)
    pm25 = models.FloatField(default=0.0)
    temp_c = models.FloatField(default=33.0)
    humidity_pct = models.PositiveIntegerField(default=70)
    heat_index_c = models.FloatField(default=40.0)
    source = models.CharField(max_length=24, default="fixture")
    recorded_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-ipu", "name"]

    def __str__(self) -> str:
        return f"{self.name} ({self.station_code}) — IPU {self.ipu}"


class CoolingSpot(models.Model):
    SPOT_TYPES = [
        ("park", "Park / Urban Forest"),
        ("lrt_ktm", "LRT / MRT / KTM Station"),
        ("library", "Public Library"),
        ("mall", "Air-Conditioned Mall"),
        ("shaded_corridor", "Covered Walkway"),
    ]

    name = models.CharField(max_length=160)
    spot_type = models.CharField(max_length=32, choices=SPOT_TYPES)
    district = models.CharField(max_length=100, db_index=True)
    state = models.CharField(max_length=80)
    lat = models.FloatField()
    lng = models.FloatField()
    shade_rating = models.CharField(max_length=120)
    operating_hours = models.CharField(max_length=60, default="06:00 – 22:00")
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["district", "name"]

    def __str__(self) -> str:
        return f"{self.name} ({self.district})"


class IncidentReport(models.Model):
    CATEGORIES = [
        ("haze_open_burning", "Haze & Open Burning"),
        ("urban_heat_island", "Urban Heat Island"),
        ("tree_canopy_loss", "Tree Canopy Loss"),
        ("drainage_flood_risk", "Drainage & Flood Risk"),
    ]
    SEVERITIES = [
        ("low", "Low"),
        ("moderate", "Moderate"),
        ("high", "High"),
        ("critical", "Critical"),
    ]
    STATUSES = [
        ("queued", "Queued"),
        ("triaging", "Triaging"),
        ("ready_for_review", "Ready for Review"),
        ("approved", "Approved"),
        ("needs_revision", "Needs Revision"),
    ]

    reference_code = models.CharField(max_length=32, unique=True, db_index=True)
    title = models.CharField(max_length=200)
    description = models.TextField()
    language_detected = models.CharField(max_length=40, default="Malay / English")
    category = models.CharField(max_length=40, choices=CATEGORIES, db_index=True)
    severity = models.CharField(max_length=20, choices=SEVERITIES, default="moderate")
    status = models.CharField(max_length=24, choices=STATUSES, default="queued", db_index=True)

    district = models.CharField(max_length=100, db_index=True)
    mukim_taman = models.CharField(max_length=140)
    state = models.CharField(max_length=80)
    lat = models.FloatField()
    lng = models.FloatField()
    photo = models.ImageField(upload_to="incident_photos/", blank=True, null=True)

    duplicate_of = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.SET_NULL, related_name="duplicates"
    )
    confidence = models.FloatField(default=0.0)
    environmental_context = models.JSONField(default=dict, blank=True)

    # Bilingual SISPAA / Majlis Escalation Packet
    primary_agency = models.CharField(max_length=180, blank=True)
    secondary_agencies = models.JSONField(default=list, blank=True)
    escalation_channel = models.CharField(max_length=120, blank=True)
    subject_bm = models.CharField(max_length=240, blank=True)
    subject_en = models.CharField(max_length=240, blank=True)
    summary_bm = models.TextField(blank=True)
    summary_en = models.TextField(blank=True)
    requested_action_bm = models.TextField(blank=True)
    requested_action_en = models.TextField(blank=True)
    micro_intervention = models.TextField(blank=True)
    health_advisory = models.TextField(blank=True)
    priority_tier = models.CharField(max_length=80, blank=True)
    reviewer_notes = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    approved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.reference_code}: {self.title}"


class AgentRun(models.Model):
    report = models.ForeignKey(IncidentReport, on_delete=models.CASCADE, related_name="agent_runs")
    model_name = models.CharField(max_length=80, default="gemini-2.5-flash")
    status = models.CharField(max_length=24, default="completed")
    overall_confidence = models.FloatField(default=0.0)
    guardrail_passed = models.BooleanField(default=True)
    guardrail_flags = models.JSONField(default=list, blank=True)
    pii_redacted = models.BooleanField(default=False)
    duration_ms = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class AgentStepLog(models.Model):
    run = models.ForeignKey(AgentRun, on_delete=models.CASCADE, related_name="steps")
    step_order = models.PositiveIntegerField()
    step_name = models.CharField(max_length=140)
    agent_role = models.CharField(max_length=60)
    status = models.CharField(max_length=24, default="completed")
    tool_name = models.CharField(max_length=80, blank=True, null=True)
    tool_args = models.JSONField(null=True, blank=True)
    tool_result = models.JSONField(null=True, blank=True)
    reasoning_summary = models.TextField()
    confidence = models.FloatField(null=True, blank=True)
    latency_ms = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["step_order"]
