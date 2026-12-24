import { useCallback, useEffect, useState } from 'react';
import { CommuteAdvisorView } from './components/CommuteAdvisorView';
import { EscalationQueueView } from './components/EscalationQueueView';
import { MapFeedView } from './components/MapFeedView';
import { ReportWorkbench } from './components/ReportWorkbench';
import type {
  AgentRun,
  APIStationSnapshot,
  CommuteCorridorPreset,
  CoolingSpot,
  IncidentReport,
  PresetPin,
} from './types';

type RouteTab = 'map' | 'report' | 'queue' | 'advisor';

export default function App() {
  const [activeTab, setActiveTab] = useState<RouteTab>('map');
  const [stations, setStations] = useState<APIStationSnapshot[]>([]);
  const [coolingSpots, setCoolingSpots] = useState<CoolingSpot[]>([]);
  const [reports, setReports] = useState<IncidentReport[]>([]);
  const [presetPins, setPresetPins] = useState<PresetPin[]>([]);
  const [corridors, setCorridors] = useState<CommuteCorridorPreset[]>([]);
  const [activeReportId, setActiveReportId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isResetting, setIsResetting] = useState(false);

  const loadBootstrap = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/bootstrap');
      if (!res.ok) throw new Error('Failed to load TeduhMY data.');
      const data = (await res.json()) as {
        stations: APIStationSnapshot[];
        coolingSpots: CoolingSpot[];
        reports: IncidentReport[];
        presetPins: PresetPin[];
        corridors: CommuteCorridorPreset[];
      };
      setStations(data.stations);
      setCoolingSpots(data.coolingSpots);
      setReports(data.reports);
      setPresetPins(data.presetPins);
      setCorridors(data.corridors);
      if (data.reports.length > 0) {
        setActiveReportId((prev) => prev ?? data.reports[0].id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  const handleOpenReport = (reportId: string) => {
    setActiveReportId(reportId);
    setActiveTab('queue');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleReportCreated = (report: IncidentReport, _run: AgentRun) => {
    setReports((prev) => [report, ...prev]);
    setActiveReportId(report.id);
  };

  const handleReportUpdated = (updated: IncidentReport) => {
    setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
  };

  const handleResetDemo = async () => {
    setIsResetting(true);
    try {
      const res = await fetch('/api/demo/reset', { method: 'POST' });
      const data = (await res.json()) as { reports?: IncidentReport[] };
      if (data.reports) {
        setReports(data.reports);
        setActiveReportId(data.reports[0]?.id ?? null);
      }
    } finally {
      setIsResetting(false);
    }
  };

  const navItems: Array<{ id: RouteTab; label: string }> = [
    { id: 'map', label: 'Map & Feed' },
    { id: 'report', label: 'Report Incident' },
    { id: 'queue', label: 'Escalation Queue' },
    { id: 'advisor', label: 'Commute Advisor' },
  ];

  return (
    <div className="min-h-screen bg-[#F7F8F7] text-[#111C17] flex flex-col">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#FFFFFF]/95 backdrop-blur border-b border-[#E2E6E2]">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('map')}
            className="font-display text-lg font-bold tracking-tight text-[#111C17] whitespace-nowrap shrink-0 cursor-pointer"
          >
            TeduhMY
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#4A5A52]">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-[#1B5E42] text-[#111C17]'
                      : 'border-transparent hover:text-[#111C17]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => setActiveTab('report')}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#1B5E42] hover:bg-[#144832] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            New Report
          </button>
        </div>

        {/* Mobile navigation row */}
        <div className="md:hidden border-t border-[#EEF1EE] px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`whitespace-nowrap shrink-0 py-1 cursor-pointer ${
                activeTab === item.id
                  ? 'text-[#1B5E42] font-semibold border-b-2 border-[#1B5E42]'
                  : 'text-[#4A5A52]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1320px] mx-auto px-5 sm:px-8 py-8">
        {loading ? (
          <div className="space-y-4">
            <div className="h-24 bg-white border border-[#E2E6E2] rounded-lg animate-pulse" />
            <div className="h-[420px] bg-white border border-[#E2E6E2] rounded-lg animate-pulse" />
          </div>
        ) : errorMsg ? (
          <div className="bg-white border border-[#FECACA] rounded-lg p-6 text-sm text-[#991B1B]">
            {errorMsg}{' '}
            <button
              type="button"
              onClick={loadBootstrap}
              className="underline font-medium ml-2 cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : activeTab === 'map' ? (
          <MapFeedView
            stations={stations}
            coolingSpots={coolingSpots}
            reports={reports}
            onOpenReport={handleOpenReport}
            onStartNewReport={() => setActiveTab('report')}
            onResetDemo={handleResetDemo}
            isResetting={isResetting}
          />
        ) : activeTab === 'report' ? (
          <ReportWorkbench
            stations={stations}
            coolingSpots={coolingSpots}
            reports={reports}
            presetPins={presetPins}
            onReportCreated={handleReportCreated}
            onOpenReport={handleOpenReport}
          />
        ) : activeTab === 'queue' ? (
          <EscalationQueueView
            reports={reports}
            activeReportId={activeReportId}
            onSelectReport={(id) => setActiveReportId(id)}
            onReportUpdated={handleReportUpdated}
          />
        ) : (
          <CommuteAdvisorView corridors={corridors} />
        )}
      </main>

      <footer className="no-print border-t border-[#E2E6E2] bg-white mt-12">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#6B7A72]">
          <span>TeduhMY · Civic Microclimate &amp; Canopy Co-Pilot</span>
          <span>APIMS/IPU station fixtures for demo · Human review required before external submission</span>
        </div>
      </footer>
    </div>
  );
}
