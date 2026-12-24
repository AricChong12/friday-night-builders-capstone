from django.contrib import admin
from .models import AgentRun, AgentStepLog, APIStationSnapshot, CoolingSpot, IncidentReport


class AgentStepInline(admin.TabularInline):
    model = AgentStepLog
    extra = 0
    readonly_fields = ("step_order", "step_name", "agent_role", "tool_name", "latency_ms", "reasoning_summary")


@admin.register(IncidentReport)
class IncidentReportAdmin(admin.ModelAdmin):
    list_display = ("reference_code", "title", "category", "severity", "district", "status", "updated_at")
    list_filter = ("category", "severity", "status", "district")
    search_fields = ("reference_code", "title", "mukim_taman", "description")


@admin.register(AgentRun)
class AgentRunAdmin(admin.ModelAdmin):
    list_display = ("report", "model_name", "overall_confidence", "guardrail_passed", "pii_redacted", "created_at")
    inlines = [AgentStepInline]


admin.site.register(APIStationSnapshot)
admin.site.register(CoolingSpot)
