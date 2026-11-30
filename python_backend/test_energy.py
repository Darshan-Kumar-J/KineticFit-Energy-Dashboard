from __future__ import annotations

import json
import tempfile
import threading
import unittest
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

from python_backend.auth import (
    hash_passcode,
    sign_admin_token,
    verify_admin_token,
    verify_passcode_hash,
)
from python_backend.energy import (
    WORKOUT_HOURLY_SPECS,
    aggregate_monthly_kwh_yield,
    build_analytics_csv,
    calculate_co2_offset_kg,
    calculate_cost_saved,
    calculate_energy_flow,
    calculate_homes_powered_hours,
    calculate_per_hour_yield,
    calculate_trees_equivalent,
    classify_power_tier,
    evaluate_member_badges,
    format_duration_mmss,
)
from python_backend.stdlib_server import KineticRequestHandler
from python_backend.store import KineticStore


class TestEnergyDomain(unittest.TestCase):
    def test_classify_power_tier(self) -> None:
        self.assertEqual(classify_power_tier(185, True, "active"), "high")
        self.assertEqual(classify_power_tier(100, True, "active"), "medium")
        self.assertEqual(classify_power_tier(50, True, "active"), "medium")
        self.assertEqual(classify_power_tier(24, True, "idle"), "low")
        self.assertEqual(classify_power_tier(240, False, "active"), "offline")
        self.assertEqual(classify_power_tier(240, True, "maintenance"), "offline")

    def test_environmental_impact_calculations(self) -> None:
        self.assertEqual(calculate_co2_offset_kg(100, 0.82), 82)
        self.assertEqual(calculate_trees_equivalent(42), 2)
        self.assertEqual(calculate_homes_powered_hours(12.5), 10)
        self.assertEqual(calculate_cost_saved(50, 8.5), 425)
        self.assertEqual(calculate_co2_offset_kg(-5), 0)
        self.assertEqual(calculate_trees_equivalent(0), 0)

    def test_calculate_energy_flow(self) -> None:
        flow_building = calculate_energy_flow(
            [
                {"watts": 400, "isActive": True, "status": "active"},
                {"watts": 600, "isActive": True, "status": "active"},
                {"watts": 250, "isActive": False, "status": "idle"},
            ],
            "building",
            75,
        )
        self.assertEqual(flow_building["rawMachinesWatts"], 1000)
        self.assertEqual(flow_building["dcBusWatts"], 975)
        self.assertEqual(flow_building["dcBusLossWatts"], 25)
        self.assertEqual(flow_building["gridStatusLabel"], "Feeding to Building")
        self.assertGreater(flow_building["buildingGridWatts"], flow_building["batteryChargeWatts"])

        flow_battery = calculate_energy_flow(
            [{"watts": 1000, "isActive": True, "status": "active"}],
            "auto",
            30,
        )
        self.assertEqual(flow_battery["gridStatusLabel"], "Charging Battery Bank")
        self.assertGreater(flow_battery["batteryChargeWatts"], flow_battery["buildingGridWatts"])

    def test_evaluate_member_badges(self) -> None:
        badges = evaluate_member_badges(
            all_time_kwh=124.5,
            personal_best_watts=540,
            streak_days=9,
            sessions_completed=54,
            weekly_rank=3,
        )
        self.assertEqual(
            badges,
            ["power_user", "high_voltage", "on_fire", "eco_warrior", "iron_generator"],
        )
        self.assertEqual(evaluate_member_badges(12, 280, 2, 8, 15), [])

    def test_format_and_csv_export(self) -> None:
        self.assertEqual(format_duration_mmss(125), "02:05")
        self.assertEqual(format_duration_mmss(0), "00:00")
        csv_text = build_analytics_csv(
            [
                {
                    "date": "2026-11-30",
                    "totalKwh": 42.5,
                    "co2OffsetKg": 34.85,
                    "treesEquivalent": 1.7,
                    "costSaved": 361.25,
                    "peakKw": 3.4,
                    "peakTime": "18:30",
                }
            ],
            "INR",
        )
        self.assertIn("Date,Total_kWh,CO2_Offset_kg,Trees_Equivalent,Cost_Saved_INR,Peak_kW,Peak_Time", csv_text)
        self.assertIn("2026-11-30,42.50,34.85,1.7,361.25,3.40,18:30", csv_text)

    def test_per_hour_yield_and_specs(self) -> None:
        bike_yield = calculate_per_hour_yield(120, 1800)
        self.assertEqual(bike_yield["whPerHour"], 240.0)
        self.assertEqual(bike_yield["kwhPerHour"], 0.24)
        self.assertEqual(calculate_per_hour_yield(0, 1800)["whPerHour"], 0.0)
        self.assertEqual(WORKOUT_HOURLY_SPECS["bike"].avgWhPerHour, 240)
        self.assertEqual(WORKOUT_HOURLY_SPECS["rower"].avgKwhPerHour, 0.215)

    def test_aggregate_monthly_kwh_yield(self) -> None:
        monthly = aggregate_monthly_kwh_yield(
            [
                {
                    "date": "2026-10-30",
                    "totalKwh": 40,
                    "co2OffsetKg": 32.8,
                    "treesEquivalent": 1.6,
                    "costSaved": 7.2,
                    "peakKw": 2.5,
                    "peakTime": "18:00",
                },
                {
                    "date": "2026-10-31",
                    "totalKwh": 50,
                    "co2OffsetKg": 41.0,
                    "treesEquivalent": 2.0,
                    "costSaved": 9.0,
                    "peakKw": 2.8,
                    "peakTime": "18:15",
                },
                {
                    "date": "2026-11-01",
                    "totalKwh": 62.5,
                    "co2OffsetKg": 51.25,
                    "treesEquivalent": 2.4,
                    "costSaved": 11.25,
                    "peakKw": 3.1,
                    "peakTime": "07:45",
                },
            ]
        )
        self.assertEqual(len(monthly), 2)
        self.assertEqual(monthly[0]["monthKey"], "2026-10")
        self.assertEqual(monthly[0]["label"], "Oct 2026")
        self.assertEqual(monthly[0]["totalKwh"], 90.0)
        self.assertEqual(monthly[0]["avgDailyKwh"], 45.0)
        self.assertEqual(monthly[1]["monthKey"], "2026-11")
        self.assertEqual(monthly[1]["totalKwh"], 62.5)


class TestAuthAndStore(unittest.TestCase):
    def test_scrypt_passcode_and_hmac_token(self) -> None:
        hashed = hash_passcode("kinetic-secret-99")
        self.assertTrue(verify_passcode_hash("kinetic-secret-99", hashed))
        self.assertFalse(verify_passcode_hash("wrong-passcode", hashed))

        token = sign_admin_token("facility-admin")
        verified = verify_admin_token(token)
        self.assertIsNotNone(verified)
        self.assertEqual(verified["role"], "admin")
        self.assertIsNone(verify_admin_token(token + "tamper"))

    def test_isolated_store_tick_and_queries(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            state_path = Path(tmpdir) / "state.json"
            store = KineticStore(state_file=state_path)
            snapshot = store.get_public_snapshot()
            self.assertEqual(snapshot["totalMachinesCount"], 14)
            self.assertGreater(snapshot["monthlyYield"]["currentMonthKwh"], 1000)
            self.assertGreaterEqual(
                snapshot["monthlyYield"]["projectedMonthKwh"],
                snapshot["monthlyYield"]["currentMonthKwh"],
            )
            tick = store.tick_telemetry()
            self.assertGreater(tick["totalCurrentKw"], 0)
            logs = store.get_workout_logs()
            self.assertTrue(any(log["isLive"] for log in logs))
            self.assertTrue(any(not log["isLive"] for log in logs))

    def test_stdlib_http_server_routes(self) -> None:
        httpd = ThreadingHTTPServer(("127.0.0.1", 0), KineticRequestHandler)
        port = httpd.server_address[1]
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health") as resp:
                self.assertEqual(resp.status, 200)
                health = json.loads(resp.read().decode("utf-8"))
                self.assertEqual(health["status"], "ok")
                self.assertEqual(health["runtime"], "python-stdlib")

            with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/workouts?type=bike") as resp:
                self.assertEqual(resp.status, 200)
                workouts = json.loads(resp.read().decode("utf-8"))["workouts"]
                self.assertGreater(len(workouts), 0)
                self.assertTrue(all(w["workoutType"] == "bike" for w in workouts))
        finally:
            httpd.shutdown()
            httpd.server_close()


if __name__ == "__main__":
    unittest.main()
