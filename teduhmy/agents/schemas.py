"""Pydantic schemas for structured google-genai outputs across TeduhMY agents."""
from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field

HazardCategory = Literal[
    "haze_open_burning",
    "urban_heat_island",
    "tree_canopy_loss",
    "drainage_flood_risk",
]
SeverityLevel = Literal["low", "moderate", "high", "critical"]


class IntakeTriageOutput(BaseModel):
    title: str = Field(..., description="Concise factual English headline (max 10 words).")
    category: HazardCategory
    severity: SeverityLevel
    language_detected: str
    visual_evidence_summary: str
    confidence: float = Field(..., ge=0.0, le=1.0)
    duplicate_suspected: bool = False


class EscalationDraftOutput(BaseModel):
    primary_agency: str
    secondary_agencies: list[str]
    escalation_channel: str
    subject_bm: str
    subject_en: str
    summary_bm: str
    summary_en: str
    requested_action_bm: str
    requested_action_en: str
    micro_intervention: str
    health_advisory: str
    priority_tier: str


class AgentStepRecord(BaseModel):
    step_order: int
    step_name: str
    agent_role: str
    status: str = "completed"
    tool_name: str | None = None
    tool_args: dict | None = None
    tool_result: dict | None = None
    reasoning_summary: str
    confidence: float | None = None
    latency_ms: int = 0


class TriageWorkflowResult(BaseModel):
    reference_code: str
    triage: IntakeTriageOutput
    environmental_context: dict
    draft: EscalationDraftOutput
    guardrail_passed: bool
    guardrail_flags: list[str]
    pii_redacted: bool
    overall_confidence: float
    steps: list[AgentStepRecord]
