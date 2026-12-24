"""Weather & tropical heat-index adapter (MetMalaysia optional + deterministic fallback)."""
from __future__ import annotations

import os
from dataclasses import dataclass

import requests


@dataclass(frozen=True)
class HeatIndexEstimate:
    temp_c: float
    humidity_pct: int
    heat_index_c: float
    warning: str
    hour_evaluated: int
    source: str


def _rothfusz_c(temp_c: float, rh: int) -> float:
    t = temp_c * 1.8 + 32.0
    hi_f = (
        -42.379
        + 2.04901523 * t
        + 10.14333127 * rh
        - 0.22475541 * t * rh
        - 0.00683783 * t * t
        - 0.05481717 * rh * rh
        + 0.00122874 * t * t * rh
        + 0.00085282 * t * rh * rh
        - 0.00000199 * t * t * rh * rh
    )
    return round((hi_f - 32.0) / 1.8, 1)


def estimate_heat_index(lat: float, lng: float, hour_of_day: int = 13) -> HeatIndexEstimate:
    met_url = os.getenv("MET_API_URL", "").strip()
    met_token = os.getenv("MET_API_TOKEN", "").strip()
    if met_url and met_token:
        try:
            resp = requests.get(
                met_url,
                headers={"Authorization": f"METToken {met_token}"},
                params={"lat": lat, "lng": lng},
                timeout=3,
            )
            resp.raise_for_status()
            payload = resp.json()
            temp_c = float(payload["temp_c"])
            humidity_pct = int(payload["humidity_pct"])
            hi_c = _rothfusz_c(temp_c, humidity_pct)
            return HeatIndexEstimate(
                temp_c=temp_c,
                humidity_pct=humidity_pct,
                heat_index_c=hi_c,
                warning=_heat_warning(hi_c),
                hour_evaluated=hour_of_day,
                source="live_met",
            )
        except Exception:
            pass

    # Diurnal tropical baseline for Peninsular Malaysia
    base_temp = 34.4 if lat < 3.6 else 32.6
    base_rh = 67 if lat < 3.6 else 74
    if hour_of_day < 9:
        temp_c, rh = round(base_temp - 4.6, 1), min(94, base_rh + 14)
    elif hour_of_day < 11:
        temp_c, rh = round(base_temp - 2.2, 1), min(90, base_rh + 6)
    elif 12 <= hour_of_day <= 15:
        temp_c, rh = round(base_temp + 0.4, 1), max(55, base_rh - 1)
    elif 16 <= hour_of_day <= 18:
        temp_c, rh = round(base_temp - 1.5, 1), min(88, base_rh + 5)
    else:
        temp_c, rh = round(base_temp - 3.6, 1), min(92, base_rh + 10)

    hi_c = _rothfusz_c(temp_c, rh)
    return HeatIndexEstimate(
        temp_c=temp_c,
        humidity_pct=rh,
        heat_index_c=hi_c,
        warning=_heat_warning(hi_c),
        hour_evaluated=hour_of_day,
        source="fixture",
    )


def _heat_warning(heat_index_c: float) -> str:
    if heat_index_c >= 43.0:
        return "Danger — avoid unshaded asphalt; high risk of heat exhaustion."
    if heat_index_c >= 40.0:
        return "High heat stress — prioritise shaded corridors and hydration."
    if heat_index_c >= 36.0:
        return "Caution — moderate thermal discomfort during midday exposure."
    return "Nominal tropical comfort — carry water for longer walks."
