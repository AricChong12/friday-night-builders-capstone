"""Django views for TeduhMY map dashboard, report workbench, queue, and commute advisor."""
from __future__ import annotations

import json
import time
from django.http import HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone
from django.views.decorators.http import require_http_methods

from agents.orchestrator import TeduhAgentOrchestrator
from core.models import AgentRun, AgentStepLog, APIStationSnapshot, CoolingSpot, IncidentReport
from services.apims_client import fetch_nearest_apims_station, ipu_health_rules
from services.weather_client import estimate_heat_index


def dashboard(request):
    district = request.GET.get("district", "all")
    category = request.GET.get("category", "all")
    status = request.GET.get("status", "all")

    reports = IncidentReport.objects.all()
    if district != "all":
        reports = reports.filter(district=district)
    if category != "all":
        reports = reports.filter(category=category)
    if status != "all":
        reports = reports.filter(status=status)

    stations = APIStationSnapshot.objects.all()
    cooling_spots = CoolingSpot.objects.all()

    return render(
        request,
        "core/dashboard.html",
        {
            "reports": reports,
            "stations": stations,
            "cooling_spots": cooling_spots,
            "district": district,
            "category": category,
            "status": status,
            "districts": sorted(set(APIStationSnapshot.objects.values_list("district", flat=True))),
        },
    )


@require_http_methods(["GET", "POST"])
def report_new(request):
    if request.method == "POST":
        description = request.POST.get("description", "").strip()
        lat = float(request.POST.get("lat", 3.1065))
        lng = float(request.POST.get("lng", 101.6440))
        district = request.POST.get("district", "Petaling Jaya")
        mukim_taman = request.POST.get("mukim_taman", "Seksyen 2, Petaling Jaya")
        state = request.POST.get("state", "Selangor")
        uploaded = request.FILES.get("photo")

        image_bytes = uploaded.read() if uploaded else None
        image_mime = uploaded.content_type if uploaded else None

        start = time.monotonic()
        try:
            orchestrator = TeduhAgentOrchestrator()
            result = orchestrator.run_triage(
                description=description,
                lat=lat,
                lng=lng,
                district=district,
                mukim_taman=mukim_taman,
                state=state,
                image_bytes=image_bytes,
                image_mime=image_mime,
            )
        except Exception as exc:
            return render(
                request,
                "core/report_new.html",
                {"error": str(exc)},
                status=502,
            )

        report = IncidentReport.objects.create(
            reference_code=result.reference_code,
            title=result.triage.title,
            description=description,
            language_detected=result.triage.language_detected,
            category=result.triage.category,
            severity=result.triage.severity,
            status="ready_for_review" if result.guardrail_passed else "needs_revision",
            district=district,
            mukim_taman=mukim_taman,
            state=state,
            lat=lat,
            lng=lng,
            confidence=result.overall_confidence,
            environmental_context=result.environmental_context,
            primary_agency=result.draft.primary_agency,
            secondary_agencies=result.draft.secondary_agencies,
            escalation_channel=result.draft.escalation_channel,
            subject_bm=result.draft.subject_bm,
            subject_en=result.draft.subject_en,
            summary_bm=result.draft.summary_bm,
            summary_en=result.draft.summary_en,
            requested_action_bm=result.draft.requested_action_bm,
            requested_action_en=result.draft.requested_action_en,
            micro_intervention=result.draft.micro_intervention,
            health_advisory=result.draft.health_advisory,
            priority_tier=result.draft.priority_tier,
        )
        if uploaded:
            uploaded.seek(0)
            report.photo.save(uploaded.name, uploaded, save=True)

        run = AgentRun.objects.create(
            report=report,
            overall_confidence=result.overall_confidence,
            guardrail_passed=result.guardrail_passed,
            guardrail_flags=result.guardrail_flags,
            pii_redacted=result.pii_redacted,
            duration_ms=int((time.monotonic() - start) * 1000),
        )
        for step in result.steps:
            AgentStepLog.objects.create(run=run, **step.model_dump())

        return redirect("queue_detail", pk=report.pk)

    return render(request, "core/report_new.html")


@require_http_methods(["GET", "POST"])
def queue_detail(request, pk: int):
    report = get_object_or_404(IncidentReport, pk=pk)
    if request.method == "POST":
        action = request.POST.get("action", "save")
        report.primary_agency = request.POST.get("primary_agency", report.primary_agency)
        report.escalation_channel = request.POST.get("escalation_channel", report.escalation_channel)
        report.subject_bm = request.POST.get("subject_bm", report.subject_bm)
        report.summary_bm = request.POST.get("summary_bm", report.summary_bm)
        report.subject_en = request.POST.get("subject_en", report.subject_en)
        report.summary_en = request.POST.get("summary_en", report.summary_en)
        report.reviewer_notes = request.POST.get("reviewer_notes", report.reviewer_notes)
        if action == "approve":
            report.status = "approved"
            report.approved_at = timezone.now()
        elif action == "revise":
            report.status = "needs_revision"
        report.save()
        return redirect("queue_detail", pk=report.pk)

    latest_run = report.agent_runs.prefetch_related("steps").first()
    return render(
        request,
        "core/queue_detail.html",
        {"report": report, "latest_run": latest_run},
    )


def export_packet(request, pk: int, fmt: str):
    report = get_object_or_404(IncidentReport, pk=pk)
    if fmt == "json":
        payload = {
            "reference_code": report.reference_code,
            "title": report.title,
            "category": report.category,
            "severity": report.severity,
            "status": report.status,
            "location": {
                "mukim_taman": report.mukim_taman,
                "district": report.district,
                "state": report.state,
                "lat": report.lat,
                "lng": report.lng,
            },
            "environmental_context": report.environmental_context,
            "draft": {
                "primary_agency": report.primary_agency,
                "escalation_channel": report.escalation_channel,
                "subject_bm": report.subject_bm,
                "summary_bm": report.summary_bm,
                "subject_en": report.subject_en,
                "summary_en": report.summary_en,
                "micro_intervention": report.micro_intervention,
                "health_advisory": report.health_advisory,
            },
        }
        return JsonResponse(payload, json_dumps_params={"indent": 2})

    md = (
        f"# TeduhMY Escalation Brief — {report.reference_code}\n\n"
        f"- **Title:** {report.title}\n"
        f"- **Agency:** {report.primary_agency} ({report.escalation_channel})\n"
        f"- **Coordinates:** {report.lat:.4f}, {report.lng:.4f}\n\n"
        f"## Ringkasan (BM)\n**{report.subject_bm}**\n\n{report.summary_bm}\n\n"
        f"## Summary (EN)\n**{report.subject_en}**\n\n{report.summary_en}\n"
    )
    resp = HttpResponse(md, content_type="text/markdown; charset=utf-8")
    resp["Content-Disposition"] = f'attachment; filename="{report.reference_code}.md"'
    return resp


def advisor(request):
    lat = float(request.GET.get("lat", 2.8195))
    lng = float(request.GET.get("lng", 101.8068))
    hour_a = int(request.GET.get("hour_a", 8))
    hour_b = int(request.GET.get("hour_b", 13))

    station = fetch_nearest_apims_station(lat, lng)
    rules = ipu_health_rules(station.ipu)
    heat_a = estimate_heat_index(lat, lng, hour_a)
    heat_b = estimate_heat_index(lat, lng, hour_b)
    spots = CoolingSpot.objects.all()[:4]

    return render(
        request,
        "core/advisor.html",
        {
            "station": station,
            "rules": rules,
            "heat_a": heat_a,
            "heat_b": heat_b,
            "hour_a": hour_a,
            "hour_b": hour_b,
            "spots": spots,
        },
    )
