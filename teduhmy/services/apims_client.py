"""DOE APIMS / IPU adapter with graceful fallback to deterministic Malaysian fixtures."""
from __future__ import annotations

import math
import os
from dataclasses import dataclass
from typing import Any

import requests


@dataclass(frozen=True)
class StationReading:
    station_code: str
    name: str
    district: str
    state: str
    lat: float
    lng: float
    ipu: int
    band: str
    pm25: float
    source: str


FIXTURE_STATIONS: list[dict[str, Any]] = [
    {"station_code": "CA16B", "name": "Petaling Jaya", "district": "Petaling Jaya", "state": "Selangor", "lat": 3.1095, "lng": 101.6432, "ipu": 84, "pm25": 29.4},
    {"station_code": "CA15W", "name": "Cheras", "district": "Cheras", "state": "Kuala Lumpur", "lat": 3.1068, "lng": 101.7176, "ipu": 112, "pm25": 41.8},
    {"station_code": "CA19N", "name": "Nilai", "district": "Nilai", "state": "Negeri Sembilan", "lat": 2.8213, "lng": 101.8112, "ipu": 128, "pm25": 48.2},
    {"station_code": "CA20N", "name": "Seremban", "district": "Seremban", "state": "Negeri Sembilan", "lat": 2.7258, "lng": 101.9424, "ipu": 91, "pm25": 32.1},
    {"station_code": "CA05P", "name": "Seberang Jaya", "district": "Penang", "state": "Pulau Pinang", "lat": 5.3982, "lng": 100.4041, "ipu": 46, "pm25": 14.5},
    {"station_code": "CA25J", "name": "Larkin", "district": "Johor Bahru", "state": "Johor", "lat": 1.4947, "lng": 103.7414, "ipu": 76, "pm25": 25.0},
]


def classify_ipu_band(ipu: int) -> str:
    if ipu <= 50:
        return "Good"
    if ipu <= 100:
        return "Moderate"
    if ipu <= 200:
        return "Unhealthy"
    if ipu <= 300:
        return "Very Unhealthy"
    return "Hazardous"


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def ipu_health_rules(ipu: int) -> dict[str, str]:
    band = classify_ipu_band(ipu)
    if ipu <= 50:
        return {
            "band": band,
            "school_outdoor_rule": "Normal outdoor lessons and school sports permitted.",
            "kkm_mask_guidance": "No mask required for air quality.",
            "hydration_rule": "500 ml water per hour outdoors.",
        }
    if ipu <= 100:
        return {
            "band": band,
            "school_outdoor_rule": "Outdoor activities allowed; monitor asthmatic students.",
            "kkm_mask_guidance": "Optional KF94/surgical mask for sensitive groups.",
            "hydration_rule": "250 ml water every 40 minutes outdoors.",
        }
    if ipu <= 200:
        return {
            "band": band,
            "school_outdoor_rule": "KPM cutoff (>100 IPU): Suspend strenuous outdoor sports and assemblies.",
            "kkm_mask_guidance": "N95 respirator advised for outdoor workers and sensitive groups.",
            "hydration_rule": "Hydrate every 20–30 minutes; avoid 12:00–15:30 sun exposure.",
        }
    if ipu <= 300:
        return {
            "band": band,
            "school_outdoor_rule": "KPM cutoff (>200 IPU): Consider school closure and remote classes.",
            "kkm_mask_guidance": "N95 mandatory outdoors; stay indoors with filtration.",
            "hydration_rule": "Frequent hydration and immediate rest in air-conditioned shelter.",
        }
    return {
        "band": band,
        "school_outdoor_rule": "Hazardous (>300 IPU): Suspend all outdoor operations and classes.",
        "kkm_mask_guidance": "Remain indoors with sealed windows and HEPA filtration.",
        "hydration_rule": "Monitor respiratory symptoms; seek clinic care promptly.",
    }


def fetch_nearest_apims_station(lat: float, lng: float) -> StationReading:
    """Queries APIMS_API_URL when configured, otherwise returns the nearest Malaysian fixture."""
    api_url = os.getenv("APIMS_API_URL", "").strip()
    if api_url:
        try:
            resp = requests.get(api_url, params={"lat": lat, "lng": lng}, timeout=3)
            resp.raise_for_status()
            data = resp.json()
            ipu_val = int(data["ipu"])
            return StationReading(
                station_code=str(data.get("station_code", "LIVE")),
                name=str(data["name"]),
                district=str(data.get("district", data["name"])),
                state=str(data.get("state", "Malaysia")),
                lat=float(data.get("lat", lat)),
                lng=float(data.get("lng", lng)),
                ipu=ipu_val,
                band=classify_ipu_band(ipu_val),
                pm25=float(data.get("pm25", round(ipu_val * 0.36, 1))),
                source="live_apims",
            )
        except Exception:
            pass

    nearest = min(
        FIXTURE_STATIONS,
        key=lambda s: haversine_km(lat, lng, s["lat"], s["lng"]),
    )
    return StationReading(
        station_code=nearest["station_code"],
        name=nearest["name"],
        district=nearest["district"],
        state=nearest["state"],
        lat=nearest["lat"],
        lng=nearest["lng"],
        ipu=nearest["ipu"],
        band=classify_ipu_band(nearest["ipu"]),
        pm25=nearest["pm25"],
        source="fixture",
    )
