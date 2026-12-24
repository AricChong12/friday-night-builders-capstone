import type { AgentStatus, HazardCategory, IPUBand, SeverityLevel } from '../types';

export const CATEGORY_LABELS: Record<HazardCategory, string> = {
  haze_open_burning: 'Haze & Open Burning',
  urban_heat_island: 'Urban Heat Island',
  tree_canopy_loss: 'Tree Canopy Loss',
  drainage_flood_risk: 'Drainage & Flood Risk',
};

export const CATEGORY_SHORT: Record<HazardCategory, string> = {
  haze_open_burning: 'Open Burning',
  urban_heat_island: 'Heat Island',
  tree_canopy_loss: 'Canopy Loss',
  drainage_flood_risk: 'Drainage / Flood',
};

export const STATUS_LABELS: Record<AgentStatus, string> = {
  queued: 'Queued',
  triaging: 'Triaging',
  ready_for_review: 'Ready for Review',
  approved: 'Approved',
  needs_revision: 'Needs Revision',
};

export const SEVERITY_LABELS: Record<SeverityLevel, string> = {
  low: 'Low',
  moderate: 'Moderate',
  high: 'High',
  critical: 'Critical',
};

export function ipuTextColor(band: IPUBand): string {
  switch (band) {
    case 'Good':
      return 'text-[#16A34A]';
    case 'Moderate':
      return 'text-[#B45309]';
    case 'Unhealthy':
      return 'text-[#C2410C]';
    case 'Very Unhealthy':
      return 'text-[#B91C1C]';
    case 'Hazardous':
      return 'text-[#7F1D1D]';
  }
}

export function ipuMarkerHex(band: IPUBand): string {
  switch (band) {
    case 'Good':
      return '#16A34A';
    case 'Moderate':
      return '#CA8A04';
    case 'Unhealthy':
      return '#EA580C';
    case 'Very Unhealthy':
      return '#DC2626';
    case 'Hazardous':
      return '#7F1D1D';
  }
}

export function categoryMarkerHex(category: HazardCategory): string {
  switch (category) {
    case 'haze_open_burning':
      return '#C2410C';
    case 'urban_heat_island':
      return '#B45309';
    case 'tree_canopy_loss':
      return '#1B5E42';
    case 'drainage_flood_risk':
      return '#1D4ED8';
  }
}

export function statusTextColor(status: AgentStatus): string {
  switch (status) {
    case 'approved':
      return 'text-[#166534]';
    case 'ready_for_review':
      return 'text-[#1B5E42]';
    case 'needs_revision':
      return 'text-[#B45309]';
    case 'triaging':
      return 'text-[#1D4ED8]';
    default:
      return 'text-[#4A5A52]';
  }
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-MY', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export const DEMO_PHOTO_PRESETS = [
  {
    id: 'photo-burning',
    label: 'Open burning smoke',
    url: '/src/assets/images/incident_open_burning_1798111696406.jpg',
    district: 'Nilai',
    mukimTaman: 'Taman Semarak, Nilai',
    state: 'Negeri Sembilan',
    lat: 2.8199,
    lng: 101.8075,
    sampleText:
      'Asap tebal sejak pagi dekat simpang Taman Semarak, ada orang bakar semak tepi kebun. Pedih mata bila lalu naik motor.',
  },
  {
    id: 'photo-heat',
    label: 'Unshaded bus stop',
    url: '/src/assets/images/incident_heat_bus_stop_1798111697823.jpg',
    district: 'Petaling Jaya',
    mukimTaman: 'Seksyen 2, Petaling Jaya',
    state: 'Selangor',
    lat: 3.0954,
    lng: 101.6478,
    sampleText:
      'Bus stop depan shophouse Jalan Templer sangat panas lepas pukul 12, zero shade and bench burning hot while waiting for RapidKL.',
  },
  {
    id: 'photo-trees',
    label: 'Felled rain trees',
    url: '/src/assets/images/incident_felled_trees_1798111698698.jpg',
    district: 'Petaling Jaya',
    mukimTaman: 'Seksyen 14, Petaling Jaya',
    state: 'Selangor',
    lat: 3.1128,
    lng: 101.6371,
    sampleText:
      'Pokok teduhan besar kena tebang pagi tadi tanpa notis Majlis. Laluan pejalan kaki penuh dahan dan makin terik.',
  },
  {
    id: 'photo-drain',
    label: 'Blocked monsoon drain',
    url: '/src/assets/images/incident_blocked_drain_1798111698584.jpg',
    district: 'Cheras',
    mukimTaman: 'Taman Connaught, Cheras',
    state: 'Kuala Lumpur',
    lat: 3.0815,
    lng: 101.7371,
    sampleText:
      'Longkang monsun tersumbat teruk dengan sampah dan daun kelapa sawit, air bertakung dah tiga hari. Risau banjir kilat petang ni.',
  },
];
