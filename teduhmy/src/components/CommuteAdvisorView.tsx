import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { ipuTextColor } from '../lib/labels';
import type { CommuteComparisonResult, CommuteCorridorPreset } from '../types';

interface CommuteAdvisorViewProps {
  corridors: CommuteCorridorPreset[];
}

const TIME_SLOTS = ['07:30', '08:30', '10:30', '13:00', '15:00', '17:30', '19:00'];

export function CommuteAdvisorView({ corridors }: CommuteAdvisorViewProps) {
  const [corridorId, setCorridorId] = useState(corridors[0]?.id ?? '');
  const [timeSlotA, setTimeSlotA] = useState('08:30');
  const [timeSlotB, setTimeSlotB] = useState('13:00');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<CommuteComparisonResult | null>(null);

  const selectedCorridor = corridors.find((c) => c.id === corridorId) ?? corridors[0];

  const handleCompare = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/advisor/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          corridorId: selectedCorridor.id,
          timeSlotA,
          timeSlotB,
        }),
      });
      const data = (await res.json()) as { result?: CommuteComparisonResult; error?: string };
      if (!res.ok || !data.result) {
        throw new Error(data.error || 'Could not compare commute routes.');
      }
      setResult(data.result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Comparison request failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      <section className="border-b border-[#E2E6E2] pb-6">
        <p className="text-xs font-medium text-[#1B5E42] mb-2">
          Cool &amp; Clean Commute Advisor
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-[#111C17]">
          Compare routes and departure hours by IPU and canopy shade.
        </h1>
        <p className="mt-2 text-sm text-[#4A5A52] max-w-2xl leading-relaxed">
          Evaluates two Malaysian commuter corridors across two times of day using DOE APIMS IPU band thresholds (including KPM school outdoor cutoffs above 100 IPU) and KKM mask/hydration guidance.
        </p>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Controls */}
        <div className="lg:col-span-5 bg-white border border-[#E2E6E2] rounded-lg p-6 space-y-5">
          <div>
            <label htmlFor="corridor-select" className="block text-sm font-semibold text-[#111C17] mb-1.5">
              Malaysian Corridor
            </label>
            <select
              id="corridor-select"
              value={corridorId}
              onChange={(e) => {
                setCorridorId(e.target.value);
                setResult(null);
              }}
              className="w-full bg-white border border-[#D4DAD5] rounded-lg px-3 py-2.5 text-sm text-[#111C17] focus:outline-none focus:ring-2 focus:ring-[#1B5E42]/30"
            >
              {corridors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.district}: {c.origin} → {c.destination}
                </option>
              ))}
            </select>
          </div>

          {selectedCorridor && (
            <div className="divide-y divide-[#EEF1EE] text-xs">
              {selectedCorridor.routes.map((r) => (
                <div key={r.id} className="py-3">
                  <div className="font-medium text-[#111C17]">{r.label}</div>
                  <div className="text-[#6B7A72] mt-0.5 font-mono-data">
                    {r.distanceKm} km · {r.estimatedMinutes} min · {r.shadeCoveragePct}% shade
                  </div>
                  <p className="text-[#4A5A52] mt-1 leading-relaxed">{r.summary}</p>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 pt-2 border-t border-[#EEF1EE]">
            <div>
              <label htmlFor="time-a" className="block text-xs font-medium text-[#4A5A52] mb-1">
                Departure Window A
              </label>
              <select
                id="time-a"
                value={timeSlotA}
                onChange={(e) => setTimeSlotA(e.target.value)}
                className="w-full bg-white border border-[#D4DAD5] rounded-lg px-3 py-2 text-sm font-mono-data text-[#111C17] focus:outline-none focus:ring-2 focus:ring-[#1B5E42]/30"
              >
                {TIME_SLOTS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="time-b" className="block text-xs font-medium text-[#4A5A52] mb-1">
                Departure Window B
              </label>
              <select
                id="time-b"
                value={timeSlotB}
                onChange={(e) => setTimeSlotB(e.target.value)}
                className="w-full bg-white border border-[#D4DAD5] rounded-lg px-3 py-2 text-sm font-mono-data text-[#111C17] focus:outline-none focus:ring-2 focus:ring-[#1B5E42]/30"
              >
                {TIME_SLOTS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#991B1B] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleCompare}
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 bg-[#1B5E42] hover:bg-[#144832] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Evaluating IPU &amp; Heat Index…
              </>
            ) : (
              'Compare Routes & Windows'
            )}
          </button>
        </div>

        {/* Recommendation Output */}
        <div className="lg:col-span-7 bg-white border border-[#E2E6E2] rounded-lg p-6 space-y-6">
          {!result && !loading && (
            <div className="py-16 text-center max-w-md mx-auto">
              <h2 className="text-base font-semibold text-[#111C17]">
                Select a corridor and compare departure hours
              </h2>
              <p className="text-sm text-[#6B7A72] mt-2 leading-relaxed">
                The planner pulls nearest APIMS IPU readings, compares midday vs morning tropical heat index, applies KPM/KKM rules, and recommends shaded rest stops.
              </p>
            </div>
          )}

          {loading && (
            <div className="py-16 text-center text-sm text-[#4A5A52]">
              Running station IPU lookup, heat-index comparison, and Gemini routing evaluation…
            </div>
          )}

          {result && (
            <>
              <div className="border-b border-[#EEF1EE] pb-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
                  <span className="text-xs font-medium text-[#1B5E42]">Recommended Option</span>
                  <span className="font-mono-data text-xs text-[#6B7A72]">
                    {result.stationName} ·{' '}
                    <span className={ipuTextColor(result.ipuBand)}>
                      IPU {result.ipu} ({result.ipuBand})
                    </span>
                  </span>
                </div>
                <h2 className="text-xl font-bold text-[#111C17]">
                  {result.routeBreakdown.find((r) => r.routeId === result.recommendedRouteId)?.label ??
                    result.corridorLabel}{' '}
                  at <span className="font-mono-data">{result.recommendedTimeSlot}</span>
                </h2>
                <p className="text-sm text-[#4A5A52] mt-2 leading-relaxed">
                  {result.agentReasoning}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-[#EEF1EE]">
                <div>
                  <div className="text-xs text-[#6B7A72]">Window {result.timeSlotA}</div>
                  <div className="font-mono-data text-lg font-semibold text-[#111C17] mt-0.5">
                    {result.estimatedHeatIndexA}°C
                  </div>
                  <div className="text-xs text-[#6B7A72]">Heat index</div>
                </div>
                <div>
                  <div className="text-xs text-[#6B7A72]">Window {result.timeSlotB}</div>
                  <div className="font-mono-data text-lg font-semibold text-[#111C17] mt-0.5">
                    {result.estimatedHeatIndexB}°C
                  </div>
                  <div className="text-xs text-[#6B7A72]">Heat index</div>
                </div>
                <div className="col-span-2">
                  <div className="text-xs text-[#6B7A72]">KPM School Rule</div>
                  <div className="text-xs font-medium text-[#111C17] mt-1 leading-relaxed">
                    {result.schoolOutdoorRule}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {result.routeBreakdown.map((route) => {
                  const isRec = route.routeId === result.recommendedRouteId;
                  return (
                    <div
                      key={route.routeId}
                      className={`p-4 rounded-lg border ${
                        isRec
                          ? 'border-[#1B5E42] bg-[#F2F7F4]'
                          : 'border-[#E2E6E2] bg-[#FAFBF9]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-sm font-semibold text-[#111C17]">{route.label}</div>
                        {isRec && <CheckCircle2 className="w-4 h-4 text-[#1B5E42] shrink-0 mt-0.5" />}
                      </div>
                      <div className="font-mono-data text-xs text-[#4A5A52] mt-1">
                        {route.distanceKm} km · {route.estimatedMinutes} min · {route.shadeCoveragePct}% shade
                      </div>
                      <p className="text-xs text-[#4A5A52] mt-2 leading-relaxed">
                        {route.heatExposureNote}
                      </p>
                      <div className="text-xs font-medium text-[#111C17] mt-2">
                        {route.verdict}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-[#EEF1EE] text-xs">
                <div>
                  <div className="font-semibold text-[#111C17] mb-1">KKM Mask Guidance</div>
                  <p className="text-[#4A5A52] leading-relaxed">{result.kkmMaskGuidance}</p>
                </div>
                <div>
                  <div className="font-semibold text-[#111C17] mb-1">Hydration Guidance</div>
                  <p className="text-[#4A5A52] leading-relaxed">{result.hydrationRule}</p>
                </div>
              </div>

              <div className="pt-4 border-t border-[#EEF1EE]">
                <div className="text-xs font-semibold text-[#111C17] mb-2">
                  Shaded &amp; Cooling Stops Nearby
                </div>
                <div className="divide-y divide-[#EEF1EE] text-xs">
                  {result.shadedStops.map((spot) => (
                    <div key={spot.id} className="py-2 flex items-baseline justify-between gap-3">
                      <div>
                        <span className="font-medium text-[#111C17]">{spot.name}</span>
                        <span className="text-[#6B7A72]"> · {spot.shadeRating}</span>
                      </div>
                      <span className="font-mono-data text-[#4A5A52] shrink-0">
                        {spot.operatingHours}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
