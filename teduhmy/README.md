# TeduhMY — Civic Microclimate & Canopy Co-Pilot

Built for **Friday Night Buildin'** (Air, heat, and green space lane — Malaysia).

TeduhMY transforms raw Malaysian citizen reports (open burning, heat-exposed bus stops, felled shade trees, blocked monsoon drains) in Bahasa Melayu, English, or Manglish into structured, verified **SISPAA / Majlis** escalation packets backed by DOE APIMS/IPU readings, tropical heat-index estimates, nearby cooling shelters, and duplicate clustering.

## Two Runnable Surfaces in This Repository

1. **Django 5.x + `google-genai` Python Application** (`config/`, `core/`, `agents/`, `services/`, `templates/`, `static/`, `manage.py`, `requirements.txt`).
2. **Interactive Live Preview** (React + Leaflet + Express + `@google/genai` in `src/` and `server.ts`) running the same four-step agentic workflow and Malaysian fixtures.

## Django Setup & Run Commands

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

cp .env.example .env
# Set GEMINI_API_KEY in .env

python manage.py migrate
python manage.py seed_malaysia_data
python manage.py runserver
```

Open `http://127.0.0.1:8000/`:
- `/` — Interactive Malaysia Microclimate Map & Incident Feed (Leaflet.js)
- `/reports/new/` — Report & Triage Workbench with step-by-step Agent Trace Panel
- `/queue/<id>/` — Human-in-the-Loop Escalation Queue (edit BM/EN draft, approve, export JSON / Markdown / Printable Brief)
- `/advisor/` — Cool & Clean Commute Advisor (IPU band rules, KPM >100 IPU outdoor cutoff, KKM guidance)

## Running Unit Tests (Offline, Mocked Tools)

```bash
python manage.py test core
```

## Project Layout

```text
config/                 Django settings, URL routing, WSGI/ASGI
core/                   Models, migrations, views, HTMX/JSON endpoints, seed command, tests
agents/                 google-genai 4-step orchestrator, Pydantic schemas, tool declarations
services/               APIMS/IPU and MetMalaysia/heat-index adapters with offline fixtures
templates/              Django templates (base, dashboard, report workbench, queue, advisor)
static/                 Civic stylesheet assets
```

## Database Notes

SQLite is configured by default for instant local runs. All spatial fields (`lat`, `lng`) and normalized models (`IncidentReport`, `AgentRun`, `AgentStepLog`, `CoolingSpot`, `APIStationSnapshot`) are structured to migrate cleanly to PostgreSQL/PostGIS.
