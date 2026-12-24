import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { COMMUTE_CORRIDORS, PRESET_PINS } from './server/fixtures.ts';
import { runCommuteAdvisor, runTriageWorkflow } from './server/agent.ts';
import { store } from './server/store.ts';
import type { AgentStatus } from './src/types.ts';

dotenv.config();

const app = express();
app.use(express.json({ limit: '10mb' }));

// ---------- API Routes ----------

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'TeduhMY',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
  });
});

app.get('/api/bootstrap', (_req, res) => {
  res.json({
    stations: store.getStations(),
    coolingSpots: store.getCoolingSpots(),
    reports: store.getReports(),
    presetPins: PRESET_PINS,
    corridors: COMMUTE_CORRIDORS,
  });
});

app.get('/api/reports', (req, res) => {
  const { district, category, status } = req.query;
  let reports = store.getReports();
  if (typeof district === 'string' && district && district !== 'all') {
    reports = reports.filter((r) => r.district === district);
  }
  if (typeof category === 'string' && category && category !== 'all') {
    reports = reports.filter((r) => r.category === category);
  }
  if (typeof status === 'string' && status && status !== 'all') {
    reports = reports.filter((r) => r.status === status);
  }
  res.json({ reports });
});

app.get('/api/reports/:id', (req, res) => {
  const report = store.getReportById(req.params.id);
  if (!report) {
    res.status(404).json({ error: 'Incident report not found.' });
    return;
  }
  res.json({
    report,
    runs: store.getRunsForReport(report.id),
  });
});

app.patch('/api/reports/:id', (req, res) => {
  const existing = store.getReportById(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Incident report not found.' });
    return;
  }

  const allowedStatuses: AgentStatus[] = [
    'queued',
    'triaging',
    'ready_for_review',
    'approved',
    'needs_revision',
  ];

  const { status, reviewerNotes, draftPatch } = req.body as {
    status?: AgentStatus;
    reviewerNotes?: string;
    draftPatch?: Record<string, unknown>;
  };

  const nextStatus = status && allowedStatuses.includes(status) ? status : existing.status;
  const nextDraft =
    existing.draft && draftPatch && typeof draftPatch === 'object'
      ? {
          ...existing.draft,
          primaryAgency:
            typeof draftPatch.primaryAgency === 'string'
              ? draftPatch.primaryAgency
              : existing.draft.primaryAgency,
          escalationChannel:
            typeof draftPatch.escalationChannel === 'string'
              ? draftPatch.escalationChannel
              : existing.draft.escalationChannel,
          subjectBm:
            typeof draftPatch.subjectBm === 'string'
              ? draftPatch.subjectBm
              : existing.draft.subjectBm,
          subjectEn:
            typeof draftPatch.subjectEn === 'string'
              ? draftPatch.subjectEn
              : existing.draft.subjectEn,
          summaryBm:
            typeof draftPatch.summaryBm === 'string'
              ? draftPatch.summaryBm
              : existing.draft.summaryBm,
          summaryEn:
            typeof draftPatch.summaryEn === 'string'
              ? draftPatch.summaryEn
              : existing.draft.summaryEn,
        }
      : existing.draft;

  const updated = store.updateReport(existing.id, {
    status: nextStatus,
    reviewerNotes: typeof reviewerNotes === 'string' ? reviewerNotes : existing.reviewerNotes,
    draft: nextDraft,
    approvedAt: nextStatus === 'approved' ? new Date().toISOString() : existing.approvedAt,
  });

  res.json({ report: updated });
});

app.post('/api/triage/run', async (req, res) => {
  try {
    const body = req.body as {
      description?: string;
      lat?: number;
      lng?: number;
      district?: string;
      mukimTaman?: string;
      state?: string;
      imageBase64?: string;
      imageMimeType?: string;
      imageUrl?: string;
    };

    if (!body.description || body.description.trim().length < 8) {
      res.status(400).json({ error: 'Please enter a brief incident description (at least 8 characters).' });
      return;
    }

    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
      return;
    }

    // If user selected one of the bundled demo images by URL and didn't send base64, read it server-side safely
    let imageBase64 = body.imageBase64;
    let imageMimeType = body.imageMimeType;
    if (!imageBase64 && body.imageUrl && body.imageUrl.startsWith('/src/assets/images/')) {
      const safeName = path.basename(body.imageUrl);
      const imgPath = path.resolve(process.cwd(), 'src', 'assets', 'images', safeName);
      if (fs.existsSync(imgPath)) {
        imageBase64 = fs.readFileSync(imgPath).toString('base64');
        imageMimeType = safeName.endsWith('.png') ? 'image/png' : 'image/jpeg';
      }
    }

    const result = await runTriageWorkflow({
      description: body.description,
      lat,
      lng,
      district: body.district || 'Petaling Jaya',
      mukimTaman: body.mukimTaman || 'Neighbourhood Report',
      state: body.state || 'Selangor',
      imageBase64,
      imageMimeType,
      imageUrl: body.imageUrl,
    });

    res.status(201).json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Agent triage execution failed.';
    res.status(502).json({ error: message });
  }
});

app.post('/api/advisor/compare', async (req, res) => {
  try {
    const { corridorId, timeSlotA, timeSlotB } = req.body as {
      corridorId?: string;
      timeSlotA?: string;
      timeSlotB?: string;
    };
    const corridor =
      COMMUTE_CORRIDORS.find((c) => c.id === corridorId) ?? COMMUTE_CORRIDORS[0];
    const result = await runCommuteAdvisor({
      corridor,
      timeSlotA: timeSlotA || '08:00',
      timeSlotB: timeSlotB || '13:30',
    });
    res.json({ result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Commute advisor request failed.';
    res.status(502).json({ error: message });
  }
});

app.post('/api/demo/reset', (_req, res) => {
  store.resetDemo();
  res.json({ ok: true, reports: store.getReports() });
});

// ---------- Vite Dev / Production Static Serving ----------

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`TeduhMY server listening on http://localhost:${port}`);
  });
}

startServer();
