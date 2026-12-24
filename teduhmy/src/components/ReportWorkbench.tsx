import { AlertCircle, ArrowRight, CheckCircle2, Loader2, MapPin, Upload } from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CATEGORY_LABELS,
  DEMO_PHOTO_PRESETS,
  ipuTextColor,
  SEVERITY_LABELS,
} from '../lib/labels';
import type {
  AgentRun,
  APIStationSnapshot,
  CoolingSpot,
  IncidentReport,
  PresetPin,
} from '../types';
import { MalaysiaMap } from './MalaysiaMap';

interface ReportWorkbenchProps {
  stations: APIStationSnapshot[];
  coolingSpots: CoolingSpot[];
  reports: IncidentReport[];
  presetPins: PresetPin[];
  onReportCreated: (report: IncidentReport, run: AgentRun) => void;
  onOpenReport: (reportId: string) => void;
}

export function ReportWorkbench({
  stations,
  coolingSpots,
  reports,
  presetPins,
  onReportCreated,
  onOpenReport,
}: ReportWorkbenchProps) {
  const [selectedPresetId, setSelectedPresetId] = useState<string>(presetPins[0]?.id ?? '');
  const [lat, setLat] = useState<number>(presetPins[0]?.lat ?? 2.8199);
  const [lng, setLng] = useState<number>(presetPins[0]?.lng ?? 101.8075);
  const [district, setDistrict] = useState<string>(presetPins[0]?.district ?? 'Nilai');
  const [mukimTaman, setMukimTaman] = useState<string>(
    presetPins[0]?.mukimTaman ?? 'Taman Semarak, Nilai'
  );
  const [stateName, setStateName] = useState<string>(presetPins[0]?.state ?? 'Negeri Sembilan');
  const [description, setDescription] = useState<string>(DEMO_PHOTO_PRESETS[0].sampleText);

  const [imageUrl, setImageUrl] = useState<string>(DEMO_PHOTO_PRESETS[0].url);
  const [imageBase64, setImageBase64] = useState<string | undefined>(undefined);
  const [imageMimeType, setImageMimeType] = useState<string | undefined>(undefined);
  const [imageFailed, setImageFailed] = useState<boolean>(false);

  const [isRunning, setIsRunning] = useState(false);
  const [activePhase, setActivePhase] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resultReport, setResultReport] = useState<IncidentReport | null>(null);
  const [resultRun, setResultRun] = useState<AgentRun | null>(null);

  const applyPresetPin = (pin: PresetPin) => {
    setSelectedPresetId(pin.id);
    setLat(pin.lat);
    setLng(pin.lng);
    setDistrict(pin.district);
    setMukimTaman(pin.mukimTaman);
    setStateName(pin.state);
  };

  const applyDemoPhoto = (preset: (typeof DEMO_PHOTO_PRESETS)[number]) => {
    setImageUrl(preset.url);
    setImageBase64(undefined);
    setImageMimeType(undefined);
    setImageFailed(false);
    setDescription(preset.sampleText);
    setLat(preset.lat);
    setLng(preset.lng);
    setDistrict(preset.district);
    setMukimTaman(preset.mukimTaman);
    setStateName(preset.state);
    const matchingPin = presetPins.find((p) => p.district === preset.district);
    if (matchingPin) setSelectedPresetId(matchingPin.id);
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      setErrorMsg('Please select an image smaller than 6 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const [meta, b64] = dataUrl.split(',');
      const mimeMatch = meta.match(/data:(.*?);base64/);
      setImageUrl(dataUrl);
      setImageBase64(b64);
      setImageMimeType(mimeMatch?.[1] || file.type || 'image/jpeg');
      setImageFailed(false);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setResultReport(null);
    setResultRun(null);
    setIsRunning(true);
    setActivePhase(1);

    const timer2 = setTimeout(() => setActivePhase(2), 1800);
    const timer3 = setTimeout(() => setActivePhase(3), 4200);
    const timer4 = setTimeout(() => setActivePhase(4), 6500);

    try {
      const res = await fetch('/api/triage/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description,
          lat,
          lng,
          district,
          mukimTaman,
          state: stateName,
          imageBase64,
          imageMimeType,
          imageUrl: imageUrl.startsWith('/src/assets/') ? imageUrl : undefined,
        }),
      });
      const data = (await res.json()) as {
        report?: IncidentReport;
        agentRun?: AgentRun;
        error?: string;
      };
      if (!res.ok || !data.report || !data.agentRun) {
        throw new Error(data.error || 'Triage agent run failed. Please try again.');
      }
      setResultReport(data.report);
      setResultRun(data.agentRun);
      setActivePhase(5);
      onReportCreated(data.report, data.agentRun);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to complete triage run.');
      setActivePhase(0);
    } finally {
      clearTimeout(timer2);
      clearTimeout(timer3);
      clearTimeout(timer4);
      setIsRunning(false);
    }
  };

  const phases = [
    { num: 1, title: 'Intake & Multimodal Triage', detail: 'Classify photo & BM/EN/Manglish text' },
    {
      num: 2,
      title: 'Environmental Context Tools',
      detail: 'Query APIMS IPU, heat index, shelters & duplicates',
    },
    {
      num: 3,
      title: 'Action & Routing Draft',
      detail: 'Draft bilingual SISPAA / Majlis packet & advisory',
    },
    {
      num: 4,
      title: 'Guardrail & PII Verification',
      detail: 'Check MyKad/phone redaction, GPS & ticket IDs',
    },
  ];

  return (
    <div className="space-y-8">
      <section className="border-b border-[#E2E6E2] pb-6">
        <p className="text-xs font-medium text-[#1B5E42] mb-2">Report &amp; Triage Workbench</p>
        <h1 className="text-3xl font-bold tracking-tight text-[#111C17]">
          Turn a raw field report into a verified escalation packet.
        </h1>
        <p className="mt-2 text-sm text-[#4A5A52] max-w-2xl leading-relaxed">
          Upload an incident photo or pick a sample Malaysian scenario, pin coordinates on the map, and describe the issue in Malay, English, or Manglish. The 4-step workflow logs every tool call and guardrail check for human review.
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Intake Form */}
        <form onSubmit={handleSubmit} className="lg:col-span-6 bg-white border border-[#E2E6E2] rounded-lg p-6 space-y-6">
          <div>
            <div className="flex items-baseline justify-between mb-2">
              <label className="text-sm font-semibold text-[#111C17]">1. Evidence Photo</label>
              <span className="text-xs text-[#6B7A72]">Pick sample or upload JPG/PNG</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
              {DEMO_PHOTO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyDemoPhoto(preset)}
                  className={`text-left px-2.5 py-2 text-xs rounded-md border transition-colors cursor-pointer ${
                    imageUrl === preset.url
                      ? 'border-[#1B5E42] bg-[#F2F7F4] text-[#1B5E42] font-medium'
                      : 'border-[#E2E6E2] bg-white text-[#4A5A52] hover:border-[#C2CBC3]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="relative aspect-[4/3] w-full rounded-lg overflow-hidden border border-[#E2E6E2] bg-[#EDF1EE]">
              {!imageFailed && imageUrl ? (
                <img
                  src={imageUrl}
                  alt="Selected incident evidence"
                  referrerPolicy="no-referrer"
                  onError={() => setImageFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-[#4A5A52] gap-2 p-6 text-center">
                  <MapPin className="w-6 h-6 text-[#1B5E42]" />
                  <span className="text-xs">No image preview available — upload a photo below.</span>
                </div>
              )}
              <label className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-2 bg-white/95 hover:bg-white text-xs font-medium text-[#111C17] rounded-md shadow-sm border border-[#E2E6E2] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Upload Photo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <label className="text-sm font-semibold text-[#111C17]">2. Location Pin</label>
              <span className="font-mono-data text-xs text-[#4A5A52]">
                {lat.toFixed(4)}, {lng.toFixed(4)}
              </span>
            </div>
            <select
              value={selectedPresetId}
              onChange={(e) => {
                const found = presetPins.find((p) => p.id === e.target.value);
                if (found) applyPresetPin(found);
              }}
              className="w-full bg-white border border-[#D4DAD5] rounded-lg px-3 py-2 text-sm text-[#111C17] focus:outline-none focus:ring-2 focus:ring-[#1B5E42]/30"
            >
              {presetPins.map((pin) => (
                <option key={pin.id} value={pin.id}>
                  {pin.label}
                </option>
              ))}
            </select>

            <MalaysiaMap
              stations={stations}
              coolingSpots={coolingSpots}
              reports={reports}
              selectedDistrict={district}
              showStations={false}
              showCooling={false}
              heightClass="h-[210px]"
              pickMode={true}
              pickedCoords={{ lat, lng }}
              onPickCoords={(newLat, newLng) => {
                setLat(newLat);
                setLng(newLng);
              }}
            />
            <p className="text-xs text-[#6B7A72]">Click anywhere on the map to refine GPS pin.</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#4A5A52] mb-1">Taman / Mukim</label>
                <input
                  type="text"
                  value={mukimTaman}
                  onChange={(e) => setMukimTaman(e.target.value)}
                  required
                  className="w-full bg-white border border-[#D4DAD5] rounded-lg px-3 py-2 text-sm text-[#111C17] focus:outline-none focus:ring-2 focus:ring-[#1B5E42]/30"
                />
              </div>
              <div>
                <label className="block text-xs text-[#4A5A52] mb-1">District</label>
                <input
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  required
                  className="w-full bg-white border border-[#D4DAD5] rounded-lg px-3 py-2 text-sm text-[#111C17] focus:outline-none focus:ring-2 focus:ring-[#1B5E42]/30"
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="report-desc" className="block text-sm font-semibold text-[#111C17] mb-1">
              3. Bilingual Description (BM / EN / Manglish)
            </label>
            <textarea
              id="report-desc"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              placeholder="Contoh: Asap tebal dari pembakaran sampah dekat padang sekolah, atau bus stop sangat panas..."
              className="w-full bg-white border border-[#D4DAD5] rounded-lg px-3 py-2.5 text-sm text-[#111C17] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#1B5E42]/30"
            />
            <p className="text-xs text-[#6B7A72] mt-1">
              Phone numbers, emails, or MyKad IC patterns are automatically redacted during guardrail verification.
            </p>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-sm text-[#991B1B] flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isRunning}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#1B5E42] hover:bg-[#144832] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60"
          >
            {isRunning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Running Agentic Triage…
              </>
            ) : (
              'Run Triage & Draft Packet'
            )}
          </button>
        </form>

        {/* Right Column: Live Agent Trace Panel */}
        <section className="lg:col-span-6 bg-white border border-[#E2E6E2] rounded-lg p-6 space-y-6">
          <div className="flex items-baseline justify-between border-b border-[#EEF1EE] pb-4">
            <div>
              <h2 className="text-base font-semibold text-[#111C17]">Agent Trace Panel</h2>
              <p className="text-xs text-[#6B7A72] mt-0.5">
                Auditable step log, tool calls, confidence, and guardrail checks
              </p>
            </div>
            {resultRun && (
              <span className="font-mono-data text-xs text-[#4A5A52]">
                {(resultRun.durationMs / 1000).toFixed(1)}s · {resultRun.modelName}
              </span>
            )}
          </div>

          {/* Pipeline Progress Steps */}
          <div className="divide-y divide-[#EEF1EE]">
            {phases.map((phase) => {
              const completed = activePhase > phase.num || resultRun !== null;
              const active = isRunning && activePhase === phase.num;
              return (
                <div key={phase.num} className="py-3.5 flex items-start gap-3">
                  <div className="mt-0.5 shrink-0">
                    {completed ? (
                      <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
                    ) : active ? (
                      <Loader2 className="w-4 h-4 text-[#1B5E42] animate-spin" />
                    ) : (
                      <span className="font-mono-data text-xs font-semibold text-[#6B7A72] inline-block w-4 text-center">
                        {phase.num}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#111C17]">{phase.title}</div>
                    <div className="text-xs text-[#6B7A72] mt-0.5">{phase.detail}</div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Detailed Tool Logs After Run */}
          {resultRun && resultReport && (
            <div className="space-y-6 pt-4 border-t border-[#EEF1EE]">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h3 className="text-sm font-semibold text-[#111C17]">Structured Triage Summary</h3>
                  <span className="font-mono-data text-xs text-[#1B5E42]">
                    Confidence {(resultRun.overallConfidence * 100).toFixed(0)}%
                  </span>
                </div>

                <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                  <div>
                    <dt className="text-xs text-[#6B7A72]">Draft ID</dt>
                    <dd className="font-mono-data font-medium text-[#111C17] mt-0.5">
                      {resultReport.draft?.referenceCode}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6B7A72]">Category</dt>
                    <dd className="font-medium text-[#111C17] mt-0.5">
                      {CATEGORY_LABELS[resultReport.category]}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6B7A72]">Severity</dt>
                    <dd className="font-medium text-[#111C17] mt-0.5">
                      {SEVERITY_LABELS[resultReport.severity]}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6B7A72]">Nearest APIMS</dt>
                    <dd className="font-mono-data font-medium mt-0.5">
                      {resultReport.environmentalContext ? (
                        <span className={ipuTextColor(resultReport.environmentalContext.ipuBand)}>
                          {resultReport.environmentalContext.stationName} · IPU{' '}
                          {resultReport.environmentalContext.ipu}
                        </span>
                      ) : (
                        '—'
                      )}
                    </dd>
                  </div>
                </dl>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-[#111C17] mb-3">
                  Recorded Agent &amp; Tool Steps
                </h3>
                <div className="space-y-3">
                  {resultRun.steps.map((step) => (
                    <div
                      key={step.id}
                      className="border-t border-[#EEF1EE] pt-3 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[#111C17]">
                          {step.stepOrder}. {step.stepName}
                        </span>
                        <span className="font-mono-data text-[#6B7A72]">
                          {step.latencyMs} ms
                        </span>
                      </div>
                      <p className="text-[#4A5A52] leading-relaxed">{step.reasoningSummary}</p>
                      {step.toolArgs && (
                        <pre className="bg-[#F7F8F7] border border-[#E2E6E2] rounded-md p-2.5 overflow-x-auto font-mono-data text-[11px] text-[#111C17]">
                          {step.toolName}({JSON.stringify(step.toolArgs)})
                        </pre>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {resultRun.guardrailFlags.length > 0 && (
                <div className="border-t border-[#EEF1EE] pt-4">
                  <h3 className="text-sm font-semibold text-[#111C17] mb-2">Guardrail Notes</h3>
                  <ul className="space-y-1 text-xs text-[#4A5A52] list-disc pl-4">
                    {resultRun.guardrailFlags.map((flag, idx) => (
                      <li key={idx}>{flag}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onOpenReport(resultReport.id)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#111C17] hover:bg-[#1B5E42] text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
                >
                  Open in Escalation Queue for Approval
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {!resultRun && !isRunning && !errorMsg && (
            <div className="pt-4 border-t border-[#EEF1EE] text-xs text-[#6B7A72] leading-relaxed">
              Submit the form on the left to execute the live Gemini multi-step workflow. Tool calls retrieve nearest APIMS/IPU station data, Rothfusz tropical heat index, shaded refuges, and nearby duplicate reports within 2 km.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
