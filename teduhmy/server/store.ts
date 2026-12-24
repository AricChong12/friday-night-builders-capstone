import fs from 'fs';
import path from 'path';
import type { AgentRun, APIStationSnapshot, CoolingSpot, IncidentReport } from '../src/types.ts';
import { SEEDED_COOLING_SPOTS, SEEDED_REPORTS, SEEDED_STATIONS } from './fixtures.ts';

interface PersistedState {
  reports: IncidentReport[];
  agentRuns: AgentRun[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'teduhmy.json');

function loadState(): PersistedState {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (Array.isArray(parsed.reports) && parsed.reports.length > 0) {
        return {
          reports: parsed.reports,
          agentRuns: Array.isArray(parsed.agentRuns) ? parsed.agentRuns : [],
        };
      }
    }
  } catch {
    // Re-seed from fixtures if state file is missing or unreadable
  }
  const initial: PersistedState = {
    reports: structuredClone(SEEDED_REPORTS),
    agentRuns: [],
  };
  saveState(initial);
  return initial;
}

function saveState(state: PersistedState): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), 'utf-8');
  } catch {
    // Keep operating in-memory if filesystem write is restricted
  }
}

const state = loadState();

export const store = {
  getStations(): APIStationSnapshot[] {
    return SEEDED_STATIONS;
  },
  getCoolingSpots(): CoolingSpot[] {
    return SEEDED_COOLING_SPOTS;
  },
  getReports(): IncidentReport[] {
    return [...state.reports].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  getReportById(id: string): IncidentReport | undefined {
    return state.reports.find((r) => r.id === id);
  },
  addReport(report: IncidentReport, run?: AgentRun): IncidentReport {
    state.reports.unshift(report);
    if (run) {
      state.agentRuns.unshift(run);
    }
    saveState(state);
    return report;
  },
  updateReport(id: string, patch: Partial<IncidentReport>): IncidentReport | undefined {
    const idx = state.reports.findIndex((r) => r.id === id);
    if (idx === -1) return undefined;
    state.reports[idx] = {
      ...state.reports[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    saveState(state);
    return state.reports[idx];
  },
  getRunsForReport(reportId: string): AgentRun[] {
    return state.agentRuns.filter((r) => r.reportId === reportId);
  },
  resetDemo(): void {
    state.reports = structuredClone(SEEDED_REPORTS);
    state.agentRuns = [];
    saveState(state);
  },
};
