"""Tool/function declarations executed by the Environmental Context Agent."""
from __future__ import annotations

from dataclasses import asdict
from typing import Any

from google.genai import types

from services.apims_client import fetch_nearest_apims_station, haversine_km
from services.weather_client import estimate_heat_index


def get_apims_ipu(lat: float, lng: float) -> dict[str, Any]:
    """Fetch nearest Malaysia DOE APIMS / IPU station reading and PM2.5."""
    return asdict(fetch_nearest_apims_station(lat, lng))


def get_heat_index(lat: float, lng: float, hour_of_day: int = 13) -> dict[str, Any]:
    """Estimate tropical Malaysian heat index (°C) and thermal stress warning."""
    return asdict(estimate_heat_index(lat, lng, hour_of_day))


def find_cooling_spots(lat: float, lng: float, limit: int = 3) -> dict[str, Any]:
    """Query CoolingSpot records in Django DB ordered by distance from lat/lng."""
    from core.models import CoolingSpot

    spots = []
    for spot in CoolingSpot.objects.all():
        spots.append(
            {
                "id": spot.id,
                "name": spot.name,
                "spot_type": spot.spot_type,
                "district": spot.district,
                "shade_rating": spot.shade_rating,
                "operating_hours": spot.operating_hours,
                "distance_km": round(haversine_km(lat, lng, spot.lat, spot.lng), 2),
            }
        )
    spots.sort(key=lambda s: s["distance_km"])
    return {"spots": spots[:limit]}


def find_nearby_reports(
    lat: float, lng: float, radius_km: float = 2.0, exclude_id: int | None = None
) -> dict[str, Any]:
    """Search recent IncidentReport rows in the same taman/mukim for duplicate clustering."""
    from core.models import IncidentReport

    qs = IncidentReport.objects.all()
    if exclude_id is not None:
        qs = qs.exclude(id=exclude_id)

    matches = []
    for report in qs:
        dist = haversine_km(lat, lng, report.lat, report.lng)
        if dist <= radius_km:
            matches.append(
                {
                    "id": report.id,
                    "reference_code": report.reference_code,
                    "title": report.title,
                    "category": report.category,
                    "status": report.status,
                    "mukim_taman": report.mukim_taman,
                    "distance_km": round(dist, 2),
                }
            )
    matches.sort(key=lambda m: m["distance_km"])
    return {"matches": matches[:5]}


TOOL_DISPATCH = {
    "get_apims_ipu": get_apims_ipu,
    "get_heat_index": get_heat_index,
    "find_cooling_spots": find_cooling_spots,
    "find_nearby_reports": find_nearby_reports,
}

GEMINI_TOOL_DECLARATIONS = types.Tool(
    function_declarations=[
        types.FunctionDeclaration(
            name="get_apims_ipu",
            description="Fetch nearest Malaysia DOE APIMS/IPU station reading and PM2.5.",
            parameters={
                "type": "OBJECT",
                "properties": {
                    "lat": {"type": "NUMBER"},
                    "lng": {"type": "NUMBER"},
                },
                "required": ["lat", "lng"],
            },
        ),
        types.FunctionDeclaration(
            name="get_heat_index",
            description="Estimate tropical Malaysian heat index (°C) and warning for lat/lng and hour.",
            parameters={
                "type": "OBJECT",
                "properties": {
                    "lat": {"type": "NUMBER"},
                    "lng": {"type": "NUMBER"},
                    "hour_of_day": {"type": "INTEGER"},
                },
                "required": ["lat", "lng"],
            },
        ),
        types.FunctionDeclaration(
            name="find_cooling_spots",
            description="Locate nearest shaded parks, LRT/KTM concourses, libraries, or malls.",
            parameters={
                "type": "OBJECT",
                "properties": {
                    "lat": {"type": "NUMBER"},
                    "lng": {"type": "NUMBER"},
                    "limit": {"type": "INTEGER"},
                },
                "required": ["lat", "lng"],
            },
        ),
        types.FunctionDeclaration(
            name="find_nearby_reports",
            description="Find existing citizen reports within radius_km to flag duplicate clusters.",
            parameters={
                "type": "OBJECT",
                "properties": {
                    "lat": {"type": "NUMBER"},
                    "lng": {"type": "NUMBER"},
                    "radius_km": {"type": "NUMBER"},
                },
                "required": ["lat", "lng"],
            },
        ),
    ]
)
