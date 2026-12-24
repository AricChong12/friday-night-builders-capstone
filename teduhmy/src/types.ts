export type HazardCategory =
  | 'haze_open_burning'
  | 'urban_heat_island'
  | 'tree_canopy_loss'
  | 'drainage_flood_risk';

export type AgentStatus =
  | 'queued'
  | 'triaging'
  | 'ready_for_review'
  | 'approved'
  | 'needs_revision';

export type SeverityLevel = 'low' | 'moderate' | 'high' | 'critical';

export type IPUBand = 'Good' | 'Moderate' | 'Unhealthy' | 'Very Unhealthy' | 'Hazardous';

export interface APIStationSnapshot {
  id: string;
  stationCode: string;
  name: string;
  district: string;
  state: string;
  lat: number;
  lng: number;
  ipu: number;
  band: IPUBand;
  pm25: number;
  tempC: number;
  humidityPct: number;
  heatIndexC: number;
  windKmh: number;
  source: 'fixture' | 'live_apims';
  updatedAt: string;
}

export interface CoolingSpot {
  id: string;
  name: string;
  spotType: 'park' | 'lrt_ktm' | 'library' | 'mall' | 'shaded_corridor';
  district: string;
  state: string;
  lat: number;
  lng: number;
  shadeRating: string;
  operatingHours: string;
  notes: string;
  distanceKm?: number;
}

export interface AgentStepLog {
  id: string;
  stepOrder: number;
  stepName: string;
  agentRole: 'intake_triage' | 'environmental_context' | 'action_routing' | 'guardrail_verify';
  status: 'completed' | 'warning' | 'failed';
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  toolResult?: Record<string, unknown>;
  reasoningSummary: string;
  confidence?: number;
  latencyMs: number;
  createdAt: string;
}

export interface AgentRun {
  id: string;
  reportId: string;
  modelName: string;
  status: 'completed' | 'failed';
  overallConfidence: number;
  guardrailPassed: boolean;
  guardrailFlags: string[];
  piiRedacted: boolean;
  durationMs: number;
  startedAt: string;
  completedAt: string;
  steps: AgentStepLog[];
}

export interface EnvironmentalContext {
  stationCode: string;
  stationName: string;
  ipu: number;
  ipuBand: IPUBand;
  pm25: number;
  tempC: number;
  humidityPct: number;
  heatIndexC: number;
  heatWarning: string;
  nearbyCoolingSpots: CoolingSpot[];
  nearbyReportIds: string[];
  dataSource: 'fixture' | 'live_apims';
}

export interface EscalationDraft {
  referenceCode: string;
  primaryAgency: string;
  secondaryAgencies: string[];
  escalationChannel: string;
  subjectBm: string;
  subjectEn: string;
  summaryBm: string;
  summaryEn: string;
  requestedActionBm: string;
  requestedActionEn: string;
  microIntervention: string;
  healthAdvisory: string;
  priorityTier: string;
}

export interface IncidentReport {
  id: string;
  title: string;
  description: string;
  languageDetected: string;
  category: HazardCategory;
  severity: SeverityLevel;
  status: AgentStatus;
  district: string;
  mukimTaman: string;
  state: string;
  lat: number;
  lng: number;
  imageUrl?: string;
  reporterLabel: string;
  duplicateOfId?: string | null;
  duplicateClusterIds: string[];
  confidence: number;
  createdAt: string;
  updatedAt: string;
  environmentalContext?: EnvironmentalContext;
  draft?: EscalationDraft;
  latestRun?: AgentRun;
  reviewerNotes?: string;
  approvedAt?: string;
}

export interface CommuteRouteOption {
  id: string;
  label: string;
  distanceKm: number;
  estimatedMinutes: number;
  shadeCoveragePct: number;
  exposedAsphaltPct: number;
  passingSpots: string[];
  summary: string;
}

export interface CommuteCorridorPreset {
  id: string;
  district: string;
  origin: string;
  destination: string;
  lat: number;
  lng: number;
  routes: [CommuteRouteOption, CommuteRouteOption];
}

export interface CommuteComparisonResult {
  corridorLabel: string;
  district: string;
  stationName: string;
  ipu: number;
  ipuBand: IPUBand;
  schoolOutdoorRule: string;
  kkmMaskGuidance: string;
  hydrationRule: string;
  timeSlotA: string;
  timeSlotB: string;
  estimatedHeatIndexA: number;
  estimatedHeatIndexB: number;
  recommendedRouteId: string;
  recommendedTimeSlot: string;
  agentReasoning: string;
  shadedStops: CoolingSpot[];
  routeBreakdown: Array<{
    routeId: string;
    label: string;
    distanceKm: number;
    estimatedMinutes: number;
    shadeCoveragePct: number;
    heatExposureNote: string;
    verdict: string;
  }>;
  modelName: string;
  toolTrace: Array<{
    toolName: string;
    args: Record<string, unknown>;
    summary: string;
  }>;
}

export interface PresetPin {
  id: string;
  label: string;
  district: string;
  mukimTaman: string;
  state: string;
  lat: number;
  lng: number;
}
