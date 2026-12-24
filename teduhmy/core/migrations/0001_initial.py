# Generated initial migration for TeduhMY core models
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    initial = True
    dependencies = []

    operations = [
        migrations.CreateModel(
            name="APIStationSnapshot",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("station_code", models.CharField(max_length=24, unique=True)),
                ("name", models.CharField(max_length=120)),
                ("district", models.CharField(db_index=True, max_length=100)),
                ("state", models.CharField(max_length=80)),
                ("lat", models.FloatField()),
                ("lng", models.FloatField()),
                ("ipu", models.PositiveIntegerField()),
                ("band", models.CharField(max_length=32)),
                ("pm25", models.FloatField(default=0.0)),
                ("temp_c", models.FloatField(default=33.0)),
                ("humidity_pct", models.PositiveIntegerField(default=70)),
                ("heat_index_c", models.FloatField(default=40.0)),
                ("source", models.CharField(default="fixture", max_length=24)),
                ("recorded_at", models.DateTimeField(auto_now=True)),
            ],
            options={"ordering": ["-ipu", "name"]},
        ),
        migrations.CreateModel(
            name="CoolingSpot",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("name", models.CharField(max_length=160)),
                (
                    "spot_type",
                    models.CharField(
                        choices=[
                            ("park", "Park / Urban Forest"),
                            ("lrt_ktm", "LRT / MRT / KTM Station"),
                            ("library", "Public Library"),
                            ("mall", "Air-Conditioned Mall"),
                            ("shaded_corridor", "Covered Walkway"),
                        ],
                        max_length=32,
                    ),
                ),
                ("district", models.CharField(db_index=True, max_length=100)),
                ("state", models.CharField(max_length=80)),
                ("lat", models.FloatField()),
                ("lng", models.FloatField()),
                ("shade_rating", models.CharField(max_length=120)),
                ("operating_hours", models.CharField(default="06:00 – 22:00", max_length=60)),
                ("notes", models.TextField(blank=True)),
            ],
            options={"ordering": ["district", "name"]},
        ),
        migrations.CreateModel(
            name="IncidentReport",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("reference_code", models.CharField(db_index=True, max_length=32, unique=True)),
                ("title", models.CharField(max_length=200)),
                ("description", models.TextField()),
                ("language_detected", models.CharField(default="Malay / English", max_length=40)),
                (
                    "category",
                    models.CharField(
                        choices=[
                            ("haze_open_burning", "Haze & Open Burning"),
                            ("urban_heat_island", "Urban Heat Island"),
                            ("tree_canopy_loss", "Tree Canopy Loss"),
                            ("drainage_flood_risk", "Drainage & Flood Risk"),
                        ],
                        db_index=True,
                        max_length=40,
                    ),
                ),
                (
                    "severity",
                    models.CharField(
                        choices=[
                            ("low", "Low"),
                            ("moderate", "Moderate"),
                            ("high", "High"),
                            ("critical", "Critical"),
                        ],
                        default="moderate",
                        max_length=20,
                    ),
                ),
                (
                    "status",
                    models.CharField(
                        choices=[
                            ("queued", "Queued"),
                            ("triaging", "Triaging"),
                            ("ready_for_review", "Ready for Review"),
                            ("approved", "Approved"),
                            ("needs_revision", "Needs Revision"),
                        ],
                        db_index=True,
                        default="queued",
                        max_length=24,
                    ),
                ),
                ("district", models.CharField(db_index=True, max_length=100)),
                ("mukim_taman", models.CharField(max_length=140)),
                ("state", models.CharField(max_length=80)),
                ("lat", models.FloatField()),
                ("lng", models.FloatField()),
                ("photo", models.ImageField(blank=True, null=True, upload_to="incident_photos/")),
                ("confidence", models.FloatField(default=0.0)),
                ("environmental_context", models.JSONField(blank=True, default=dict)),
                ("primary_agency", models.CharField(blank=True, max_length=180)),
                ("secondary_agencies", models.JSONField(blank=True, default=list)),
                ("escalation_channel", models.CharField(blank=True, max_length=120)),
                ("subject_bm", models.CharField(blank=True, max_length=240)),
                ("subject_en", models.CharField(blank=True, max_length=240)),
                ("summary_bm", models.TextField(blank=True)),
                ("summary_en", models.TextField(blank=True)),
                ("requested_action_bm", models.TextField(blank=True)),
                ("requested_action_en", models.TextField(blank=True)),
                ("micro_intervention", models.TextField(blank=True)),
                ("health_advisory", models.TextField(blank=True)),
                ("priority_tier", models.CharField(blank=True, max_length=80)),
                ("reviewer_notes", models.TextField(blank=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("approved_at", models.DateTimeField(blank=True, null=True)),
                (
                    "duplicate_of",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="duplicates",
                        to="core.incidentreport",
                    ),
                ),
            ],
            options={"ordering": ["-created_at"]},
        ),
        migrations.CreateModel(
            name="AgentRun",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("model_name", models.CharField(default="gemini-2.5-flash", max_length=80)),
                ("status", models.CharField(default="completed", max_length=24)),
                ("overall_confidence", models.FloatField(default=0.0)),
                ("guardrail_passed", models.BooleanField(default=True)),
                ("guardrail_flags", models.JSONField(blank=True, default=list)),
                ("pii_redacted", models.BooleanField(default=False)),
                ("duration_ms", models.PositiveIntegerField(default=0)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "report",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="agent_runs",
                        to="core.incidentreport",
                    ),
                ),
            ],
            options={"ordering": ["-created_at"]},
        ),
        migrations.CreateModel(
            name="AgentStepLog",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("step_order", models.PositiveIntegerField()),
                ("step_name", models.CharField(max_length=140)),
                ("agent_role", models.CharField(max_length=60)),
                ("status", models.CharField(default="completed", max_length=24)),
                ("tool_name", models.CharField(blank=True, max_length=80, null=True)),
                ("tool_args", models.JSONField(blank=True, null=True)),
                ("tool_result", models.JSONField(blank=True, null=True)),
                ("reasoning_summary", models.TextField()),
                ("confidence", models.FloatField(blank=True, null=True)),
                ("latency_ms", models.PositiveIntegerField(default=0)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "run",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="steps",
                        to="core.agentrun",
                    ),
                ),
            ],
            options={"ordering": ["step_order"]},
        ),
    ]
