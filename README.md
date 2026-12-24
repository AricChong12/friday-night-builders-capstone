# TeduhMY — Civic Microclimate & Canopy Co-Pilot

> Built for **Friday Night Buildin'** — *Air, heat, and green space* lane (Malaysia).

TeduhMY helps Malaysian residents turn raw, unverified environmental complaints—open burning, heat-exposed bus stops, felled shade trees, and blocked monsoon drains—into structured, bilingual (**Bahasa Melayu + English**) escalation packets ready for municipal portals (*Majlis* / SISPAA / JAS / JPS / KKM), complete with environmental context and resident health guidance.

---

## 1. Problem Statement

Residents frequently report local microclimate hazards in Malay, English, or Manglish with limited metadata. Municipal intake queues receive duplicate, unverified, or context-free tickets without nearby air quality (IPU/API), heat-index stress, or shelter information.

TeduhMY bridges that gap with an auditable **four-step agentic workflow** and a **human-in-the-loop** review queue before any external submission.

---

## 2. Dual-Surface Architecture

This repository ships two aligned implementations sharing the same domain models, Malaysian fixtures, and four-step workflow:

| Layer | Live Interactive Preview | Standalone Python Backend |
| :--- | :--- | :--- |
| **Frontend** | React 19 + TypeScript + Tailwind CSS v4 + Leaflet.js | Django Templates + Leaflet.js + `static/css/teduhmy.css` |
| **Server / API** | Express (`server.ts`) + Vite middleware (`data/teduhmy.json` persistence) | Django 5.x + DRF + SQLite default (PostgreSQL/PostGIS-ready) |
| **AI SDK** | `@google/genai` Interactions API (`gemini-helium`) | `google-genai` Python SDK (`gemini-2.5-flash` default, configurable via `GEMINI_MODEL`) |
| **Adapters** | `server/adapters.ts` (APIMS/IPU, Rothfusz heat index, cooling spots, duplicate radius) | `services/apims_client.py` & `services/weather_client.py` |

---

## 3. Four-Step Agentic Workflow

1. **Intake & Multimodal Triage**
   - Accepts an incident photo + Malay/English/Manglish description + GPS coordinates.
   - Outputs structured JSON classifying category (`haze_open_burning`, `urban_heat_island`, `tree_canopy_loss`, `drainage_flood_risk`), severity (`low`, `moderate`, `high`, `critical`), detected language, factual headline, visual evidence summary, and confidence score.

2. **Environmental Context (Function / Tool Calling)**
   - `get_apims_ipu(lat, lng)` — nearest Malaysia DOE APIMS station, IPU reading, band, and PM2.5.
   - `estimate_heat_index(lat, lng, hourOfDay)` / `get_heat_index(...)` — tropical Rothfusz heat-index estimate (°C) and stress warning.
   - `find_cooling_spots(lat, lng, limit)` — nearest shaded parks, LRT/MRT/KTM concourses, public libraries, or malls.
   - `find_nearby_reports(lat, lng, radiusKm)` — proximity scan within 2 km to detect duplicate clusters in the same *taman*/*mukim*.

3. **Action & Routing Draft**
   - Generates a structured **SISPAA / Majlis** escalation dossier in both **Bahasa Melayu** and **English**: primary agency (e.g., JAS/DOE, MBPJ, DBKL, MBS, MBPP, MBJB, JPS), secondary agencies, channel, subject, summary, requested action, resident micro-intervention, and KKM/KPM health advisory.

4. **Guardrail & PII Verification**
   - Redacts Malaysian MyKad IC numbers (`YYMMDD-PB-####`), phone numbers, and emails.
   - Flags potentially hallucinated external agency ticket numbers and invalid/missing GPS coordinates.
   - Attaches duplicate cluster warnings before setting status to `ready_for_review` (or `needs_revision` if guardrails fail).

---

## 4. Core Views & Features

### Map & Feed (`/` — Live & Django)
- Interactive **Leaflet.js** map seeded with Malaysian zones: **Petaling Jaya**, **Cheras**, **Nilai**, **Seremban**, **Penang**, and **Johor Bahru**.
- Toggleable APIMS/IPU station markers and cooling-shelter pins.
- Filters by district, hazard category, and agent status, paired with a dense tabular incident feed.
- Reset demo data action (live preview) to restore initial seeded incidents.

### Report & Triage Workbench (`/reports/new/`)
- Upload a custom photo (JPG/PNG/WebP) or pick one of 4 bundled Malaysian documentary sample scenarios.
- Select a quick preset pin or click directly on the map to set GPS coordinates.
- Bilingual description input (BM / EN / Manglish).
- Live **Agent Trace Panel** showing each step, executed tool call arguments, latency, confidence score, and guardrail notes.

### Human-in-the-Loop Escalation Queue (`/queue/<id>/`)
- Side-by-side layout comparing original photo evidence, metadata, APIMS/heat context, cooling spots, and duplicate cluster links against editable BM/EN agency fields.
- Actions: **Approve Packet**, **Save Edits**, **Request Revision** (persisted server-side).
- Exports: **JSON**, **Markdown (`.md`)**, and **Printable Brief** (`window.print()`).

### Cool & Clean Commute Advisor (`/advisor/`)
- Compares two Malaysian route options and two departure windows (e.g., `08:30` vs `13:00`).
- Applies Malaysia DOE IPU band rules, **KPM school outdoor activity cutoffs (>100 IPU)**, and **KKM mask/hydration guidance**, plus nearby shaded rest stops.

---

## 5. Malaysia DOE IPU Band Reference

| IPU Range | Band | School / KPM & KKM Guidance |
| :--- | :--- | :--- |
| `0 – 50` | Good | Normal outdoor activities; no mask required. |
| `51 – 100` | Moderate | Monitor asthmatic students; optional KF94/surgical mask for sensitive groups. |
| `101 – 200` | Unhealthy | Suspend strenuous outdoor sports/assemblies; N95 advised outdoors; hydrate every 20–30 min. |
| `201 – 300` | Very Unhealthy | Consider school closure/remote learning; N95 mandatory outdoors; stay in filtered indoors. |
| `301+` | Hazardous | Emergency suspension of all outdoor operations; sealed indoor HEPA filtration. |

---

## 6. API Endpoints (Express Live Server)

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Health check and whether `GEMINI_API_KEY` is configured |
| `GET` | `/api/bootstrap` | Initial stations, cooling spots, reports, preset pins, and commute corridors |
| `GET` | `/api/reports` | List reports (optional `?district=`, `?category=`, `?status=`) |
| `GET` | `/api/reports/:id` | Single report detail and recorded agent runs |
| `PATCH` | `/api/reports/:id` | Update status, reviewer notes, and editable BM/EN draft fields |
| `POST` | `/api/triage/run` | Execute the 4-step Gemini triage workflow and persist report + trace |
| `POST` | `/api/advisor/compare` | Compare two commute routes and time windows with IPU/heat guidance |
| `POST` | `/api/demo/reset` | Restore seeded demo incident reports |

---

## 7. Django Data Models (`core/models.py`)

- `APIStationSnapshot` — APIMS station code, name, district, state, lat/lng, IPU, band, PM2.5, temperature, humidity, heat index, source (`fixture` / `live_apims`).
- `CoolingSpot` — park, transit station, library, mall, or covered walkway with coordinates, shade rating, and operating hours.
- `IncidentReport` — reference code (`TDM-2026-XXXX`), bilingual evidence, category, severity, status, GPS, optional photo, duplicate FK, JSON environmental context, and editable BM/EN SISPAA/Majlis draft fields.
- `AgentRun` — model name, overall confidence, guardrail pass/flags, PII redaction flag, duration.
- `AgentStepLog` — ordered trace rows with agent role, tool name/args/result, reasoning summary, confidence, and latency.

---

## 8. Repository Layout

```text
├── config/                     # Django settings, URLs, WSGI/ASGI
├── core/                       # Django models, migrations, views, admin, seed command, tests
│   ├── management/commands/
│   │   └── seed_malaysia_data.py
│   └── migrations/0001_initial.py
├── agents/                     # Python google-genai orchestrator, Pydantic schemas, tools
│   ├── orchestrator.py
│   ├── schemas.py
│   └── tools.py
├── services/                   # APIMS/IPU and weather/heat-index adapters + fixtures
├── templates/                  # Django HTML templates (dashboard, report_new, queue_detail, advisor)
├── static/css/teduhmy.css      # Django stylesheet
├── server/                     # Express backend modules (agent.ts, adapters.ts, fixtures.ts, store.ts)
├── server.ts                   # Express + Vite full-stack server entrypoint
├── src/                        # React 19 + Leaflet frontend for live preview
│   ├── App.tsx
│   ├── types.ts
│   ├── lib/labels.ts
│   ├── assets/images/          # Bundled Malaysian field report demo photos
│   └── components/
│       ├── MalaysiaMap.tsx
│       ├── MapFeedView.tsx
│       ├── ReportWorkbench.tsx
│       ├── EscalationQueueView.tsx
│       └── CommuteAdvisorView.tsx
├── manage.py
├── requirements.txt
├── .env.example
├── README.md
└── TEDUHMY_OVERVIEW.md
```

---

## 9. Environment Variables

Defined in `.env.example` (never commit real secrets):

- `GEMINI_API_KEY` — required for Gemini AI triage and commute advisor calls.
- `APP_URL` — hosting URL for the web preview.
- `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS` — optional Django settings.
- `APIMS_API_URL`, `MET_API_URL`, `MET_API_TOKEN` — optional live Malaysian environmental endpoints (deterministic fixtures are used automatically when unset).

---

## 10. Quick Start Commands

### Live Web Preview (Node.js)
```bash
npm install
npm run dev      # Starts Express + Vite on port 3000
npm run lint     # TypeScript type-check (tsc --noEmit)
npm run build    # Production Vite build
```

### Django 5.x Backend (Python 3.11+)
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

cp .env.example .env
# Add GEMINI_API_KEY to .env

python manage.py migrate
python manage.py seed_malaysia_data
python manage.py test core   # Offline unit tests with mocked tools
python manage.py runserver
```

---

## 11. Responsible Use & Demo Notes

- Bundled APIMS/IPU and weather readings are **deterministic Malaysian demo fixtures** until live agency API URLs are configured.
- Human review is required inside the Escalation Queue before exporting or submitting any complaint to external government portals.
- Personal contact details and MyKad IC patterns are automatically redacted by the verification guardrail.
