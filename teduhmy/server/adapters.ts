import type { APIStationSnapshot, CoolingSpot, IncidentReport, IPUBand } from '../src/types.ts';
import { SEEDED_COOLING_SPOTS, SEEDED_STATIONS } from './fixtures.ts';

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function classifyIpuBand(ipu: number): IPUBand {
  if (ipu <= 50) return 'Good';
  if (ipu <= 100) return 'Moderate';
  if (ipu <= 200) return 'Unhealthy';
  if (ipu <= 300) return 'Very Unhealthy';
  return 'Hazardous';
}

export function ipuGuidance(ipu: number) {
  const band = classifyIpuBand(ipu);
  if (ipu <= 50) {
    return {
      band,
      schoolOutdoorRule: 'Normal outdoor lessons and school sports permitted.',
      kkmMaskGuidance: 'No mask required for air quality reasons.',
      hydrationRule: 'Standard hydration (500 ml per hour outdoors).',
    };
  }
  if (ipu <= 100) {
    return {
      band,
      schoolOutdoorRule: 'Outdoor activities allowed; monitor asthmatic or sensitive students.',
      kkmMaskGuidance: 'Optional surgical/KF94 mask for sensitive individuals.',
      hydrationRule: 'Drink 250 ml water every 40 minutes during outdoor walks.',
    };
  }
  if (ipu <= 200) {
    return {
      band,
      schoolOutdoorRule: 'KPM threshold (>100 IPU): Suspend strenuous outdoor sports and assemblies.',
      kkmMaskGuidance: 'N95 respirator advised for outdoor workers, cyclists, and sensitive groups.',
      hydrationRule: 'Hydrate every 20–30 minutes; avoid direct sun between 12:00 and 15:30.',
    };
  }
  if (ipu <= 300) {
    return {
      band,
      schoolOutdoorRule: 'KPM threshold (>200 IPU): Consider school closure and shift indoor/remote.',
      kkmMaskGuidance: 'N95 respirator mandatory outdoors; remain indoors with air filtration.',
      hydrationRule: 'Frequent hydration and immediate rest in air-conditioned spaces.',
    };
  }
  return {
    band,
    schoolOutdoorRule: 'Hazardous emergency (>300 IPU): Suspend all outdoor operations and classes.',
    kkmMaskGuidance: 'Stay indoors. Seal gaps and run HEPA filtration continuously.',
    hydrationRule: 'Monitor closely for respiratory distress; seek clinic care if breathless.',
  };
}

/**
 * APIMS Client Adapter
 * Uses APIMS_API_URL if configured in env, otherwise falls back deterministically
 * to seeded Malaysian station fixtures.
 */
export async function getApimsIpu(lat: number, lng: number): Promise<APIStationSnapshot> {
  const liveUrl = process.env.APIMS_API_URL;
  if (liveUrl) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(`${liveUrl}?lat=${lat}&lng=${lng}`, { signal: controller.signal });
      clearTimeout(timeout);
      if (res.ok) {
        const data = (await res.json()) as Partial<APIStationSnapshot>;
        if (typeof data.ipu === 'number' && data.name) {
          return {
            id: data.id ?? 'live-apims',
            stationCode: data.stationCode ?? 'LIVE',
            name: data.name,
            district: data.district ?? data.name,
            state: data.state ?? 'Malaysia',
            lat: data.lat ?? lat,
            lng: data.lng ?? lng,
            ipu: data.ipu,
            band: classifyIpuBand(data.ipu),
            pm25: data.pm25 ?? Math.round(data.ipu * 0.36 * 10) / 10,
            tempC: data.tempC ?? 33.5,
            humidityPct: data.humidityPct ?? 68,
            heatIndexC: data.heatIndexC ?? 40.5,
            windKmh: data.windKmh ?? 9.0,
            source: 'live_apims',
            updatedAt: new Date().toISOString(),
          };
        }
      }
    } catch {
      // Graceful fallback to local Malaysian fixture below
    }
  }

  let nearest = SEEDED_STATIONS[0];
  let minDist = Infinity;
  for (const stn of SEEDED_STATIONS) {
    const d = haversineKm(lat, lng, stn.lat, stn.lng);
    if (d < minDist) {
      minDist = d;
      nearest = stn;
    }
  }
  return nearest;
}

/**
 * Weather / Heat-Index Adapter
 * Rothfusz-inspired humid heat index estimate tailored for tropical Malaysian afternoons.
 */
export function estimateHeatIndex(
  lat: number,
  lng: number,
  hourOfDay?: number
): {
  tempC: number;
  humidityPct: number;
  heatIndexC: number;
  heatWarning: string;
  hourEvaluated: number;
} {
  let nearest = SEEDED_STATIONS[0];
  let minDist = Infinity;
  for (const stn of SEEDED_STATIONS) {
    const d = haversineKm(lat, lng, stn.lat, stn.lng);
    if (d < minDist) {
      minDist = d;
      nearest = stn;
    }
  }
  const hr = typeof hourOfDay === 'number' ? hourOfDay : 13;
  // Diurnal curve peaking around 13:30-14:30 in Malaysia
  let tempOffset = 0;
  let humidityOffset = 0;
  if (hr < 9) {
    tempOffset = -4.6;
    humidityOffset = 14;
  } else if (hr < 11) {
    tempOffset = -2.2;
    humidityOffset = 6;
  } else if (hr >= 12 && hr <= 15) {
    tempOffset = 0.4;
    humidityOffset = -1;
  } else if (hr >= 16 && hr <= 18) {
    tempOffset = -1.6;
    humidityOffset = 5;
  } else {
    tempOffset = -3.8;
    humidityOffset = 11;
  }

  const tempC = Math.round((nearest.tempC + tempOffset) * 10) / 10;
  const humidityPct = Math.min(96, Math.max(45, nearest.humidityPct + humidityOffset));
  // Convert to F for Rothfusz regression then back to C
  const T = tempC * 1.8 + 32;
  const R = humidityPct;
  const hiF =
    -42.379 +
    2.04901523 * T +
    10.14333127 * R -
    0.22475541 * T * R -
    0.00683783 * T * T -
    0.05481717 * R * R +
    0.00122874 * T * T * R +
    0.00085282 * T * R * R -
    0.00000199 * T * T * R * R;
  const heatIndexC = Math.round(((hiF - 32) / 1.8) * 10) / 10;

  let heatWarning = 'Nominal tropical comfort — carry water for longer walks.';
  if (heatIndexC >= 43) {
    heatWarning = 'Danger — avoid unshaded asphalt; high risk of heat exhaustion.';
  } else if (heatIndexC >= 40) {
    heatWarning = 'High heat stress — prioritise shaded corridors and regular hydration.';
  } else if (heatIndexC >= 36) {
    heatWarning = 'Caution — moderate thermal discomfort during midday exposure.';
  }

  return { tempC, humidityPct, heatIndexC, heatWarning, hourEvaluated: hr };
}

export function findCoolingSpots(lat: number, lng: number, limit = 3): CoolingSpot[] {
  return SEEDED_COOLING_SPOTS.map((spot) => ({
    ...spot,
    distanceKm: Math.round(haversineKm(lat, lng, spot.lat, spot.lng) * 100) / 100,
  }))
    .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0))
    .slice(0, limit);
}

export function findNearbyReports(
  lat: number,
  lng: number,
  reports: IncidentReport[],
  excludeId?: string,
  radiusKm = 2.0
): Array<{
  id: string;
  title: string;
  category: string;
  status: string;
  distanceKm: number;
  mukimTaman: string;
}> {
  return reports
    .filter((r) => r.id !== excludeId)
    .map((r) => ({
      id: r.id,
      title: r.title,
      category: r.category,
      status: r.status,
      mukimTaman: r.mukimTaman,
      distanceKm: Math.round(haversineKm(lat, lng, r.lat, r.lng) * 100) / 100,
    }))
    .filter((r) => r.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 5);
}
