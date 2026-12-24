import { ArrowUpRight, Layers, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  CATEGORY_LABELS,
  CATEGORY_SHORT,
  formatShortDate,
  ipuTextColor,
  SEVERITY_LABELS,
  STATUS_LABELS,
  statusTextColor,
} from '../lib/labels';
import type {
  AgentStatus,
  APIStationSnapshot,
  CoolingSpot,
  HazardCategory,
  IncidentReport,
} from '../types';
import { MalaysiaMap } from './MalaysiaMap';

interface MapFeedViewProps {
  stations: APIStationSnapshot[];
  coolingSpots: CoolingSpot[];
  reports: IncidentReport[];
  onOpenReport: (reportId: string) => void;
  onStartNewReport: () => void;
  onResetDemo: () => void;
  isResetting: boolean;
}

export function MapFeedView({
  stations,
  coolingSpots,
  reports,
  onOpenReport,
  onStartNewReport,
  onResetDemo,
  isResetting,
}: MapFeedViewProps) {
  const [districtFilter, setDistrictFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<HazardCategory | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<AgentStatus | 'all'>('all');
  const [showStations, setShowStations] = useState(true);
  const [showCooling, setShowCooling] = useState(true);

  const districts = useMemo(() => {
    const set = new Set<string>(stations.map((s) => s.district));
    reports.forEach((r) => set.add(r.district));
    return Array.from(set).sort();
  }, [stations, reports]);

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (districtFilter !== 'all' && r.district !== districtFilter) return false;
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      return true;
    });
  }, [reports, districtFilter, categoryFilter, statusFilter]);

  const filteredStations = useMemo(() => {
    if (districtFilter === 'all') return stations;
    return stations.filter((s) => s.district === districtFilter);
  }, [stations, districtFilter]);

  const filteredCooling = useMemo(() => {
    if (districtFilter === 'all') return coolingSpots;
    return coolingSpots.filter((c) => c.district === districtFilter);
  }, [coolingSpots, districtFilter]);

  const peakStation = useMemo(() => {
    const pool = filteredStations.length > 0 ? filteredStations : stations;
    return [...pool].sort((a, b) => b.ipu - a.ipu)[0];
  }, [filteredStations, stations]);

  const reviewCount = reports.filter((r) => r.status === 'ready_for_review').length;
  const unhealthyCount = stations.filter((s) => s.ipu > 100).length;

  return (
    <div className="space-y-8">
      {/* Editorial Summary Strip */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-[#E2E6E2] pb-6">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#1B5E42] mb-2">
            Malaysia Civic Microclimate &amp; Canopy Co-Pilot
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#111C17]">
            Live air quality, heat pockets, and citizen dossiers.
          </h1>
          <p className="mt-2 text-sm text-[#4A5A52] leading-relaxed">
            Every open-burning, felled-tree, heat-exposed bus stop, or blocked-drain report is enriched with APIMS/IPU station context, nearby cooling refuges, and bilingual SISPAA/Majlis escalation drafts.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-8 shrink-0">
          <div>
            <div className="text-xs text-[#4A5A52]">Peak IPU</div>
            <div
              className={`font-mono-data text-2xl font-semibold mt-0.5 ${
                peakStation ? ipuTextColor(peakStation.band) : 'text-[#111C17]'
              }`}
            >
              {peakStation ? peakStation.ipu : '—'}
            </div>
            <div className="text-xs text-[#6B7A72] mt-0.5">
              {peakStation ? `${peakStation.name} · ${peakStation.band}` : 'No station'}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#4A5A52]">Stations &gt;100 IPU</div>
            <div className="font-mono-data text-2xl font-semibold text-[#111C17] mt-0.5">
              {unhealthyCount}
              <span className="text-sm font-normal text-[#6B7A72]">/{stations.length}</span>
            </div>
            <div className="text-xs text-[#6B7A72] mt-0.5">Unhealthy band</div>
          </div>
          <div>
            <div className="text-xs text-[#4A5A52]">Awaiting Review</div>
            <div className="font-mono-data text-2xl font-semibold text-[#1B5E42] mt-0.5">
              {reviewCount}
            </div>
            <div className="text-xs text-[#6B7A72] mt-0.5">In escalation queue</div>
          </div>
        </div>
      </section>

      {/* Filter Toolbar */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="sr-only" htmlFor="district-select">
            Filter by district
          </label>
          <select
            id="district-select"
            value={districtFilter}
            onChange={(e) => setDistrictFilter(e.target.value)}
            className="bg-white border border-[#D4DAD5] rounded-lg px-3 py-2 text-sm text-[#111C17] focus:outline-none focus:ring-2 focus:ring-[#1B5E42]/30"
          >
            <option value="all">All Districts (Malaysia)</option>
            {districts.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="category-select">
            Filter by hazard category
          </label>
          <select
            id="category-select"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as HazardCategory | 'all')}
            className="bg-white border border-[#D4DAD5] rounded-lg px-3 py-2 text-sm text-[#111C17] focus:outline-none focus:ring-2 focus:ring-[#1B5E42]/30"
          >
            <option value="all">All Hazard Types</option>
            {(Object.keys(CATEGORY_LABELS) as HazardCategory[]).map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-[#EAEFEA] rounded-lg overflow-x-auto">
            {(
              [
                ['all', 'All'],
                ['ready_for_review', 'Review'],
                ['approved', 'Approved'],
                ['needs_revision', 'Revision'],
              ] as Array<[AgentStatus | 'all', string]>
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === val
                    ? 'bg-white text-[#111C17] shadow-xs'
                    : 'text-[#4A5A52] hover:text-[#111C17]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setShowStations((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
              showStations
                ? 'bg-white border-[#1B5E42] text-[#1B5E42]'
                : 'bg-transparent border-[#D4DAD5] text-[#4A5A52]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            APIMS Stations
          </button>
          <button
            type="button"
            onClick={() => setShowCooling((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
              showCooling
                ? 'bg-white border-[#0F766E] text-[#0F766E]'
                : 'bg-transparent border-[#D4DAD5] text-[#4A5A52]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Cooling Spots
          </button>
          <button
            type="button"
            onClick={onResetDemo}
            disabled={isResetting}
            title="Reset demo fixtures"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#D4DAD5] text-[#4A5A52] hover:text-[#111C17] bg-white transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Data
          </button>
        </div>
      </section>

      {/* Main Split: Leaflet Map + Right APIMS Snapshot Column */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 flex flex-col gap-3">
          <MalaysiaMap
            stations={filteredStations}
            coolingSpots={filteredCooling}
            reports={filteredReports}
            selectedDistrict={districtFilter}
            showStations={showStations}
            showCooling={showCooling}
            heightClass="h-[460px]"
            onSelectReport={onOpenReport}
          />
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#4A5A52]">
            <span>Markers: Open burning (rust)</span>
            <span aria-hidden="true">·</span>
            <span>Heat island (amber)</span>
            <span aria-hidden="true">·</span>
            <span>Canopy loss (forest)</span>
            <span aria-hidden="true">·</span>
            <span>Drainage / flood (blue)</span>
            <span aria-hidden="true">·</span>
            <span>Cooling refuges (teal)</span>
          </div>
        </div>

        <aside className="lg:col-span-4 bg-white border border-[#E2E6E2] rounded-lg p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-baseline justify-between mb-4">
              <h2 className="text-base font-semibold text-[#111C17]">APIMS Station Snapshots</h2>
              <span className="text-xs text-[#6B7A72]">Demo fixtures</span>
            </div>
            <div className="divide-y divide-[#EEF1EE]">
              {filteredStations.map((stn) => (
                <div
                  key={stn.id}
                  onClick={() =>
                    setDistrictFilter(districtFilter === stn.district ? 'all' : stn.district)
                  }
                  className="py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#F7F8F7] -mx-2 px-2 rounded transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#111C17] truncate">
                      {stn.name}
                    </div>
                    <div className="text-xs text-[#6B7A72] mt-0.5 truncate">
                      {stn.stationCode} · {stn.state} · HI{' '}
                      <span className="font-mono-data">{stn.heatIndexC}°C</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`font-mono-data text-base font-semibold ${ipuTextColor(stn.band)}`}>
                      {stn.ipu}
                    </div>
                    <div className="text-xs text-[#4A5A52]">{stn.band}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-[#EEF1EE] text-xs text-[#4A5A52] leading-relaxed">
            IPU bands follow Malaysia DOE standards: 0–50 Good, 51–100 Moderate, 101–200 Unhealthy (KPM outdoor school cutoff), 201–300 Very Unhealthy, 301+ Hazardous.
          </div>
        </aside>
      </section>

      {/* Incident Reports Data Table */}
      <section className="bg-white border border-[#E2E6E2] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EEF1EE] flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#111C17]">Recent Civic Incident Reports</h2>
            <p className="text-xs text-[#6B7A72] mt-0.5">
              Showing <span className="font-mono-data">{filteredReports.length}</span> of{' '}
              <span className="font-mono-data">{reports.length}</span> reports
            </p>
          </div>
          <button
            type="button"
            onClick={onStartNewReport}
            className="text-xs font-medium text-[#1B5E42] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Submit new report
          </button>
        </div>

        {filteredReports.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm text-[#4A5A52]">
              No incidents match the selected district, hazard type, and status filters.
            </p>
            <button
              type="button"
              onClick={() => {
                setDistrictFilter('all');
                setCategoryFilter('all');
                setStatusFilter('all');
              }}
              className="mt-3 px-4 py-2 text-xs font-medium bg-[#1B5E42] text-white rounded-lg hover:bg-[#144832] transition-colors cursor-pointer"
            >
              Clear Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EEF1EE] text-xs font-medium text-[#4A5A52] bg-[#FAFBF9]">
                  <th className="py-3 px-6">Incident</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Severity</th>
                  <th className="py-3 px-4 text-right">IPU</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Updated</th>
                  <th className="py-3 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1EE] text-sm">
                {filteredReports.map((rpt) => (
                  <tr
                    key={rpt.id}
                    onClick={() => onOpenReport(rpt.id)}
                    className="hover:bg-[#F7F8F7] transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 px-6">
                      <div className="font-medium text-[#111C17]">{rpt.title}</div>
                      <div className="text-xs text-[#6B7A72] mt-0.5 font-mono-data">
                        {rpt.draft?.referenceCode ?? rpt.id} · {rpt.languageDetected}
                        {rpt.duplicateClusterIds.length > 0
                          ? ` · ${rpt.duplicateClusterIds.length} nearby`
                          : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-[#4A5A52] whitespace-nowrap">
                      <div>{rpt.mukimTaman}</div>
                      <div className="text-xs text-[#6B7A72]">{rpt.district}</div>
                    </td>
                    <td className="py-3.5 px-4 text-[#111C17] whitespace-nowrap">
                      {CATEGORY_SHORT[rpt.category]}
                    </td>
                    <td className="py-3.5 px-4 text-[#4A5A52] whitespace-nowrap">
                      {SEVERITY_LABELS[rpt.severity]}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-data whitespace-nowrap">
                      {rpt.environmentalContext ? (
                        <span className={ipuTextColor(rpt.environmentalContext.ipuBand)}>
                          {rpt.environmentalContext.ipu}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className={`py-3.5 px-4 whitespace-nowrap font-medium ${statusTextColor(rpt.status)}`}>
                      {STATUS_LABELS[rpt.status]}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-data text-xs text-[#6B7A72] whitespace-nowrap">
                      {formatShortDate(rpt.updatedAt)}
                    </td>
                    <td className="py-3.5 px-6 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenReport(rpt.id);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#1B5E42] hover:underline cursor-pointer"
                      >
                        Review
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
