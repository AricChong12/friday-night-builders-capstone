"""Unit tests for TeduhAgentOrchestrator using mocked Gemini responses & tools (offline)."""
from types import SimpleNamespace
from unittest.mock import MagicMock

from django.test import SimpleTestCase

from agents.orchestrator import TeduhAgentOrchestrator, has_hallucinated_ticket, redact_malaysian_pii


class AgentGuardrailTests(SimpleTestCase):
    def test_redacts_malaysian_mykad_and_phone(self):
        cleaned, redacted = redact_malaysian_pii("Call Ali at 012-3456789 IC 900101-14-5678")
        self.assertTrue(redacted)
        self.assertIn("[REDACTED-PHONE]", cleaned)
        self.assertIn("[REDACTED-IC]", cleaned)
        self.assertNotIn("900101-14-5678", cleaned)

    def test_flags_hallucinated_external_ticket(self):
        self.assertTrue(has_hallucinated_ticket("Filed under SISPAA-2026-99999 already.", "TDM-2026-0101"))
        self.assertFalse(has_hallucinated_ticket("Draft reference TDM-2026-0101 only.", "TDM-2026-0101"))


class OrchestratorMockedFlowTests(SimpleTestCase):
    def test_four_step_pipeline_runs_offline_with_mocked_tools(self):
        mock_client = MagicMock()
        step1_json = (
            '{"title":"Open burning near Taman Semarak","category":"haze_open_burning",'
            '"severity":"high","language_detected":"Malay (BM)",'
            '"visual_evidence_summary":"Grey smoke near brush.","confidence":0.92,'
            '"duplicate_suspected":true}'
        )
        step3_json = (
            '{"primary_agency":"JAS Negeri Sembilan","secondary_agencies":["MBS"],'
            '"escalation_channel":"SISPAA","subject_bm":"Aduan pembakaran terbuka",'
            '"subject_en":"Open burning complaint","summary_bm":"Asap tebal.",'
            '"summary_en":"Heavy smoke reported.","requested_action_bm":"Siasat segera.",'
            '"requested_action_en":"Investigate urgently.","micro_intervention":"Stay indoors.",'
            '"health_advisory":"Wear N95 above IPU 100.","priority_tier":"P1"}'
        )

        mock_client.models.generate_content.side_effect = [
            SimpleNamespace(text=step1_json),
            SimpleNamespace(
                function_calls=[
                    SimpleNamespace(name="get_apims_ipu", args={"lat": 2.82, "lng": 101.81}),
                    SimpleNamespace(name="find_nearby_reports", args={"lat": 2.82, "lng": 101.81}),
                ]
            ),
            SimpleNamespace(text=step3_json),
        ]

        fake_tools = {
            "get_apims_ipu": lambda lat, lng: {"name": "Nilai", "ipu": 128, "band": "Unhealthy"},
            "get_heat_index": lambda lat, lng, hour_of_day=13: {"heat_index_c": 42.8},
            "find_cooling_spots": lambda lat, lng, limit=3: {"spots": [{"name": "AEON Nilai"}]},
            "find_nearby_reports": lambda lat, lng, radius_km=2.0: {"matches": [{"id": 1}]},
        }

        orchestrator = TeduhAgentOrchestrator(
            client=mock_client,
            model="gemini-2.5-flash",
            tool_dispatch=fake_tools,
        )
        result = orchestrator.run_triage(
            description="Asap tebal dekat Taman Semarak, call 012-9876543",
            lat=2.82,
            lng=101.81,
            district="Nilai",
            mukim_taman="Taman Semarak",
            state="Negeri Sembilan",
        )

        self.assertTrue(result.guardrail_passed)
        self.assertTrue(result.pii_redacted)
        self.assertEqual(result.triage.category, "haze_open_burning")
        self.assertEqual(result.environmental_context["station"]["ipu"], 128)
        self.assertGreaterEqual(len(result.steps), 4)
        self.assertTrue(any("duplicate" in f.lower() for f in result.guardrail_flags))
