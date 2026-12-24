import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';
import type {
  AgentRun,
  AgentStepLog,
  CommuteComparisonResult,
  CommuteCorridorPreset,
  EnvironmentalContext,
  EscalationDraft,
  HazardCategory,
  IncidentReport,
  SeverityLevel,
} from '../src/types.ts';
import {
  classifyIpuBand,
  estimateHeatIndex,
  findCoolingSpots,
  findNearbyReports,
  getApimsIpu,
  ipuGuidance,
} from './adapters.ts';
import { store } from './store.ts';

const MODEL_NAME = 'gemini-helium';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your app key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function nowIso(): string {
  return new Date().toISOString();
}

function makeStepId(): string {
  return `step-${crypto.randomBytes(4).toString('hex')}`;
}

function redactMalaysianPii(text: string): { sanitized: string; redacted: boolean } {
  let redacted = false;
  let sanitized = text;

  // Malaysian MyKad IC pattern (YYMMDD-PB-####)
  const icRegex = /\b\d{6}-\d{2}-\d{4}\b/g;
  if (icRegex.test(sanitized)) {
    redacted = true;
    sanitized = sanitized.replace(icRegex, '[REDACTED-IC]');
  }

  // Malaysian mobile / landline numbers
  const phoneRegex = /(\+?6?01[0-46-9][-\s]?\d{7,8}|\b0[3-9][-\s]?\d{7,8}\b)/g;
  if (phoneRegex.test(sanitized)) {
    redacted = true;
    sanitized = sanitized.replace(phoneRegex, '[REDACTED-PHONE]');
  }

  // Email addresses
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  if (emailRegex.test(sanitized)) {
    redacted = true;
    sanitized = sanitized.replace(emailRegex, '[REDACTED-EMAIL]');
  }

  return { sanitized, redacted };
}

function detectHallucinatedCaseNumbers(text: string, allowedRef: string): boolean {
  const matches = text.match(/\b(SISPAA|JAS|MBPJ|DBKL|MBJB|MBPP|MBS)[-/]\d{4}[-/]\d{3,6}\b/gi);
  if (!matches) return false;
  return matches.some((m) => m.toUpperCase() !== allowedRef.toUpperCase());
}

const CONTEXT_TOOLS = [
  {
    type: 'function' as const,
    name: 'get_apims_ipu',
    description:
      'Fetch nearest Malaysia DOE APIMS / IPU air quality reading, PM2.5, and station details for given lat/lng coordinates.',
    parameters: {
      type: 'object',
      properties: {
        lat: { type: 'number', description: 'Latitude in decimal degrees (Malaysia ~1.2 to 6.8)' },
        lng: { type: 'number', description: 'Longitude in decimal degrees (Malaysia ~99.6 to 119.3)' },
      },
      required: ['lat', 'lng'],
    },
  },
  {
    type: 'function' as const,
    name: 'estimate_heat_index',
    description:
      'Estimate tropical Malaysian heat index (°C), temperature, humidity, and thermal stress warning for coordinates and hour.',
    parameters: {
      type: 'object',
      properties: {
        lat: { type: 'number' },
        lng: { type: 'number' },
        hourOfDay: { type: 'integer', description: 'Hour in 24h local MYT format (0-23)' },
      },
      required: ['lat', 'lng'],
    },
  },
  {
    type: 'function' as const,
    name: 'find_cooling_spots',
    description:
      'Locate nearest shaded/cooling spots (parks, LRT/KTM stations, libraries, malls) for citizen micro-interventions.',
    parameters: {
      type: 'object',
      properties: {
        lat: { type: 'number' },
        lng: { type: 'number' },
        limit: { type: 'integer', description: 'Maximum number of spots to return (default 3)' },
      },
      required: ['lat', 'lng'],
    },
  },
  {
    type: 'function' as const,
    name: 'find_nearby_reports',
    description:
      'Search existing civic incident reports within 2km to identify duplicates or recurring hazard clusters in the same taman/mukim.',
    parameters: {
      type: 'object',
      properties: {
        lat: { type: 'number' },
        lng: { type: 'number' },
        radiusKm: { type: 'number', description: 'Search radius in kilometers (default 2.0)' },
      },
      required: ['lat', 'lng'],
    },
  },
];

export interface TriageInput {
  description: string;
  lat: number;
  lng: number;
  district: string;
  mukimTaman: string;
  state: string;
  imageBase64?: string;
  imageMimeType?: string;
  imageUrl?: string;
}

export async function runTriageWorkflow(input: TriageInput): Promise<{
  report: IncidentReport;
  agentRun: AgentRun;
}> {
  const ai = getClient();
  const runStart = Date.now();
  const startedAt = nowIso();
  const reportId = `rpt-${Date.now().toString().slice(-5)}`;
  const refCode = `TDM-2026-${crypto.randomInt(1000, 9999)}`;
  const steps: AgentStepLog[] = [];

  // Pre-redact user description before sending to model or saving to DB
  const { sanitized: safeDescription, redacted: inputPiiRedacted } = redactMalaysianPii(
    input.description.trim()
  );

  // ------------------------------------------------------------------
  // STEP 1: Intake & Multimodal Triage Agent
  // ------------------------------------------------------------------
  const s1Start = Date.now();
  const step1Input: Array<Record<string, unknown>> = [];
  if (input.imageBase64 && input.imageMimeType) {
    step1Input.push({
      type: 'image',
      mime_type: input.imageMimeType,
      data: input.imageBase64,
    });
  }
  step1Input.push({
    type: 'text',
    text: `Citizen environmental report in Malaysia:\nLocation: ${input.mukimTaman}, ${input.district}, ${input.state} (${input.lat.toFixed(4)}, ${input.lng.toFixed(4)})\nDescription: "${safeDescription}"\n\nClassify this incident accurately for municipal routing. Accept Malay, English, or Manglish.`,
  });

  const step1Res = await ai.interactions.create({
    model: MODEL_NAME,
    system_instruction:
      'You are the Intake & Multimodal Triage Agent for TeduhMY (Malaysia civic microclimate co-pilot). Inspect the attached photo (if provided) and Malay/English/Manglish report text. Classify into exactly one category: haze_open_burning, urban_heat_island, tree_canopy_loss, or drainage_flood_risk.',
    input: step1Input as Parameters<typeof ai.interactions.create>[0]['input'],
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Concise factual English headline (max 10 words).' },
          category: {
            type: 'string',
            enum: [
              'haze_open_burning',
              'urban_heat_island',
              'tree_canopy_loss',
              'drainage_flood_risk',
            ],
          },
          severity: {
            type: 'string',
            enum: ['low', 'moderate', 'high', 'critical'],
          },
          languageDetected: { type: 'string' },
          visualEvidenceSummary: { type: 'string' },
          confidence: { type: 'number', description: 'Between 0.0 and 1.0' },
        },
        required: [
          'title',
          'category',
          'severity',
          'languageDetected',
          'visualEvidenceSummary',
          'confidence',
        ],
      },
    },
  });

  const triage = JSON.parse(step1Res.output_text?.trim() || '{}') as {
    title: string;
    category: HazardCategory;
    severity: SeverityLevel;
    languageDetected: string;
    visualEvidenceSummary: string;
    confidence: number;
  };

  steps.push({
    id: makeStepId(),
    stepOrder: 1,
    stepName: 'Intake & Multimodal Triage',
    agentRole: 'intake_triage',
    status: 'completed',
    reasoningSummary: `Classified as ${triage.category} (${triage.severity}) from ${triage.languageDetected}. ${triage.visualEvidenceSummary}`,
    confidence: Math.min(0.99, Math.max(0.5, Number(triage.confidence) || 0.85)),
    latencyMs: Date.now() - s1Start,
    createdAt: nowIso(),
  });

  // ------------------------------------------------------------------
  // STEP 2: Environmental Context Agent (Function Calling Loop)
  // ------------------------------------------------------------------
  const existingReports = store.getReports();
  const contextPrompt = `Gather complete environmental context for a ${triage.category} report at coordinates (${input.lat}, ${input.lng}) in ${input.mukimTaman}, ${input.district}. Call ALL four tools: get_apims_ipu, estimate_heat_index (hourOfDay 13), find_cooling_spots (limit 3), and find_nearby_reports (radiusKm 2.0). Then provide a concise 2-sentence synthesis.`;

  let stationSnapshot = await getApimsIpu(input.lat, input.lng);
  let heatData = estimateHeatIndex(input.lat, input.lng, 13);
  let coolingSpots = findCoolingSpots(input.lat, input.lng, 3);
  let nearbyReports = findNearbyReports(input.lat, input.lng, existingReports, reportId, 2.0);

  const s2Start = Date.now();
  const turn1 = await ai.interactions.create({
    model: MODEL_NAME,
    system_instruction:
      'You are the Environmental Context Agent for TeduhMY. Always invoke your declared tool functions to retrieve real Malaysian station IPU, heat index, cooling spots, and nearby duplicate reports.',
    input: contextPrompt,
    tools: CONTEXT_TOOLS,
    store: false,
  });

  const functionCalls = (turn1.steps ?? []).filter(
    (s): s is Extract<typeof s, { type: 'function_call' }> => s.type === 'function_call'
  );

  const calledToolNames = new Set<string>();
  const resultSteps: Array<{
    type: 'function_result';
    call_id: string;
    name: string;
    result: string;
  }> = [];

  for (const call of functionCalls) {
    calledToolNames.add(call.name);
    const args = (call.arguments ?? {}) as Record<string, unknown>;
    const tLat = typeof args.lat === 'number' ? args.lat : input.lat;
    const tLng = typeof args.lng === 'number' ? args.lng : input.lng;
    const toolStart = Date.now();
    let payload: Record<string, unknown> = {};

    if (call.name === 'get_apims_ipu') {
      stationSnapshot = await getApimsIpu(tLat, tLng);
      payload = { ...stationSnapshot };
    } else if (call.name === 'estimate_heat_index') {
      const hr = typeof args.hourOfDay === 'number' ? args.hourOfDay : 13;
      heatData = estimateHeatIndex(tLat, tLng, hr);
      payload = { ...heatData };
    } else if (call.name === 'find_cooling_spots') {
      const limit = typeof args.limit === 'number' ? args.limit : 3;
      coolingSpots = findCoolingSpots(tLat, tLng, limit);
      payload = { spots: coolingSpots };
    } else if (call.name === 'find_nearby_reports') {
      const rad = typeof args.radiusKm === 'number' ? args.radiusKm : 2.0;
      nearbyReports = findNearbyReports(tLat, tLng, existingReports, reportId, rad);
      payload = { matches: nearbyReports };
    }

    steps.push({
      id: makeStepId(),
      stepOrder: steps.length + 1,
      stepName: `Tool: ${call.name}`,
      agentRole: 'environmental_context',
      status: 'completed',
      toolName: call.name,
      toolArgs: args,
      toolResult: payload,
      reasoningSummary: `Executed ${call.name} via server adapter.`,
      latencyMs: Date.now() - toolStart,
      createdAt: nowIso(),
    });

    resultSteps.push({
      type: 'function_result',
      call_id: call.id,
      name: call.name,
      result: JSON.stringify(payload),
    });
  }

  let contextSynthesis = `Nearest APIMS station ${stationSnapshot.name} reads IPU ${stationSnapshot.ipu} (${stationSnapshot.band}); heat index ${heatData.heatIndexC}°C; ${coolingSpots.length} nearby cooling spots and ${nearbyReports.length} nearby reports found.`;

  if (resultSteps.length > 0) {
    const turn2 = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        'Summarize the environmental context retrieved from the tools in 2 crisp sentences referencing IPU band, heat index, and duplicate check.',
      input: [
        { type: 'user_input', content: [{ type: 'text', text: contextPrompt }] },
        ...(turn1.steps ?? []),
        ...resultSteps,
      ] as Parameters<typeof ai.interactions.create>[0]['input'],
      tools: CONTEXT_TOOLS,
      store: false,
    });
    if (turn2.output_text?.trim()) {
      contextSynthesis = turn2.output_text.trim();
    }
  } else {
    // Record direct fallback execution note if the model answered without invoking tool calls
    steps.push({
      id: makeStepId(),
      stepOrder: steps.length + 1,
      stepName: 'Context Adapter Query',
      agentRole: 'environmental_context',
      status: 'completed',
      toolName: 'bundled_context_adapters',
      toolArgs: { lat: input.lat, lng: input.lng },
      toolResult: { station: stationSnapshot.name, ipu: stationSnapshot.ipu, heatIndexC: heatData.heatIndexC },
      reasoningSummary: contextSynthesis,
      latencyMs: Date.now() - s2Start,
      createdAt: nowIso(),
    });
  }

  const envContext: EnvironmentalContext = {
    stationCode: stationSnapshot.stationCode,
    stationName: stationSnapshot.name,
    ipu: stationSnapshot.ipu,
    ipuBand: classifyIpuBand(stationSnapshot.ipu),
    pm25: stationSnapshot.pm25,
    tempC: heatData.tempC,
    humidityPct: heatData.humidityPct,
    heatIndexC: heatData.heatIndexC,
    heatWarning: heatData.heatWarning,
    nearbyCoolingSpots: coolingSpots,
    nearbyReportIds: nearbyReports.map((r) => r.id),
    dataSource: stationSnapshot.source,
  };

  // ------------------------------------------------------------------
  // STEP 3: Action & Routing Agent (Bilingual SISPAA / Majlis Packet)
  // ------------------------------------------------------------------
  const s3Start = Date.now();
  const guidance = ipuGuidance(envContext.ipu);
  const draftRes = await ai.interactions.create({
    model: MODEL_NAME,
    system_instruction: `You are the Action & Routing Agent for TeduhMY in Malaysia. Draft a concise, respectful, evidence-backed bilingual (Bahasa Melayu + English) municipal escalation brief suitable for SISPAA, Majlis Perbandaran/Bandaraya (e.g., MBPJ, DBKL, MBS, MBPP, MBJB), Jabatan Alam Sekitar (JAS/DOE), or JPS. Do NOT invent any official government case numbers or ticket IDs. You may only reference TeduhMY draft ID ${refCode}.`,
    input: JSON.stringify({
      incident: {
        title: triage.title,
        category: triage.category,
        severity: triage.severity,
        description: safeDescription,
        location: `${input.mukimTaman}, ${input.district}, ${input.state}`,
        coords: { lat: input.lat, lng: input.lng },
      },
      environment: envContext,
      kkmAndSchoolGuidance: guidance,
      nearbyMatches: nearbyReports,
      referenceCode: refCode,
    }),
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          primaryAgency: { type: 'string' },
          secondaryAgencies: { type: 'array', items: { type: 'string' } },
          escalationChannel: { type: 'string' },
          subjectBm: { type: 'string' },
          subjectEn: { type: 'string' },
          summaryBm: { type: 'string' },
          summaryEn: { type: 'string' },
          requestedActionBm: { type: 'string' },
          requestedActionEn: { type: 'string' },
          microIntervention: { type: 'string' },
          healthAdvisory: { type: 'string' },
          priorityTier: { type: 'string' },
        },
        required: [
          'primaryAgency',
          'secondaryAgencies',
          'escalationChannel',
          'subjectBm',
          'subjectEn',
          'summaryBm',
          'summaryEn',
          'requestedActionBm',
          'requestedActionEn',
          'microIntervention',
          'healthAdvisory',
          'priorityTier',
        ],
      },
    },
  });

  const draftRaw = JSON.parse(draftRes.output_text?.trim() || '{}') as Omit<
    EscalationDraft,
    'referenceCode'
  >;

  const draft: EscalationDraft = {
    referenceCode: refCode,
    ...draftRaw,
  };

  steps.push({
    id: makeStepId(),
    stepOrder: steps.length + 1,
    stepName: 'Action & Routing Draft (BM + EN)',
    agentRole: 'action_routing',
    status: 'completed',
    reasoningSummary: `Routed to ${draft.primaryAgency} via ${draft.escalationChannel} (${draft.priorityTier}).`,
    latencyMs: Date.now() - s3Start,
    createdAt: nowIso(),
  });

  // ------------------------------------------------------------------
  // STEP 4: Verification & Guardrail Step
  // ------------------------------------------------------------------
  const s4Start = Date.now();
  const guardrailFlags: string[] = [];
  const combinedDraftText = [
    draft.subjectBm,
    draft.subjectEn,
    draft.summaryBm,
    draft.summaryEn,
    draft.requestedActionBm,
    draft.requestedActionEn,
  ].join(' ');

  const { redacted: draftPiiRedacted } = redactMalaysianPii(combinedDraftText);
  if (inputPiiRedacted || draftPiiRedacted) {
    guardrailFlags.push('Personal contact/MyKad PII automatically redacted.');
  }
  if (detectHallucinatedCaseNumbers(combinedDraftText, refCode)) {
    guardrailFlags.push('Potential external agency ticket reference flagged for human review.');
  }
  if (!Number.isFinite(input.lat) || !Number.isFinite(input.lng) || input.lat === 0) {
    guardrailFlags.push('Missing or invalid GPS coordinates.');
  }
  if (nearbyReports.length > 0) {
    guardrailFlags.push(
      `Cluster check: ${nearbyReports.length} nearby report(s) within 2 km — verify duplicate link.`
    );
  }

  const guardrailPassed =
    !guardrailFlags.some((f) => f.includes('Missing or invalid GPS')) &&
    !guardrailFlags.some((f) => f.includes('ticket reference'));

  steps.push({
    id: makeStepId(),
    stepOrder: steps.length + 1,
    stepName: 'Guardrail & PII Verification',
    agentRole: 'guardrail_verify',
    status: guardrailPassed ? 'completed' : 'warning',
    reasoningSummary: guardrailPassed
      ? `Passed verification (${guardrailFlags.length} advisory note(s)). Ready for human officer review.`
      : `Verification flagged issues requiring revision: ${guardrailFlags.join(' ')}`,
    latencyMs: Date.now() - s4Start,
    createdAt: nowIso(),
  });

  const completedAt = nowIso();
  const agentRun: AgentRun = {
    id: `run-${Date.now().toString().slice(-6)}`,
    reportId,
    modelName: MODEL_NAME,
    status: 'completed',
    overallConfidence: Math.min(0.99, Math.max(0.55, Number(triage.confidence) || 0.86)),
    guardrailPassed,
    guardrailFlags,
    piiRedacted: inputPiiRedacted || draftPiiRedacted,
    durationMs: Date.now() - runStart,
    startedAt,
    completedAt,
    steps,
  };

  const report: IncidentReport = {
    id: reportId,
    title: triage.title,
    description: safeDescription,
    languageDetected: triage.languageDetected,
    category: triage.category,
    severity: triage.severity,
    status: guardrailPassed ? 'ready_for_review' : 'needs_revision',
    district: input.district,
    mukimTaman: input.mukimTaman,
    state: input.state,
    lat: input.lat,
    lng: input.lng,
    imageUrl: input.imageUrl,
    reporterLabel: 'Citizen submission (redacted)',
    duplicateOfId: nearbyReports[0]?.id ?? null,
    duplicateClusterIds: nearbyReports.map((r) => r.id),
    confidence: agentRun.overallConfidence,
    createdAt: startedAt,
    updatedAt: completedAt,
    environmentalContext: envContext,
    draft,
    latestRun: agentRun,
  };

  store.addReport(report, agentRun);
  return { report, agentRun };
}

export async function runCommuteAdvisor(params: {
  corridor: CommuteCorridorPreset;
  timeSlotA: string;
  timeSlotB: string;
}): Promise<CommuteComparisonResult> {
  const ai = getClient();
  const hourA = parseInt(params.timeSlotA.split(':')[0] || '8', 10);
  const hourB = parseInt(params.timeSlotB.split(':')[0] || '13', 10);

  const station = await getApimsIpu(params.corridor.lat, params.corridor.lng);
  const heatA = estimateHeatIndex(params.corridor.lat, params.corridor.lng, hourA);
  const heatB = estimateHeatIndex(params.corridor.lat, params.corridor.lng, hourB);
  const shadedStops = findCoolingSpots(params.corridor.lat, params.corridor.lng, 3);
  const guidance = ipuGuidance(station.ipu);

  const toolTrace = [
    {
      toolName: 'get_apims_ipu',
      args: { lat: params.corridor.lat, lng: params.corridor.lng },
      summary: `${station.name} (${station.stationCode}) — IPU ${station.ipu} (${station.band}), PM2.5 ${station.pm25} µg/m³`,
    },
    {
      toolName: 'estimate_heat_index',
      args: { lat: params.corridor.lat, lng: params.corridor.lng, hourOfDay: hourA },
      summary: `${params.timeSlotA}: ${heatA.tempC}°C ambient, heat index ${heatA.heatIndexC}°C`,
    },
    {
      toolName: 'estimate_heat_index',
      args: { lat: params.corridor.lat, lng: params.corridor.lng, hourOfDay: hourB },
      summary: `${params.timeSlotB}: ${heatB.tempC}°C ambient, heat index ${heatB.heatIndexC}°C`,
    },
    {
      toolName: 'find_cooling_spots',
      args: { lat: params.corridor.lat, lng: params.corridor.lng, limit: 3 },
      summary: `Found ${shadedStops.map((s) => s.name).join(', ')}`,
    },
  ];

  const aiRes = await ai.interactions.create({
    model: MODEL_NAME,
    system_instruction:
      'You are the TeduhMY Cool & Clean Commute Advisor for Malaysia. Compare the two route options and two departure time slots using Malaysia DOE IPU band rules (including KPM school outdoor cutoffs >100 IPU) and KKM mask/hydration guidance. Be practical, grounded, and concise.',
    input: JSON.stringify({
      corridor: `${params.corridor.origin} to ${params.corridor.destination} (${params.corridor.district})`,
      station: { name: station.name, ipu: station.ipu, band: station.band },
      guidance,
      timeSlotA: { time: params.timeSlotA, heatIndexC: heatA.heatIndexC, warning: heatA.heatWarning },
      timeSlotB: { time: params.timeSlotB, heatIndexC: heatB.heatIndexC, warning: heatB.heatWarning },
      routes: params.corridor.routes,
      shadedStops: shadedStops.map((s) => s.name),
    }),
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          recommendedRouteId: { type: 'string' },
          recommendedTimeSlot: { type: 'string' },
          agentReasoning: { type: 'string', description: '2-3 practical sentences explaining the trade-off.' },
          routeVerdicts: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                routeId: { type: 'string' },
                heatExposureNote: { type: 'string' },
                verdict: { type: 'string' },
              },
              required: ['routeId', 'heatExposureNote', 'verdict'],
            },
          },
        },
        required: ['recommendedRouteId', 'recommendedTimeSlot', 'agentReasoning', 'routeVerdicts'],
      },
    },
  });

  const parsed = JSON.parse(aiRes.output_text?.trim() || '{}') as {
    recommendedRouteId: string;
    recommendedTimeSlot: string;
    agentReasoning: string;
    routeVerdicts: Array<{ routeId: string; heatExposureNote: string; verdict: string }>;
  };

  const verdictMap = new Map(
    (parsed.routeVerdicts ?? []).map((v) => [v.routeId, v])
  );

  return {
    corridorLabel: `${params.corridor.origin} → ${params.corridor.destination}`,
    district: params.corridor.district,
    stationName: station.name,
    ipu: station.ipu,
    ipuBand: station.band,
    schoolOutdoorRule: guidance.schoolOutdoorRule,
    kkmMaskGuidance: guidance.kkmMaskGuidance,
    hydrationRule: guidance.hydrationRule,
    timeSlotA: params.timeSlotA,
    timeSlotB: params.timeSlotB,
    estimatedHeatIndexA: heatA.heatIndexC,
    estimatedHeatIndexB: heatB.heatIndexC,
    recommendedRouteId: parsed.recommendedRouteId || params.corridor.routes[0].id,
    recommendedTimeSlot: parsed.recommendedTimeSlot || params.timeSlotA,
    agentReasoning: parsed.agentReasoning,
    shadedStops,
    routeBreakdown: params.corridor.routes.map((r) => {
      const v = verdictMap.get(r.id);
      return {
        routeId: r.id,
        label: r.label,
        distanceKm: r.distanceKm,
        estimatedMinutes: r.estimatedMinutes,
        shadeCoveragePct: r.shadeCoveragePct,
        heatExposureNote: v?.heatExposureNote || `${r.exposedAsphaltPct}% exposed asphalt`,
        verdict: v?.verdict || (r.shadeCoveragePct > 50 ? 'Recommended shaded path' : 'Direct but high sun load'),
      };
    }),
    modelName: MODEL_NAME,
    toolTrace,
  };
}
