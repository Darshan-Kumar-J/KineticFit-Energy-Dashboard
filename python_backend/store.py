from __future__ import annotations

import json
import math
import os
import threading
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from .energy import (
    aggregate_monthly_kwh_yield,
    calculate_co2_offset_kg,
    calculate_cost_saved,
    calculate_energy_flow,
    calculate_per_hour_yield,
    calculate_trees_equivalent,
    evaluate_member_badges,
)

DATA_DIR = Path.cwd() / "data"
STATE_FILE = DATA_DIR / "kineticfit-state.json"


def _create_seed_daily_impact(settings: dict[str, Any]) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    base_date = datetime(2026, 11, 30, 12, 0, 0, tzinfo=timezone.utc)
    for i in range(364, 0, -1):
        d = base_date - timedelta(days=i)
        iso = d.strftime("%Y-%m-%d")
        # Python weekday(): Mon=0 .. Sun=6; JS getUTCDay(): Sun=0, Sat=6
        is_weekend = d.weekday() in (5, 6)
        weekend_factor = 1.18 if is_weekend else 1.0
        wave = math.sin(i * 0.23) * 8.0 + math.cos(i * 0.07) * 6.0
        total_kwh = round(max(24.0, (46.0 + wave) * weekend_factor), 2)
        co2_offset_kg = calculate_co2_offset_kg(total_kwh, settings["emissionFactorKgPerKwh"])
        trees_equivalent = calculate_trees_equivalent(co2_offset_kg)
        cost_saved = calculate_cost_saved(total_kwh, settings["tariffRate"])
        peak_kw = round(2.6 + ((i % 9) * 0.14) + (0.3 if is_weekend else 0.0), 2)
        peak_hour = 17 + (i % 3)
        rows.append(
            {
                "date": iso,
                "totalKwh": total_kwh,
                "co2OffsetKg": co2_offset_kg,
                "treesEquivalent": trees_equivalent,
                "costSaved": cost_saved,
                "peakKw": peak_kw,
                "peakTime": f"{peak_hour:02d}:{(i * 11) % 60:02d}",
            }
        )
    return rows


def _create_seed_heatmap() -> list[list[float]]:
    matrix: list[list[float]] = []
    for day in range(7):
        hours: list[float] = []
        is_weekend = day >= 5
        for hr in range(24):
            kwh = 0.08
            if 5 <= hr <= 9:
                kwh = 2.4 + (hr - 5) * 0.45 if is_weekend else 3.4 + math.sin(hr - 5) * 1.1
            elif 10 <= hr <= 15:
                kwh = 2.9 if is_weekend else 1.65 + (hr % 3) * 0.25
            elif 16 <= hr <= 20:
                kwh = 3.1 if is_weekend else 4.2 + math.cos(hr - 18) * 0.85
            elif 21 <= hr <= 22:
                kwh = 1.2
            hours.append(round(kwh + ((day + hr) % 4) * 0.12, 2))
        matrix.append(hours)
    return matrix


def _make_sessions(base_watts: float, seed_label: str) -> list[dict[str, Any]]:
    return [
        {
            "id": str(uuid.uuid4()),
            "startedAt": "2026-11-30T06:15:00Z",
            "durationSec": 2140,
            "totalWh": round((base_watts * 2140) / 3600),
            "avgWatts": base_watts,
            "peakWatts": round(base_watts * 1.48),
            "efficiencyPct": 92.4,
            "memberLabel": seed_label,
        },
        {
            "id": str(uuid.uuid4()),
            "startedAt": "2026-11-29T18:10:00Z",
            "durationSec": 2700,
            "totalWh": round((base_watts * 0.94 * 2700) / 3600),
            "avgWatts": round(base_watts * 0.94),
            "peakWatts": round(base_watts * 1.38),
            "efficiencyPct": 91.8,
            "memberLabel": "Rohan M.",
        },
        {
            "id": str(uuid.uuid4()),
            "startedAt": "2026-11-28T07:45:00Z",
            "durationSec": 1850,
            "totalWh": round((base_watts * 1.05 * 1850) / 3600),
            "avgWatts": round(base_watts * 1.05),
            "peakWatts": round(base_watts * 1.52),
            "efficiencyPct": 93.1,
            "memberLabel": "Maya K.",
        },
        {
            "id": str(uuid.uuid4()),
            "startedAt": "2026-11-27T17:30:00Z",
            "durationSec": 2400,
            "totalWh": round((base_watts * 0.89 * 2400) / 3600),
            "avgWatts": round(base_watts * 0.89),
            "peakWatts": round(base_watts * 1.31),
            "efficiencyPct": 90.6,
            "memberLabel": "Elena R.",
        },
    ]


def _create_seed_machines() -> list[dict[str, Any]]:
    return [
        {
            "id": "tm-01",
            "name": "Strider Pro TM-01",
            "type": "treadmill",
            "floorZone": "cardio",
            "ratedMaxWatts": 380,
            "installationDate": "2025-03-14",
            "lastMaintenance": "2026-10-18",
            "nextMaintenance": "2027-01-18",
            "isActive": True,
            "status": "active",
            "mqttTopic": "gym/floor1/treadmill/001",
            "calibrationFactor": 1.0,
            "coords": {"x": 140, "y": 120},
            "currentUser": "Ananya Sharma",
            "watts": 184,
            "voltage": 48.2,
            "current": 3.82,
            "frequency": 50.0,
            "powerFactor": 0.97,
            "efficiencyPct": 92.6,
            "sessionDurationSec": 1420,
            "sessionWh": 71.4,
            "history10s": [172, 176, 180, 179, 185, 188, 182, 186, 183, 184],
            "historicalSessions": _make_sessions(178, "Ananya S."),
            "tips": [
                {
                    "id": "tip-1",
                    "author": "Ananya Sharma",
                    "text": "Maintaining a 4% incline at 9.5 km/h keeps output steady above 180W.",
                    "createdAt": "2026-11-24T09:15:00Z",
                }
            ],
        },
        {
            "id": "tm-02",
            "name": "Strider Pro TM-02",
            "type": "treadmill",
            "floorZone": "cardio",
            "ratedMaxWatts": 380,
            "installationDate": "2025-03-14",
            "lastMaintenance": "2026-10-18",
            "nextMaintenance": "2027-01-18",
            "isActive": True,
            "status": "active",
            "mqttTopic": "gym/floor1/treadmill/002",
            "calibrationFactor": 1.0,
            "coords": {"x": 250, "y": 120},
            "currentUser": "Vikram Nair",
            "watts": 142,
            "voltage": 47.9,
            "current": 2.96,
            "frequency": 50.0,
            "powerFactor": 0.96,
            "efficiencyPct": 91.4,
            "sessionDurationSec": 980,
            "sessionWh": 38.2,
            "history10s": [135, 138, 141, 144, 140, 143, 145, 141, 140, 142],
            "historicalSessions": _make_sessions(145, "Vikram N."),
            "tips": [],
        },
        {
            "id": "tm-03",
            "name": "Strider Pro TM-03",
            "type": "treadmill",
            "floorZone": "cardio",
            "ratedMaxWatts": 380,
            "installationDate": "2025-04-02",
            "lastMaintenance": "2026-11-02",
            "nextMaintenance": "2027-02-02",
            "isActive": True,
            "status": "idle",
            "mqttTopic": "gym/floor1/treadmill/003",
            "calibrationFactor": 1.0,
            "coords": {"x": 360, "y": 120},
            "currentUser": None,
            "watts": 12,
            "voltage": 48.0,
            "current": 0.25,
            "frequency": 50.0,
            "powerFactor": 0.91,
            "efficiencyPct": 88.2,
            "sessionDurationSec": 0,
            "sessionWh": 0,
            "history10s": [12, 11, 12, 13, 12, 12, 11, 12, 12, 12],
            "historicalSessions": _make_sessions(152, "Priya T."),
            "tips": [],
        },
        {
            "id": "tm-04",
            "name": "Strider Pro TM-04",
            "type": "treadmill",
            "floorZone": "cardio",
            "ratedMaxWatts": 380,
            "installationDate": "2025-04-02",
            "lastMaintenance": "2026-09-12",
            "nextMaintenance": "2026-12-12",
            "isActive": False,
            "status": "maintenance",
            "mqttTopic": "gym/floor1/treadmill/004",
            "calibrationFactor": 0.98,
            "coords": {"x": 470, "y": 120},
            "currentUser": None,
            "watts": 0,
            "voltage": 0,
            "current": 0,
            "frequency": 0,
            "powerFactor": 0,
            "efficiencyPct": 0,
            "sessionDurationSec": 0,
            "sessionWh": 0,
            "history10s": [0] * 10,
            "historicalSessions": _make_sessions(164, "Kabir D."),
            "tips": [],
        },
        {
            "id": "bk-01",
            "name": "VoltCycle Spin BK-01",
            "type": "bike",
            "floorZone": "cardio",
            "ratedMaxWatts": 550,
            "installationDate": "2025-01-20",
            "lastMaintenance": "2026-11-10",
            "nextMaintenance": "2027-02-10",
            "isActive": True,
            "status": "active",
            "mqttTopic": "gym/floor1/bike/001",
            "calibrationFactor": 1.0,
            "coords": {"x": 140, "y": 270},
            "currentUser": "Elena Rostova",
            "watts": 268,
            "voltage": 49.4,
            "current": 5.42,
            "frequency": 50.0,
            "powerFactor": 0.98,
            "efficiencyPct": 95.1,
            "sessionDurationSec": 1940,
            "sessionWh": 141.6,
            "history10s": [252, 258, 261, 266, 270, 274, 269, 265, 271, 268],
            "historicalSessions": _make_sessions(255, "Elena R."),
            "tips": [
                {
                    "id": "tip-2",
                    "author": "Elena Rostova",
                    "text": "90 RPM at resistance level 14 gives the cleanest torque curve without knee fatigue.",
                    "createdAt": "2026-11-28T17:40:00Z",
                }
            ],
        },
        {
            "id": "bk-02",
            "name": "VoltCycle Spin BK-02",
            "type": "bike",
            "floorZone": "cardio",
            "ratedMaxWatts": 550,
            "installationDate": "2025-01-20",
            "lastMaintenance": "2026-11-10",
            "nextMaintenance": "2027-02-10",
            "isActive": True,
            "status": "active",
            "mqttTopic": "gym/floor1/bike/002",
            "calibrationFactor": 1.0,
            "coords": {"x": 250, "y": 270},
            "currentUser": "Arjun Patel",
            "watts": 214,
            "voltage": 48.9,
            "current": 4.38,
            "frequency": 50.0,
            "powerFactor": 0.98,
            "efficiencyPct": 94.3,
            "sessionDurationSec": 1185,
            "sessionWh": 69.8,
            "history10s": [208, 211, 215, 219, 217, 212, 214, 216, 213, 214],
            "historicalSessions": _make_sessions(218, "Arjun P."),
            "tips": [],
        },
        {
            "id": "bk-03",
            "name": "VoltCycle Spin BK-03",
            "type": "bike",
            "floorZone": "cardio",
            "ratedMaxWatts": 550,
            "installationDate": "2025-02-11",
            "lastMaintenance": "2026-10-29",
            "nextMaintenance": "2027-01-29",
            "isActive": True,
            "status": "active",
            "mqttTopic": "gym/floor1/bike/003",
            "calibrationFactor": 1.0,
            "coords": {"x": 360, "y": 270},
            "currentUser": "Maya Kapoor",
            "watts": 86,
            "voltage": 47.6,
            "current": 1.81,
            "frequency": 50.0,
            "powerFactor": 0.95,
            "efficiencyPct": 91.0,
            "sessionDurationSec": 640,
            "sessionWh": 15.1,
            "history10s": [82, 84, 88, 85, 87, 89, 86, 84, 85, 86],
            "historicalSessions": _make_sessions(175, "Maya K."),
            "tips": [],
        },
        {
            "id": "el-01",
            "name": "ArcMotion Elliptical EL-01",
            "type": "elliptical",
            "floorZone": "cardio",
            "ratedMaxWatts": 340,
            "installationDate": "2025-05-09",
            "lastMaintenance": "2026-11-05",
            "nextMaintenance": "2027-02-05",
            "isActive": True,
            "status": "active",
            "mqttTopic": "gym/floor1/elliptical/001",
            "calibrationFactor": 1.0,
            "coords": {"x": 470, "y": 270},
            "currentUser": "Siddharth Rao",
            "watts": 156,
            "voltage": 48.1,
            "current": 3.24,
            "frequency": 50.0,
            "powerFactor": 0.96,
            "efficiencyPct": 92.1,
            "sessionDurationSec": 1560,
            "sessionWh": 66.8,
            "history10s": [148, 151, 154, 158, 155, 153, 157, 159, 154, 156],
            "historicalSessions": _make_sessions(150, "Siddharth R."),
            "tips": [],
        },
        {
            "id": "el-02",
            "name": "ArcMotion Elliptical EL-02",
            "type": "elliptical",
            "floorZone": "cardio",
            "ratedMaxWatts": 340,
            "installationDate": "2025-05-09",
            "lastMaintenance": "2026-11-05",
            "nextMaintenance": "2027-02-05",
            "isActive": True,
            "status": "active",
            "mqttTopic": "gym/floor1/elliptical/002",
            "calibrationFactor": 1.0,
            "coords": {"x": 140, "y": 420},
            "currentUser": "Neha Verma",
            "watts": 78,
            "voltage": 47.4,
            "current": 1.65,
            "frequency": 50.0,
            "powerFactor": 0.94,
            "efficiencyPct": 89.8,
            "sessionDurationSec": 890,
            "sessionWh": 19.2,
            "history10s": [74, 76, 79, 81, 77, 75, 78, 80, 77, 78],
            "historicalSessions": _make_sessions(132, "Neha V."),
            "tips": [],
        },
        {
            "id": "rw-01",
            "name": "HydroPull Rower RW-01",
            "type": "rower",
            "floorZone": "endurance",
            "ratedMaxWatts": 460,
            "installationDate": "2025-02-18",
            "lastMaintenance": "2026-10-25",
            "nextMaintenance": "2027-01-25",
            "isActive": True,
            "status": "active",
            "mqttTopic": "gym/floor1/rower/001",
            "calibrationFactor": 1.0,
            "coords": {"x": 650, "y": 130},
            "currentUser": "Devika Menon",
            "watts": 232,
            "voltage": 49.0,
            "current": 4.73,
            "frequency": 50.0,
            "powerFactor": 0.97,
            "efficiencyPct": 93.8,
            "sessionDurationSec": 1230,
            "sessionWh": 78.9,
            "history10s": [215, 238, 224, 241, 229, 236, 226, 239, 228, 232],
            "historicalSessions": _make_sessions(220, "Devika M."),
            "tips": [
                {
                    "id": "tip-3",
                    "author": "Devika Menon",
                    "text": "Damper at 6 with steady 26 strokes/min harvests more consistent Wh than erratic sprints.",
                    "createdAt": "2026-11-26T18:20:00Z",
                }
            ],
        },
        {
            "id": "rw-02",
            "name": "HydroPull Rower RW-02",
            "type": "rower",
            "floorZone": "endurance",
            "ratedMaxWatts": 460,
            "installationDate": "2025-02-18",
            "lastMaintenance": "2026-10-25",
            "nextMaintenance": "2027-01-25",
            "isActive": True,
            "status": "active",
            "mqttTopic": "gym/floor1/rower/002",
            "calibrationFactor": 1.0,
            "coords": {"x": 820, "y": 130},
            "currentUser": "Liam OConnor",
            "watts": 196,
            "voltage": 48.6,
            "current": 4.03,
            "frequency": 50.0,
            "powerFactor": 0.97,
            "efficiencyPct": 93.1,
            "sessionDurationSec": 1050,
            "sessionWh": 56.4,
            "history10s": [188, 204, 192, 201, 194, 199, 191, 198, 195, 196],
            "historicalSessions": _make_sessions(195, "Liam O."),
            "tips": [],
        },
        {
            "id": "sc-01",
            "name": "ApexClimb Stair SC-01",
            "type": "stair_climber",
            "floorZone": "endurance",
            "ratedMaxWatts": 420,
            "installationDate": "2025-06-01",
            "lastMaintenance": "2026-11-12",
            "nextMaintenance": "2027-02-12",
            "isActive": True,
            "status": "active",
            "mqttTopic": "gym/floor1/stair/001",
            "calibrationFactor": 1.0,
            "coords": {"x": 735, "y": 265},
            "currentUser": "Zoya Khan",
            "watts": 168,
            "voltage": 48.3,
            "current": 3.48,
            "frequency": 50.0,
            "powerFactor": 0.96,
            "efficiencyPct": 91.7,
            "sessionDurationSec": 810,
            "sessionWh": 37.5,
            "history10s": [162, 165, 168, 171, 169, 166, 167, 170, 166, 168],
            "historicalSessions": _make_sessions(166, "Zoya K."),
            "tips": [],
        },
        {
            "id": "cp-01",
            "name": "DynamoRack Cable CP-01",
            "type": "cable",
            "floorZone": "strength",
            "ratedMaxWatts": 320,
            "installationDate": "2025-07-15",
            "lastMaintenance": "2026-11-01",
            "nextMaintenance": "2027-02-01",
            "isActive": True,
            "status": "active",
            "mqttTopic": "gym/floor1/cable/001",
            "calibrationFactor": 1.0,
            "coords": {"x": 660, "y": 420},
            "currentUser": "Marcus Vance",
            "watts": 64,
            "voltage": 47.2,
            "current": 1.36,
            "frequency": 50.0,
            "powerFactor": 0.92,
            "efficiencyPct": 87.9,
            "sessionDurationSec": 720,
            "sessionWh": 12.6,
            "history10s": [42, 88, 56, 79, 44, 92, 58, 76, 48, 64],
            "historicalSessions": _make_sessions(84, "Marcus V."),
            "tips": [],
        },
        {
            "id": "ae-01",
            "name": "TorqueArm Ergo AE-01",
            "type": "arm_ergometer",
            "floorZone": "strength",
            "ratedMaxWatts": 260,
            "installationDate": "2025-07-15",
            "lastMaintenance": "2026-11-01",
            "nextMaintenance": "2027-02-01",
            "isActive": True,
            "status": "active",
            "mqttTopic": "gym/floor1/ergo/001",
            "calibrationFactor": 1.0,
            "coords": {"x": 830, "y": 420},
            "currentUser": "Tara Iyer",
            "watts": 38,
            "voltage": 46.9,
            "current": 0.81,
            "frequency": 50.0,
            "powerFactor": 0.91,
            "efficiencyPct": 86.4,
            "sessionDurationSec": 495,
            "sessionWh": 5.2,
            "history10s": [35, 37, 40, 39, 36, 38, 41, 37, 39, 38],
            "historicalSessions": _make_sessions(68, "Tara I."),
            "tips": [],
        },
    ]


def _create_seed_leaderboard() -> list[dict[str, Any]]:
    raw = [
        {"id": "mem-1", "name": "Elena Rostova", "role": "trainer", "avatarUrl": "/src/assets/images/avatar_athlete_1_1796057516974.jpg", "dailyKwh": 0.84, "weeklyKwh": 5.92, "monthlyKwh": 23.4, "allTimeKwh": 186.4, "avgWatts": 248, "sessionsCompleted": 89, "streakDays": 14, "personalBestWatts": 562},
        {"id": "mem-2", "name": "Arjun Patel", "role": "member", "avatarUrl": "/src/assets/images/avatar_athlete_2_1796057517454.jpg", "dailyKwh": 0.72, "weeklyKwh": 5.14, "monthlyKwh": 20.1, "allTimeKwh": 142.8, "avgWatts": 224, "sessionsCompleted": 74, "streakDays": 11, "personalBestWatts": 534},
        {"id": "mem-3", "name": "Ananya Sharma", "role": "trainer", "avatarUrl": "/src/assets/images/avatar_athlete_3_1796057517690.jpg", "dailyKwh": 0.65, "weeklyKwh": 4.48, "monthlyKwh": 18.7, "allTimeKwh": 128.5, "avgWatts": 198, "sessionsCompleted": 63, "streakDays": 9, "personalBestWatts": 486},
        {"id": "mem-4", "name": "Devika Menon", "role": "member", "dailyKwh": 0.59, "weeklyKwh": 4.12, "monthlyKwh": 16.9, "allTimeKwh": 112.0, "avgWatts": 215, "sessionsCompleted": 55, "streakDays": 8, "personalBestWatts": 518},
        {"id": "mem-5", "name": "Vikram Nair", "role": "member", "dailyKwh": 0.52, "weeklyKwh": 3.74, "monthlyKwh": 14.8, "allTimeKwh": 94.2, "avgWatts": 182, "sessionsCompleted": 51, "streakDays": 7, "personalBestWatts": 445},
        {"id": "mem-6", "name": "Liam OConnor", "role": "member", "dailyKwh": 0.48, "weeklyKwh": 3.35, "monthlyKwh": 13.4, "allTimeKwh": 82.7, "avgWatts": 194, "sessionsCompleted": 42, "streakDays": 5, "personalBestWatts": 508},
        {"id": "mem-7", "name": "Siddharth Rao", "role": "member", "dailyKwh": 0.43, "weeklyKwh": 2.98, "monthlyKwh": 11.9, "allTimeKwh": 74.1, "avgWatts": 164, "sessionsCompleted": 39, "streakDays": 6, "personalBestWatts": 390},
        {"id": "mem-8", "name": "Zoya Khan", "role": "member", "dailyKwh": 0.39, "weeklyKwh": 2.64, "monthlyKwh": 10.6, "allTimeKwh": 68.3, "avgWatts": 171, "sessionsCompleted": 36, "streakDays": 4, "personalBestWatts": 412},
        {"id": "mem-9", "name": "Maya Kapoor", "role": "member", "dailyKwh": 0.31, "weeklyKwh": 2.18, "monthlyKwh": 9.2, "allTimeKwh": 54.6, "avgWatts": 146, "sessionsCompleted": 31, "streakDays": 7, "personalBestWatts": 368},
        {"id": "mem-10", "name": "Marcus Vance", "role": "staff", "dailyKwh": 0.27, "weeklyKwh": 1.95, "monthlyKwh": 8.1, "allTimeKwh": 47.2, "avgWatts": 138, "sessionsCompleted": 27, "streakDays": 3, "personalBestWatts": 344},
        {"id": "mem-11", "name": "Neha Verma", "role": "member", "dailyKwh": 0.22, "weeklyKwh": 1.62, "monthlyKwh": 6.9, "allTimeKwh": 38.4, "avgWatts": 126, "sessionsCompleted": 21, "streakDays": 2, "personalBestWatts": 295},
        {"id": "mem-12", "name": "Tara Iyer", "role": "member", "dailyKwh": 0.19, "weeklyKwh": 1.41, "monthlyKwh": 5.8, "allTimeKwh": 29.5, "avgWatts": 112, "sessionsCompleted": 18, "streakDays": 4, "personalBestWatts": 274},
    ]
    for idx, m in enumerate(raw):
        m["badges"] = evaluate_member_badges(
            all_time_kwh=m["allTimeKwh"],
            personal_best_watts=m["personalBestWatts"],
            streak_days=m["streakDays"],
            sessions_completed=m["sessionsCompleted"],
            weekly_rank=idx + 1,
        )
    return raw


def _create_seed_completed_workouts() -> list[dict[str, Any]]:
    entries = [
        {"id": "wk-101", "machineId": "bk-01", "machineName": "VoltCycle Spin BK-01", "workoutType": "bike", "memberName": "Elena Rostova", "startTime": "06:00", "endTime": "06:48", "date": "2026-11-30", "durationSec": 2880, "avgWatts": 256},
        {"id": "wk-102", "machineId": "rw-01", "machineName": "HydroPull Rower RW-01", "workoutType": "rower", "memberName": "Devika Menon", "startTime": "06:15", "endTime": "06:55", "date": "2026-11-30", "durationSec": 2400, "avgWatts": 224},
        {"id": "wk-103", "machineId": "tm-01", "machineName": "Strider Pro TM-01", "workoutType": "treadmill", "memberName": "Ananya Sharma", "startTime": "06:30", "endTime": "07:15", "date": "2026-11-30", "durationSec": 2700, "avgWatts": 186},
        {"id": "wk-104", "machineId": "sc-01", "machineName": "ApexClimb Stair SC-01", "workoutType": "stair_climber", "memberName": "Zoya Khan", "startTime": "07:00", "endTime": "07:35", "date": "2026-11-30", "durationSec": 2100, "avgWatts": 174},
        {"id": "wk-105", "machineId": "bk-02", "machineName": "VoltCycle Spin BK-02", "workoutType": "bike", "memberName": "Arjun Patel", "startTime": "07:10", "endTime": "07:55", "date": "2026-11-30", "durationSec": 2700, "avgWatts": 232},
        {"id": "wk-106", "machineId": "el-01", "machineName": "ArcMotion Elliptical EL-01", "workoutType": "elliptical", "memberName": "Siddharth Rao", "startTime": "07:20", "endTime": "08:02", "date": "2026-11-30", "durationSec": 2520, "avgWatts": 152},
        {"id": "wk-107", "machineId": "cp-01", "machineName": "DynamoRack Cable CP-01", "workoutType": "cable", "memberName": "Marcus Vance", "startTime": "07:45", "endTime": "08:15", "date": "2026-11-30", "durationSec": 1800, "avgWatts": 88},
        {"id": "wk-108", "machineId": "ae-01", "machineName": "TorqueArm Ergo AE-01", "workoutType": "arm_ergometer", "memberName": "Tara Iyer", "startTime": "08:00", "endTime": "08:25", "date": "2026-11-30", "durationSec": 1500, "avgWatts": 72},
        {"id": "wk-109", "machineId": "tm-02", "machineName": "Strider Pro TM-02", "workoutType": "treadmill", "memberName": "Vikram Nair", "startTime": "08:05", "endTime": "08:40", "date": "2026-11-30", "durationSec": 2100, "avgWatts": 162},
        {"id": "wk-110", "machineId": "rw-02", "machineName": "HydroPull Rower RW-02", "workoutType": "rower", "memberName": "Liam OConnor", "startTime": "08:15", "endTime": "08:45", "date": "2026-11-30", "durationSec": 1800, "avgWatts": 205},
    ]
    logs: list[dict[str, Any]] = []
    for e in entries:
        energy_wh = round((e["avgWatts"] * e["durationSec"]) / 3600.0, 1)
        energy_kwh = round(energy_wh / 1000.0, 3)
        per_hr = calculate_per_hour_yield(energy_wh, e["durationSec"])
        logs.append(
            {
                **e,
                "energyWh": energy_wh,
                "energyKwh": energy_kwh,
                "whPerHour": per_hr["whPerHour"],
                "kwhPerHour": per_hr["kwhPerHour"],
                "isLive": False,
            }
        )
    return logs


def _create_initial_state() -> dict[str, Any]:
    settings = {
        "facilityName": "KineticFit Flagship Studio",
        "tariffRate": 0.18,
        "currency": "USD",
        "emissionFactorKgPerKwh": 0.82,
        "offlineThresholdHours": 24,
        "alertEmail": "facilities@kineticfit.studio",
        "gridMode": "auto",
        "batterySocPct": 68.4,
        "batteryCapacityKwh": 80,
    }
    machines = _create_seed_machines()
    leaderboard = _create_seed_leaderboard()
    issues = [
        {
            "id": "iss-1",
            "machineId": "tm-04",
            "machineName": "Strider Pro TM-04",
            "severity": "critical",
            "description": "Belt tension encoder showing intermittent optical slip above 10 km/h; locked for scheduled bearing alignment.",
            "reportedBy": "Facility Engineering",
            "status": "open",
            "createdAt": "2026-11-29T14:20:00Z",
        },
        {
            "id": "iss-2",
            "machineId": "cp-01",
            "machineName": "DynamoRack Cable CP-01",
            "severity": "low",
            "description": "Pulley return spring slightly noisy on eccentric phase; lubrication scheduled.",
            "reportedBy": "Marcus Vance",
            "status": "open",
            "createdAt": "2026-11-30T07:05:00Z",
        },
    ]
    facility_users = [
        {
            "id": m["id"],
            "name": m["name"],
            "email": f"{m['name'].lower().replace(' ', '.')}@kineticfit.studio",
            "role": m["role"],
            "status": "active",
            "joinedDate": f"2025-0{(idx % 8) + 1}-15",
            "totalKwh": m["allTimeKwh"],
        }
        for idx, m in enumerate(leaderboard)
    ]
    today_hourly_kwh = [
        {"hour": "05:00", "kwh": 2.4},
        {"hour": "06:00", "kwh": 4.8},
        {"hour": "07:00", "kwh": 6.3},
        {"hour": "08:00", "kwh": 5.9},
        {"hour": "09:00", "kwh": 3.7},
        {"hour": "10:00", "kwh": 2.1},
        {"hour": "11:00", "kwh": 1.8},
        {"hour": "12:00", "kwh": 2.9},
        {"hour": "13:00", "kwh": 2.2},
        {"hour": "14:00", "kwh": 1.9},
        {"hour": "15:00", "kwh": 2.6},
        {"hour": "16:00", "kwh": 4.2},
    ]
    today_kwh = round(sum(h["kwh"] for h in today_hourly_kwh), 3)
    return {
        "adminCredentialHash": None,
        "settings": settings,
        "machines": machines,
        "issues": issues,
        "leaderboard": leaderboard,
        "facilityUsers": facility_users,
        "dailyImpact": _create_seed_daily_impact(settings),
        "todayKwh": today_kwh,
        "todayPeakKw": 2.84,
        "todayPeakTime": "07:42",
        "todayHourlyKwh": today_hourly_kwh,
        "todaySparklineKw": [1.42, 1.58, 1.65, 1.71, 1.69, 1.78, 1.84, 1.79, 1.74, 1.81, 1.76, 1.71],
        "heatmapMatrix": _create_seed_heatmap(),
        "completedWorkouts": _create_seed_completed_workouts(),
    }


class KineticStore:
    def __init__(self, state_file: Path = STATE_FILE) -> None:
        self._lock = threading.RLock()
        self._state_file = state_file
        self._tick_counter = 0
        self._state = self._load_or_seed()

    def _load_or_seed(self) -> dict[str, Any]:
        try:
            if self._state_file.exists():
                parsed = json.loads(self._state_file.read_text(encoding="utf-8"))
                if isinstance(parsed, dict) and isinstance(parsed.get("machines"), list) and parsed.get("settings"):
                    if not isinstance(parsed.get("completedWorkouts"), list):
                        parsed["completedWorkouts"] = _create_seed_completed_workouts()
                    return parsed
        except Exception as err:
            print(f"Failed to read persisted store, seeding fresh state: {err}")
        seeded = _create_initial_state()
        self._save(seeded)
        return seeded

    def _save(self, next_state: dict[str, Any] | None = None) -> None:
        state_to_save = next_state or self._state
        try:
            self._state_file.parent.mkdir(parents=True, exist_ok=True)
            tmp = self._state_file.with_suffix(".json.tmp")
            tmp.write_text(json.dumps(state_to_save, indent=2), encoding="utf-8")
            os.replace(tmp, self._state_file)
        except Exception as err:
            print(f"Failed to persist store: {err}")

    def get_state(self) -> dict[str, Any]:
        with self._lock:
            return self._state

    def has_admin_credential(self) -> bool:
        with self._lock:
            return bool((os.environ.get("ADMIN_PASSCODE") or "").strip() or self._state.get("adminCredentialHash"))

    def get_admin_credential_hash(self) -> str | None:
        with self._lock:
            return self._state.get("adminCredentialHash")

    def set_admin_credential_hash(self, hashed: str) -> None:
        with self._lock:
            self._state["adminCredentialHash"] = hashed
            self._save()

    def tick_telemetry(self) -> dict[str, Any]:
        with self._lock:
            self._tick_counter += 1
            total_watts = 0.0
            active_count = 0

            for i, m in enumerate(self._state["machines"]):
                if not m["isActive"] or m["status"] == "maintenance":
                    m["watts"] = 0
                    m["voltage"] = 0
                    m["current"] = 0
                    m["frequency"] = 0
                    m["powerFactor"] = 0
                    m["efficiencyPct"] = 0
                    m["history10s"] = [*m["history10s"][1:], 0]
                    continue

                if m["status"] == "idle":
                    standby = round(10.0 + math.sin(self._tick_counter * 0.4 + i) * 2.0, 1)
                    m["watts"] = standby
                    m["voltage"] = 48.0
                    m["current"] = round(standby / 48.0, 2)
                    m["frequency"] = 50.0
                    m["powerFactor"] = 0.91
                    m["efficiencyPct"] = 88.2
                    m["history10s"] = [*m["history10s"][1:], standby]
                    total_watts += standby
                    continue

                active_count += 1
                rated = float(m["ratedMaxWatts"])
                cadence_wave = (
                    math.sin(self._tick_counter * 0.45 + i * 1.7) * (rated * 0.04)
                    + math.cos(self._tick_counter * 0.19 + i) * (rated * 0.025)
                )
                min_floor = 28.0 if m["type"] == "arm_ergometer" else 40.0 if m["type"] == "cable" else 62.0
                base_watts = max(min_floor, min(rated * 0.92, float(m["watts"]) + cadence_wave * 0.35))
                calibrated_watts = round(base_watts * float(m["calibrationFactor"]), 1)

                m["watts"] = calibrated_watts
                m["voltage"] = round(47.2 + (calibrated_watts / rated) * 2.6, 2)
                m["current"] = round(calibrated_watts / m["voltage"], 2)
                m["frequency"] = 50.0
                m["powerFactor"] = round(min(0.99, 0.93 + (calibrated_watts / rated) * 0.06), 2)
                m["efficiencyPct"] = round(min(96.5, max(85.0, 88.5 + (calibrated_watts / rated) * 7.2)), 1)
                m["sessionDurationSec"] += 1
                m["sessionWh"] = round(float(m["sessionWh"]) + calibrated_watts / 3600.0, 2)
                m["history10s"] = [*m["history10s"][1:], calibrated_watts]
                total_watts += calibrated_watts

            total_current_kw = round(total_watts / 1000.0, 3)
            self._state["todayKwh"] = round(float(self._state["todayKwh"]) + total_watts / 3_600_000.0, 4)

            if total_current_kw > float(self._state["todayPeakKw"]):
                self._state["todayPeakKw"] = round(total_current_kw, 2)
                self._state["todayPeakTime"] = datetime.now().strftime("%H:%M")

            settings = self._state["settings"]
            flow = calculate_energy_flow(self._state["machines"], settings["gridMode"], settings["batterySocPct"])
            battery_kwh_delta = flow["batteryChargeWatts"] / 3_600_000.0
            next_soc = settings["batterySocPct"] + (battery_kwh_delta / max(1.0, float(settings["batteryCapacityKwh"]))) * 100.0
            settings["batterySocPct"] = round(min(99.5, max(18.0, next_soc)), 2)

            if self._tick_counter % 3 == 0:
                self._state["todaySparklineKw"] = [*self._state["todaySparklineKw"][1:], round(total_current_kw, 2)]

            if self._tick_counter % 15 == 0:
                self._save()

            return {
                "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
                "todayKwh": round(float(self._state["todayKwh"]), 2),
                "todayPeakKw": self._state["todayPeakKw"],
                "todayPeakTime": self._state["todayPeakTime"],
                "totalCurrentKw": total_current_kw,
                "activeMachinesCount": active_count,
                "totalMachinesCount": len(self._state["machines"]),
                "batterySocPct": settings["batterySocPct"],
                "energyFlow": flow,
                "todaySparklineKw": self._state["todaySparklineKw"],
                "machines": [
                    {
                        "id": m["id"],
                        "watts": m["watts"],
                        "voltage": m["voltage"],
                        "current": m["current"],
                        "frequency": m["frequency"],
                        "powerFactor": m["powerFactor"],
                        "efficiencyPct": m["efficiencyPct"],
                        "sessionDurationSec": m["sessionDurationSec"],
                        "sessionWh": m["sessionWh"],
                        "status": m["status"],
                        "isActive": m["isActive"],
                        "currentUser": m["currentUser"],
                        "history10s": m["history10s"],
                    }
                    for m in self._state["machines"]
                ],
            }

    def get_workout_logs(self) -> list[dict[str, Any]]:
        with self._lock:
            now = datetime.now()
            today_date = datetime.now(timezone.utc).strftime("%Y-%m-%d")
            live_logs: list[dict[str, Any]] = []
            for m in self._state["machines"]:
                if m["isActive"] and m["status"] == "active" and m["sessionDurationSec"] > 0:
                    start_dt = now - timedelta(seconds=int(m["sessionDurationSec"]))
                    energy_wh = round(float(m["sessionWh"]), 1)
                    per_hr = calculate_per_hour_yield(energy_wh, m["sessionDurationSec"])
                    live_logs.append(
                        {
                            "id": f"live-{m['id']}",
                            "machineId": m["id"],
                            "machineName": m["name"],
                            "workoutType": m["type"],
                            "memberName": m["currentUser"] or "Active Member",
                            "startTime": start_dt.strftime("%H:%M"),
                            "endTime": "Live",
                            "date": today_date,
                            "durationSec": m["sessionDurationSec"],
                            "energyWh": energy_wh,
                            "energyKwh": round(energy_wh / 1000.0, 3),
                            "avgWatts": round(per_hr["whPerHour"]),
                            "whPerHour": per_hr["whPerHour"],
                            "kwhPerHour": per_hr["kwhPerHour"],
                            "isLive": True,
                        }
                    )
            return [*live_logs, *self._state["completedWorkouts"]]

    def get_monthly_yield_summary(self) -> dict[str, Any]:
        with self._lock:
            s = self._state["settings"]
            normalized_daily = []
            for r in self._state["dailyImpact"]:
                co2 = calculate_co2_offset_kg(r["totalKwh"], s["emissionFactorKgPerKwh"])
                normalized_daily.append(
                    {
                        **r,
                        "co2OffsetKg": co2,
                        "treesEquivalent": calculate_trees_equivalent(co2),
                        "costSaved": calculate_cost_saved(r["totalKwh"], s["tariffRate"]),
                    }
                )
            today_co2 = calculate_co2_offset_kg(self._state["todayKwh"], s["emissionFactorKgPerKwh"])
            with_today = [
                *normalized_daily,
                {
                    "date": "2026-11-30",
                    "totalKwh": round(float(self._state["todayKwh"]), 2),
                    "co2OffsetKg": today_co2,
                    "treesEquivalent": calculate_trees_equivalent(today_co2),
                    "costSaved": calculate_cost_saved(self._state["todayKwh"], s["tariffRate"]),
                    "peakKw": self._state["todayPeakKw"],
                    "peakTime": self._state["todayPeakTime"],
                },
            ]
            monthly_series = aggregate_monthly_kwh_yield(with_today)
            latest = monthly_series[-1] if monthly_series else None
            current_month_kwh = latest["totalKwh"] if latest else 0.0
            current_month_label = latest["label"] if latest else "Nov 2026"
            projected_month_kwh = (
                round(
                    max(
                        latest["totalKwh"],
                        (latest["totalKwh"] / max(1, latest["daysRecorded"])) * 30.0,
                    ),
                    1,
                )
                if latest
                else 0.0
            )
            weights = {
                "bike": 0.28,
                "treadmill": 0.24,
                "rower": 0.19,
                "elliptical": 0.13,
                "stair_climber": 0.09,
                "cable": 0.04,
                "arm_ergometer": 0.03,
            }
            monthly_by_type = [
                {
                    "type": equip_type,
                    "monthlyKwh": round(current_month_kwh * share, 1),
                    "sharePct": round(share * 100),
                }
                for equip_type, share in weights.items()
            ]
            return {
                "monthlySeries": monthly_series,
                "currentMonthKwh": current_month_kwh,
                "currentMonthLabel": current_month_label,
                "projectedMonthKwh": projected_month_kwh,
                "monthlyByWorkoutType": monthly_by_type,
            }

    def get_public_snapshot(self) -> dict[str, Any]:
        with self._lock:
            machines = self._state["machines"]
            settings = self._state["settings"]
            total_watts = sum(
                m["watts"] for m in machines if m["isActive"] and m["status"] != "maintenance"
            )
            active_count = sum(1 for m in machines if m["isActive"] and m["status"] == "active")
            energy_flow = calculate_energy_flow(machines, settings["gridMode"], settings["batterySocPct"])
            monthly_summary = self.get_monthly_yield_summary()
            rolling_30 = sum(r["totalKwh"] for r in self._state["dailyImpact"][-29:]) + self._state["todayKwh"]
            return {
                "settings": settings,
                "machines": machines,
                "leaderboard": self._state["leaderboard"],
                "issues": self._state["issues"],
                "workoutLogs": self.get_workout_logs(),
                "monthlyYield": monthly_summary,
                "todayKwh": round(float(self._state["todayKwh"]), 2),
                "todayPeakKw": self._state["todayPeakKw"],
                "todayPeakTime": self._state["todayPeakTime"],
                "totalCurrentKw": round(total_watts / 1000.0, 3),
                "activeMachinesCount": active_count,
                "totalMachinesCount": len(machines),
                "energyFlow": energy_flow,
                "todaySparklineKw": self._state["todaySparklineKw"],
                "monthlyTotalKwh": round(rolling_30, 1),
            }

    def get_analytics(
        self, range_name: str, custom_start: str | None = None, custom_end: str | None = None
    ) -> dict[str, Any]:
        with self._lock:
            s = self._state["settings"]
            if range_name == "today":
                trend_rows = []
                for h in self._state["todayHourlyKwh"]:
                    co2 = calculate_co2_offset_kg(h["kwh"], s["emissionFactorKgPerKwh"])
                    trend_rows.append(
                        {
                            "date": h["hour"],
                            "totalKwh": h["kwh"],
                            "co2OffsetKg": co2,
                            "treesEquivalent": calculate_trees_equivalent(co2),
                            "costSaved": calculate_cost_saved(h["kwh"], s["tariffRate"]),
                            "peakKw": round(h["kwh"] * 0.48, 2),
                            "peakTime": h["hour"],
                        }
                    )
            elif range_name == "week":
                trend_rows = list(self._state["dailyImpact"][-7:])
            elif range_name == "month":
                trend_rows = list(self._state["dailyImpact"][-30:])
            elif range_name == "custom" and custom_start and custom_end:
                trend_rows = [
                    r for r in self._state["dailyImpact"] if custom_start <= r["date"] <= custom_end
                ]
                if not trend_rows:
                    trend_rows = list(self._state["dailyImpact"][-14:])
            else:
                by_month: dict[str, dict[str, Any]] = {}
                for r in self._state["dailyImpact"]:
                    ym = r["date"][:7]
                    if ym not in by_month:
                        by_month[ym] = {**r, "date": ym}
                    else:
                        existing = by_month[ym]
                        existing["totalKwh"] = round(existing["totalKwh"] + r["totalKwh"], 2)
                        existing["co2OffsetKg"] = calculate_co2_offset_kg(
                            existing["totalKwh"], s["emissionFactorKgPerKwh"]
                        )
                        existing["treesEquivalent"] = calculate_trees_equivalent(existing["co2OffsetKg"])
                        existing["costSaved"] = calculate_cost_saved(existing["totalKwh"], s["tariffRate"])
                        if r["peakKw"] > existing["peakKw"]:
                            existing["peakKw"] = r["peakKw"]
                            existing["peakTime"] = r["date"]
                trend_rows = list(by_month.values())

            normalized_trends = []
            for r in trend_rows:
                co2 = calculate_co2_offset_kg(r["totalKwh"], s["emissionFactorKgPerKwh"])
                normalized_trends.append(
                    {
                        **r,
                        "co2OffsetKg": co2,
                        "treesEquivalent": calculate_trees_equivalent(co2),
                        "costSaved": calculate_cost_saved(r["totalKwh"], s["tariffRate"]),
                    }
                )

            total_kwh = round(sum(r["totalKwh"] for r in normalized_trends), 2)
            total_co2 = calculate_co2_offset_kg(total_kwh, s["emissionFactorKgPerKwh"])
            total_trees = calculate_trees_equivalent(total_co2)
            total_cost = calculate_cost_saved(total_kwh, s["tariffRate"])

            by_type: dict[str, dict[str, float]] = {}
            for m in self._state["machines"]:
                sessions = m["historicalSessions"]
                avg_session_w = (
                    sum(sess["avgWatts"] for sess in sessions) / len(sessions)
                    if sessions
                    else m["watts"]
                )
                entry = by_type.setdefault(m["type"], {"sumAvg": 0.0, "count": 0.0, "peak": 0.0})
                entry["sumAvg"] += avg_session_w
                entry["count"] += 1
                entry["peak"] = max(entry["peak"], float(m["ratedMaxWatts"]) * 0.86)

            machine_comparison = [
                {
                    "type": equip_type,
                    "avgWatts": round(vals["sumAvg"] / max(1.0, vals["count"])),
                    "peakWatts": round(vals["peak"]),
                    "machineCount": int(vals["count"]),
                }
                for equip_type, vals in by_type.items()
            ]

            return {
                "range": range_name,
                "settings": s,
                "summary": {
                    "totalKwh": total_kwh,
                    "co2OffsetKg": total_co2,
                    "treesEquivalent": total_trees,
                    "costSaved": total_cost,
                },
                "trends": normalized_trends,
                "heatmapMatrix": self._state["heatmapMatrix"],
                "machineComparison": machine_comparison,
                "workoutLogs": self.get_workout_logs(),
                "monthlyYield": self.get_monthly_yield_summary(),
                "topWeeklyMembers": sorted(
                    self._state["leaderboard"], key=lambda m: m["weeklyKwh"], reverse=True
                )[:10],
            }

    def get_machine_by_id(self, machine_id: str) -> dict[str, Any] | None:
        with self._lock:
            machine = next((m for m in self._state["machines"] if m["id"] == machine_id), None)
            if not machine:
                return None
            issues = [i for i in self._state["issues"] if i["machineId"] == machine_id]
            return {"machine": machine, "issues": issues}

    def add_machine_tip(self, machine_id: str, author: str, text: str) -> dict[str, Any] | None:
        with self._lock:
            machine = next((m for m in self._state["machines"] if m["id"] == machine_id), None)
            if not machine:
                return None
            tip = {
                "id": str(uuid.uuid4()),
                "author": author.strip(),
                "text": text.strip(),
                "createdAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            }
            machine["tips"].insert(0, tip)
            self._save()
            return tip

    def report_machine_issue(
        self, machine_id: str, severity: str, description: str, reported_by: str
    ) -> dict[str, Any] | None:
        with self._lock:
            machine = next((m for m in self._state["machines"] if m["id"] == machine_id), None)
            if not machine:
                return None
            issue = {
                "id": f"iss-{int(time.time() * 1000):x}",
                "machineId": machine["id"],
                "machineName": machine["name"],
                "severity": severity,
                "description": description.strip(),
                "reportedBy": reported_by.strip(),
                "status": "open",
                "createdAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            }
            self._state["issues"].insert(0, issue)
            if severity == "critical":
                machine["status"] = "maintenance"
                machine["isActive"] = False
                machine["watts"] = 0
            self._save()
            return issue

    def resolve_issue(self, issue_id: str) -> dict[str, Any] | None:
        with self._lock:
            issue = next((i for i in self._state["issues"] if i["id"] == issue_id), None)
            if not issue:
                return None
            issue["status"] = "resolved"
            machine = next((m for m in self._state["machines"] if m["id"] == issue["machineId"]), None)
            if machine and machine["status"] == "maintenance":
                still_critical = any(
                    i["machineId"] == machine["id"] and i["status"] == "open" and i["severity"] == "critical"
                    for i in self._state["issues"]
                )
                if not still_critical:
                    machine["isActive"] = True
                    machine["status"] = "idle"
                    machine["lastMaintenance"] = datetime.now(timezone.utc).strftime("%Y-%m-%d")
            self._save()
            return issue

    def add_machine(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            count = len(self._state["machines"])
            equip_type = payload["type"]
            floor_zone = payload["floorZone"]
            rated_max = payload["ratedMaxWatts"]
            machine_id = f"{equip_type[:2]}-{count + 1:02d}-{uuid.uuid4().hex[:3]}"
            zone_coords = {
                "cardio": {"x": 200 + (count % 4) * 90, "y": 185},
                "endurance": {"x": 700 + (count % 3) * 80, "y": 200},
                "strength": {"x": 710 + (count % 2) * 110, "y": 360},
            }
            today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
            initial_watts = round(rated_max * 0.42)
            machine = {
                "id": machine_id,
                "name": payload["name"].strip(),
                "type": equip_type,
                "floorZone": floor_zone,
                "ratedMaxWatts": rated_max,
                "installationDate": today,
                "lastMaintenance": today,
                "nextMaintenance": "2027-03-01",
                "isActive": True,
                "status": "active",
                "mqttTopic": payload["mqttTopic"].strip(),
                "calibrationFactor": 1.0,
                "coords": zone_coords[floor_zone],
                "currentUser": "Demo Member",
                "watts": initial_watts,
                "voltage": 48.1,
                "current": round(initial_watts / 48.1, 2),
                "frequency": 50.0,
                "powerFactor": 0.96,
                "efficiencyPct": 91.5,
                "sessionDurationSec": 60,
                "sessionWh": 2.5,
                "history10s": [initial_watts] * 10,
                "historicalSessions": [],
                "tips": [],
            }
            self._state["machines"].append(machine)
            self._save()
            return machine

    def update_machine(self, machine_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        with self._lock:
            machine = next((m for m in self._state["machines"] if m["id"] == machine_id), None)
            if not machine:
                return None
            if "name" in patch:
                machine["name"] = patch["name"].strip()
            for key in ("floorZone", "ratedMaxWatts", "calibrationFactor", "lastMaintenance", "nextMaintenance"):
                if key in patch:
                    machine[key] = patch[key]
            if "isActive" in patch:
                machine["isActive"] = patch["isActive"]
                if not patch["isActive"]:
                    machine["status"] = "maintenance"
                    machine["watts"] = 0
                elif machine["status"] == "maintenance":
                    machine["status"] = "active"
                    machine["watts"] = round(machine["ratedMaxWatts"] * 0.35)
            if "status" in patch:
                machine["status"] = patch["status"]
                machine["isActive"] = patch["status"] != "maintenance"
                if patch["status"] == "active" and machine["watts"] < 20:
                    machine["watts"] = round(machine["ratedMaxWatts"] * 0.38)
            self._save()
            return machine

    def delete_machine(self, machine_id: str) -> bool:
        with self._lock:
            before = len(self._state["machines"])
            self._state["machines"] = [m for m in self._state["machines"] if m["id"] != machine_id]
            if len(self._state["machines"]) == before:
                return False
            self._save()
            return True

    def update_settings(self, patch: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            s = self._state["settings"]
            for key in (
                "facilityName",
                "tariffRate",
                "currency",
                "emissionFactorKgPerKwh",
                "offlineThresholdHours",
                "alertEmail",
                "gridMode",
            ):
                if key in patch:
                    val = patch[key]
                    s[key] = val.strip() if isinstance(val, str) else val
            self._save()
            return s

    def add_facility_user(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            user = {
                "id": f"usr-{int(time.time() * 1000):x}",
                "name": payload["name"].strip(),
                "email": payload["email"].strip().lower(),
                "role": payload["role"],
                "status": "active",
                "joinedDate": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
                "totalKwh": 0,
            }
            self._state["facilityUsers"].insert(0, user)
            self._save()
            return user

    def update_facility_user(self, user_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        with self._lock:
            user = next((u for u in self._state["facilityUsers"] if u["id"] == user_id), None)
            if not user:
                return None
            if "role" in patch:
                user["role"] = patch["role"]
            if "status" in patch:
                user["status"] = patch["status"]
            self._save()
            return user


kinetic_store = KineticStore()
