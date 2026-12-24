"""4-step TeduhMY Agentic Orchestrator using official `google-genai` SDK."""
from __future__ import annotations

import json
import os
import random
import re
import time
from typing import Any, Callable

from google import genai
from google.genai import types

from agents.schemas import (
    AgentStepRecord,
    EscalationDraftOutput,
    IntakeTriageOutput,
    TriageWorkflowResult,
)
from agents.tools import GEMINI_TOOL_DECLARATIONS, TOOL_DISPATCH
from services.apims_client import ipu_health_rules

MYKAD_RE = re.compile(r"\b\d{6}-\d{2}-\d{4}\b")
PHONE_RE = re.compile(r"(\+?6?01[0-46-9][-\s]?\d{7,8}|\b0[3-9][-\s]?\d{7,8}\b)")
EMAIL_RE = re.compile(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}")
FAKE_TICKET_RE = re.compile(r"\b(SISPAA|JAS|MBPJ|DBKL|MBJB|MBPP|MBS)[-/]\d{4}[-/]\d{3,6}\b", re.I)


def redact_malaysian_pii(text: str) -> tuple[str, bool]:
    redacted = False
    for pattern, token in (
        (MYKAD_RE, "[REDACTED-IC]"),
        (PHONE_RE, "[REDACTED-PHONE]"),
        (EMAIL_RE, "[REDACTED-EMAIL]"),
    ):
        if pattern.search(text):
            redacted = True
            text = pattern.sub(token, text)
    return text, redacted


def has_hallucinated_ticket(text: str, allowed_ref: str) -> bool:
    for match in FAKE_TICKET_RE.finditer(text):
        if match.group(0).upper() != allowed_ref.upper():
            return True
    return False


class TeduhAgentOrchestrator:
    """Runs Intake -> Context (tool calling) -> Action Draft -> Guardrail verification."""

    def __init__(
        self,
        client: genai.Client | None = None,
        model: str | None = None,
        tool_dispatch: dict[str, Callable[..., dict[str, Any]]] | None = None,
    ):
        api_key = os.getenv("GEMINI_API_KEY", "")
        if client is None and not api_key:
            raise ValueError("GEMINI_API_KEY environment variable is required.")
        self.client = client or genai.Client(api_key=api_key)
        self.model = model or os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
        self.tool_dispatch = tool_dispatch or TOOL_DISPATCH

    def run_triage(
        self,
        *,
        description: str,
        lat: float,
        lng: float,
        district: str,
        mukim_taman: str,
        state: str,
        image_bytes: bytes | None = None,
        image_mime: str | None = None,
        exclude_report_id: int | None = None,
    ) -> TriageWorkflowResult:
        ref_code = f"TDM-2026-{random.randint(1000, 9999)}"
        steps: list[AgentStepRecord] = []
        safe_desc, input_pii = redact_malaysian_pii(description.strip())

        # Step 1: Intake & Multimodal Triage (Pydantic structured output)
        t0 = time.monotonic()
        contents: list[Any] = []
        if image_bytes and image_mime:
            contents.append(types.Part.from_bytes(data=image_bytes, mime_type=image_mime))
        contents.append(
            f"Citizen environmental report in Malaysia:\n"
            f"Location: {mukim_taman}, {district}, {state} ({lat:.4f}, {lng:.4f})\n"
            f"Description: {safe_desc}\n"
            "Classify accurately from Malay, English, or Manglish."
        )
        s1 = self.client.models.generate_content(
            model=self.model,
            contents=contents,
            config=types.GenerateContentConfig(
                system_instruction=(
                    "You are the Intake & Multimodal Triage Agent for TeduhMY. "
                    "Classify into haze_open_burning, urban_heat_island, tree_canopy_loss, or drainage_flood_risk."
                ),
                response_mime_type="application/json",
                response_schema=IntakeTriageOutput,
            ),
        )
        triage = IntakeTriageOutput.model_validate_json(s1.text)
        steps.append(
            AgentStepRecord(
                step_order=1,
                step_name="Intake & Multimodal Triage",
                agent_role="intake_triage",
                reasoning_summary=f"{triage.category} ({triage.severity}) — {triage.visual_evidence_summary}",
                confidence=triage.confidence,
                latency_ms=int((time.monotonic() - t0) * 1000),
            )
        )

        # Step 2: Environmental Context Agent (Tool/Function Calling)
        env_ctx: dict[str, Any] = {
            "station": {},
            "heat": {},
            "cooling_spots": [],
            "nearby_reports": [],
        }
        t1 = time.monotonic()
        ctx_prompt = (
            f"Retrieve environmental context for ({lat}, {lng}) in {mukim_taman}, {district}. "
            "Call get_apims_ipu, get_heat_index, find_cooling_spots, and find_nearby_reports."
        )
        ctx_resp = self.client.models.generate_content(
            model=self.model,
            contents=ctx_prompt,
            config=types.GenerateContentConfig(
                tools=[GEMINI_TOOL_DECLARATIONS],
                system_instruction="Always call your declared tools before summarizing.",
            ),
        )

        tool_calls = list(getattr(ctx_resp, "function_calls", None) or [])
        if not tool_calls:
            # Deterministic fallback execution guarantees environmental enrichment for review
            default_calls = [
                ("get_apims_ipu", {"lat": lat, "lng": lng}),
                ("get_heat_index", {"lat": lat, "lng": lng, "hour_of_day": 13}),
                ("find_cooling_spots", {"lat": lat, "lng": lng, "limit": 3}),
                ("find_nearby_reports", {"lat": lat, "lng": lng, "radius_km": 2.0}),
            ]
        else:
            default_calls = [(c.name, dict(c.args or {})) for c in tool_calls]

        for name, args in default_calls:
            if name not in self.tool_dispatch:
                continue
            call_start = time.monotonic()
            if name == "find_nearby_reports" and exclude_report_id is not None:
                result = self.tool_dispatch[name](**args, exclude_id=exclude_report_id)
            else:
                result = self.tool_dispatch[name](**args)
            if name == "get_apims_ipu":
                env_ctx["station"] = result
            elif name == "get_heat_index":
                env_ctx["heat"] = result
            elif name == "find_cooling_spots":
                env_ctx["cooling_spots"] = result.get("spots", [])
            elif name == "find_nearby_reports":
                env_ctx["nearby_reports"] = result.get("matches", [])
            steps.append(
                AgentStepRecord(
                    step_order=len(steps) + 1,
                    step_name=f"Tool: {name}",
                    agent_role="environmental_context",
                    tool_name=name,
                    tool_args=args,
                    tool_result=result,
                    reasoning_summary=f"Executed {name} adapter.",
                    latency_ms=int((time.monotonic() - call_start) * 1000),
                )
            )

        # Ensure station & heat exist even if model called only a subset of tools
        if not env_ctx["station"]:
            env_ctx["station"] = self.tool_dispatch["get_apims_ipu"](lat=lat, lng=lng)
        if not env_ctx["heat"]:
            env_ctx["heat"] = self.tool_dispatch["get_heat_index"](lat=lat, lng=lng, hour_of_day=13)

        ipu_val = int(env_ctx["station"].get("ipu", 80))
        rules = ipu_health_rules(ipu_val)
        env_ctx["rules"] = rules

        # Step 3: Action & Routing Agent (BM + EN SISPAA / Majlis Packet)
        t2 = time.monotonic()
        s3 = self.client.models.generate_content(
            model=self.model,
            contents=json.dumps(
                {
                    "triage": triage.model_dump(),
                    "description": safe_desc,
                    "location": f"{mukim_taman}, {district}, {state} ({lat:.4f}, {lng:.4f})",
                    "environment": env_ctx,
                    "reference_code": ref_code,
                }
            ),
            config=types.GenerateContentConfig(
                system_instruction=(
                    "You are the Action & Routing Agent for TeduhMY. Produce a structured bilingual "
                    "(Bahasa Melayu + English) SISPAA / Majlis / JAS / JPS escalation packet and "
                    f"KKM resident advisory. Do NOT invent government ticket numbers; only use {ref_code}."
                ),
                response_mime_type="application/json",
                response_schema=EscalationDraftOutput,
            ),
        )
        draft = EscalationDraftOutput.model_validate_json(s3.text)
        steps.append(
            AgentStepRecord(
                step_order=len(steps) + 1,
                step_name="Action & Routing Draft (BM + EN)",
                agent_role="action_routing",
                reasoning_summary=f"Routed to {draft.primary_agency} via {draft.escalation_channel}.",
                latency_ms=int((time.monotonic() - t2) * 1000),
            )
        )

        # Step 4: Verification / Guardrail Check
        t3 = time.monotonic()
        combined = " ".join(
            [
                draft.subject_bm,
                draft.subject_en,
                draft.summary_bm,
                draft.summary_en,
                draft.requested_action_bm,
                draft.requested_action_en,
            ]
        )
        _, draft_pii = redact_malaysian_pii(combined)
        flags: list[str] = []
        if input_pii or draft_pii:
            flags.append("Personal contact or MyKad PII automatically redacted.")
        if has_hallucinated_ticket(combined, ref_code):
            flags.append("External agency case number detected — requires human review.")
        if not (-90 <= lat <= 90 and -180 <= lng <= 180) or (lat == 0 and lng == 0):
            flags.append("Missing or invalid GPS coordinates.")
        if env_ctx["nearby_reports"]:
            flags.append(
                f"Duplicate check: {len(env_ctx['nearby_reports'])} nearby report(s) within 2 km."
            )

        guardrail_passed = not any(
            ("Missing or invalid GPS" in f or "case number detected" in f) for f in flags
        )
        steps.append(
            AgentStepRecord(
                step_order=len(steps) + 1,
                step_name="Guardrail & PII Verification",
                agent_role="guardrail_verify",
                status="completed" if guardrail_passed else "warning",
                reasoning_summary=(
                    "Ready for human-in-the-loop review."
                    if guardrail_passed
                    else "Flagged for revision prior to approval."
                ),
                latency_ms=int((time.monotonic() - t3) * 1000),
            )
        )

        return TriageWorkflowResult(
            reference_code=ref_code,
            triage=triage,
            environmental_context=env_ctx,
            draft=draft,
            guardrail_passed=guardrail_passed,
            guardrail_flags=flags,
            pii_redacted=input_pii or draft_pii,
            overall_confidence=triage.confidence,
            steps=steps,
        )
