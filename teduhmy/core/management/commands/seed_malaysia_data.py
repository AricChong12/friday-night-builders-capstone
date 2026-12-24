"""Seed realistic Malaysian APIMS stations, cooling spots, and incident reports."""
from django.core.management.base import BaseCommand

from core.models import APIStationSnapshot, CoolingSpot, IncidentReport
from services.apims_client import FIXTURE_STATIONS, classify_ipu_band


class Command(BaseCommand):
    help = "Seeds realistic Malaysian microclimate stations, cooling spots, and sample incidents."

    def handle(self, *args, **options):
        for s in FIXTURE_STATIONS:
            APIStationSnapshot.objects.update_or_create(
                station_code=s["station_code"],
                defaults={
                    "name": s["name"],
                    "district": s["district"],
                    "state": s["state"],
                    "lat": s["lat"],
                    "lng": s["lng"],
                    "ipu": s["ipu"],
                    "band": classify_ipu_band(s["ipu"]),
                    "pm25": s["pm25"],
                    "temp_c": 34.5,
                    "humidity_pct": 66,
                    "heat_index_c": 41.5,
                    "source": "fixture",
                },
            )

        spots = [
            ("Taman Jaya Lake Park", "park", "Petaling Jaya", "Selangor", 3.1045, 101.6487, "Dense rain-tree canopy", "06:00 – 22:00"),
            ("LRT Taman Jaya Concourse", "lrt_ktm", "Petaling Jaya", "Selangor", 3.1039, 101.6452, "Covered transit concourse", "06:00 – 23:30"),
            ("Perpustakaan MBPJ", "library", "Petaling Jaya", "Selangor", 3.0998, 101.6428, "Air-conditioned shelter", "09:00 – 17:00"),
            ("Taman Tasik Permaisuri", "park", "Cheras", "Kuala Lumpur", 3.0993, 101.7204, "Lakeside tree canopy", "06:00 – 21:00"),
            ("AEON Mall Nilai Concourse", "mall", "Nilai", "Negeri Sembilan", 2.8266, 101.7975, "Air-conditioned concourse", "10:00 – 22:00"),
            ("Taman Tasik Seremban", "park", "Seremban", "Negeri Sembilan", 2.7196, 101.9461, "Old-growth shade canopy", "06:00 – 21:30"),
            ("Komtar Air-Conditioned Walk", "mall", "Penang", "Pulau Pinang", 5.4146, 100.3296, "Indoor transit arcade", "08:00 – 21:00"),
            ("Hutan Bandar MBJB", "park", "Johor Bahru", "Johor", 1.4825, 103.7484, "Urban forest park", "06:30 – 20:00"),
        ]
        for name, stype, district, state, lat, lng, rating, hours in spots:
            CoolingSpot.objects.get_or_create(
                name=name,
                district=district,
                defaults={
                    "spot_type": stype,
                    "state": state,
                    "lat": lat,
                    "lng": lng,
                    "shade_rating": rating,
                    "operating_hours": hours,
                },
            )

        reports = [
            {
                "reference_code": "TDM-2026-0101",
                "title": "Open burning behind Taman Semarak flats",
                "description": "Asap tebal sejak pukul 8 pagi dekat kebun kelapa sawit Taman Semarak, Nilai.",
                "language_detected": "Malay (BM)",
                "category": "haze_open_burning",
                "severity": "high",
                "status": "ready_for_review",
                "district": "Nilai",
                "mukim_taman": "Taman Semarak, Nilai",
                "state": "Negeri Sembilan",
                "lat": 2.8195,
                "lng": 101.8068,
                "confidence": 0.94,
                "primary_agency": "Jabatan Alam Sekitar (JAS / DOE) Negeri Sembilan",
                "escalation_channel": "SISPAA / e-Aduan JAS",
                "subject_bm": "Aduan Pembakaran Terbuka di Taman Semarak, Nilai (IPU 128)",
                "subject_en": "Open Burning Complaint at Taman Semarak, Nilai (API 128)",
                "summary_bm": "Asap tebal direkodkan berhampiran kawasan perumahan ketika IPU berada pada paras Tidak Sihat.",
                "summary_en": "Heavy smoke recorded near residential blocks while Nilai APIMS reads Unhealthy (API 128).",
            },
            {
                "reference_code": "TDM-2026-0102",
                "title": "Unshaded concrete bus stop along Jalan Templer",
                "description": "Bus stop got zero shade after midday, waiting bench very hot while waiting for RapidKL.",
                "language_detected": "English / Manglish",
                "category": "urban_heat_island",
                "severity": "moderate",
                "status": "ready_for_review",
                "district": "Petaling Jaya",
                "mukim_taman": "Seksyen 2, Petaling Jaya",
                "state": "Selangor",
                "lat": 3.0958,
                "lng": 101.6472,
                "confidence": 0.89,
                "primary_agency": "Majlis Bandaraya Petaling Jaya (MBPJ)",
                "escalation_channel": "MBPJ e-Aduan / SISPAA",
                "subject_bm": "Cadangan Teduhan Hentian Bas Jalan Templer",
                "subject_en": "Bus Stop Shading Retrofit — Jalan Templer, PJ",
                "summary_bm": "Hentian bas tanpa teduhan mengalami radiasi haba tinggi pada tengah hari.",
                "summary_en": "Roadside concrete bus stop experiences severe midday radiant heat exposure.",
            },
            {
                "reference_code": "TDM-2026-0104",
                "title": "Blocked monsoon drain in Taman Connaught",
                "description": "Longkang besar tersumbat dengan daun dan lumpur, air bertakung 3 hari.",
                "language_detected": "Malay (BM)",
                "category": "drainage_flood_risk",
                "severity": "high",
                "status": "ready_for_review",
                "district": "Cheras",
                "mukim_taman": "Taman Connaught, Cheras",
                "state": "Kuala Lumpur",
                "lat": 3.0812,
                "lng": 101.7375,
                "confidence": 0.93,
                "primary_agency": "DBKL — Jabatan Kejuruteraan Awam & Saliran",
                "escalation_channel": "ADU@KL / SISPAA",
                "subject_bm": "Aduan Longkang Monsun Tersumbat — Taman Connaught",
                "subject_en": "Blocked Monsoon Drain & Flood Risk — Taman Connaught, Cheras",
                "summary_bm": "Saliran monsun utama tersumbat dengan risiko banjir kilat.",
                "summary_en": "Primary monsoon drain obstructed with elevated afternoon flash-flood risk.",
            },
        ]
        for r in reports:
            IncidentReport.objects.update_or_create(reference_code=r["reference_code"], defaults=r)

        self.stdout.write(self.style.SUCCESS("Seeded Malaysian APIMS stations, cooling spots, and reports."))
