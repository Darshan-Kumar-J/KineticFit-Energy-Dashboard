from __future__ import annotations

import csv
import io
import math
from dataclasses import dataclass
from typing import Any, Literal, TypedDict

EquipmentType = Literal[
    "treadmill",
    "elliptical",
    "bike",
    "rower",
    "cable",
    "stair_climber",
    "arm_ergometer",
]

FloorZone = Literal["cardio", "endurance", "strength"]
MachineStatus = Literal["active", "idle", "maintenance"]
PowerTier = Literal["high", "medium", "low", "offline"]
GridMode = Literal["auto", "building", "battery"]
CurrencyCode = Literal["USD", "INR"]
BadgeCode = Literal[
    "power_user",
    "high_voltage",
    "on_fire",
    "eco_warrior",
    "iron_generator",
]


@dataclass(frozen=True)
class BadgeDefinition:
    code: BadgeCode
    name: str
    description: str
    criterion: str


@dataclass(frozen=True)
class WorkoutHourlySpec:
    type: EquipmentType
    label: str
    minWhPerHour: int
    avgWhPerHour: int
    maxWhPerHour: int
    avgKwhPerHour: float
    typicalPace: str


class DailyImpactRecord(TypedDict):
    date: str
    totalKwh: float
    co2OffsetKg: float
    treesEquivalent: float
    costSaved: float
    peakKw: float
    peakTime: str


class MonthlyKwhSummary(TypedDict):
    monthKey: str
    label: str
    totalKwh: float
    avgDailyKwh: float
    co2OffsetKg: float
    costSaved: float
    daysRecorded: int


class EnergyFlowSummary(TypedDict):
    rawMachinesWatts: float
    dcBusWatts: float
    dcBusLossWatts: float
    inverterOutWatts: float
    inverterLossWatts: float
    batteryChargeWatts: float
    batteryLossWatts: float
    buildingGridWatts: float
    netEfficiencyPct: float
    gridStatusLabel: Literal["Feeding to Building", "Charging Battery Bank", "Hybrid Split"]


BADGE_DEFINITIONS: dict[BadgeCode, BadgeDefinition] = {
    "power_user": BadgeDefinition(
        code="power_user",
        name="Power User",
        description="100+ kWh cumulative kinetic energy generated",
        criterion="100 kWh lifetime",
    ),
    "high_voltage": BadgeDefinition(
        code="high_voltage",
        name="High Voltage",
        description="Sustained peak sprint above 500W in a single session",
        criterion="Peak > 500W",
    ),
    "on_fire": BadgeDefinition(
        code="on_fire",
        name="On Fire",
        description="7 or more consecutive days generating power",
        criterion="7-day streak",
    ),
    "eco_warrior": BadgeDefinition(
        code="eco_warrior",
        name="Eco Warrior",
        description="Ranked in the weekly facility Top 10 contributors",
        criterion="Top 10 weekly",
    ),
    "iron_generator": BadgeDefinition(
        code="iron_generator",
        name="Iron Generator",
        description="Completed 50 or more tracked energy-harvesting sessions",
        criterion="50+ sessions",
    ),
}

EQUIPMENT_LABELS: dict[EquipmentType, str] = {
    "treadmill": "Treadmill",
    "elliptical": "Elliptical",
    "bike": "Stationary Bike",
    "rower": "Rowing Machine",
    "cable": "Cable Pull",
    "stair_climber": "Stair Climber",
    "arm_ergometer": "Arm Ergometer",
}

FLOOR_ZONE_LABELS: dict[FloorZone, str] = {
    "cardio": "Cardio Bay",
    "endurance": "Endurance Row",
    "strength": "Strength & Tension",
}

WORKOUT_HOURLY_SPECS: dict[EquipmentType, WorkoutHourlySpec] = {
    "bike": WorkoutHourlySpec(
        type="bike",
        label="Stationary Bike",
        minWhPerHour=150,
        avgWhPerHour=240,
        maxWhPerHour=450,
        avgKwhPerHour=0.24,
        typicalPace="85–95 RPM sustained spin",
    ),
    "rower": WorkoutHourlySpec(
        type="rower",
        label="Rowing Machine",
        minWhPerHour=140,
        avgWhPerHour=215,
        maxWhPerHour=380,
        avgKwhPerHour=0.215,
        typicalPace="24–28 strokes/min steady pull",
    ),
    "treadmill": WorkoutHourlySpec(
        type="treadmill",
        label="Treadmill",
        minWhPerHour=110,
        avgWhPerHour=175,
        maxWhPerHour=320,
        avgKwhPerHour=0.175,
        typicalPace="8.5–10.5 km/h at 3% incline",
    ),
    "stair_climber": WorkoutHourlySpec(
        type="stair_climber",
        label="Stair Climber",
        minWhPerHour=120,
        avgWhPerHour=168,
        maxWhPerHour=300,
        avgKwhPerHour=0.168,
        typicalPace="65–80 steps/min vertical climb",
    ),
    "elliptical": WorkoutHourlySpec(
        type="elliptical",
        label="Elliptical",
        minWhPerHour=90,
        avgWhPerHour=145,
        maxWhPerHour=260,
        avgKwhPerHour=0.145,
        typicalPace="130–150 strides/min",
    ),
    "cable": WorkoutHourlySpec(
        type="cable",
        label="Cable Pull",
        minWhPerHour=45,
        avgWhPerHour=84,
        maxWhPerHour=180,
        avgKwhPerHour=0.084,
        typicalPace="30–45 kg functional sets",
    ),
    "arm_ergometer": WorkoutHourlySpec(
        type="arm_ergometer",
        label="Arm Ergometer",
        minWhPerHour=35,
        avgWhPerHour=68,
        maxWhPerHour=140,
        avgKwhPerHour=0.068,
        typicalPace="70–85 RPM upper-body crank",
    ),
}

_MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def classify_power_tier(watts: float, is_active: bool, status: MachineStatus) -> PowerTier:
    if not is_active or status == "maintenance":
        return "offline"
    if watts > 100:
        return "high"
    if watts >= 50:
        return "medium"
    return "low"


def calculate_co2_offset_kg(kwh: float, emission_factor: float = 0.82) -> float:
    if not math.isfinite(kwh) or kwh <= 0:
        return 0.0
    return round(kwh * emission_factor, 2)


def calculate_trees_equivalent(co2_offset_kg: float) -> float:
    if not math.isfinite(co2_offset_kg) or co2_offset_kg <= 0:
        return 0.0
    return round(co2_offset_kg / 21.0, 1)


def calculate_homes_powered_hours(kwh: float) -> float:
    if not math.isfinite(kwh) or kwh <= 0:
        return 0.0
    return round(kwh / 1.25, 1)


def calculate_cost_saved(kwh: float, tariff_rate: float) -> float:
    if (
        not math.isfinite(kwh)
        or kwh <= 0
        or not math.isfinite(tariff_rate)
        or tariff_rate <= 0
    ):
        return 0.0
    return round(kwh * tariff_rate, 2)


def format_currency_value(amount: float, currency: CurrencyCode) -> str:
    safe = amount if math.isfinite(amount) else 0.0
    symbol = "₹" if currency == "INR" else "$"
    return f"{symbol}{safe:,.2f}"


def format_duration_mmss(total_seconds: int | float) -> str:
    safe = max(0, int(total_seconds))
    mins = safe // 60
    secs = safe % 60
    return f"{mins:02d}:{secs:02d}"


def calculate_energy_flow(
    machines: list[dict[str, Any]],
    grid_mode: GridMode,
    battery_soc_pct: float,
) -> EnergyFlowSummary:
    raw_machines_watts = sum(
        max(0.0, float(m.get("watts", 0.0)))
        for m in machines
        if m.get("isActive") and m.get("status") != "maintenance"
    )

    dc_bus_eff = 0.975
    inverter_eff = 0.942
    battery_charge_eff = 0.968

    dc_bus_watts = round(raw_machines_watts * dc_bus_eff, 1)
    dc_bus_loss_watts = round(raw_machines_watts - dc_bus_watts, 1)

    inverter_out_watts = round(dc_bus_watts * inverter_eff, 1)
    inverter_loss_watts = round(dc_bus_watts - inverter_out_watts, 1)

    grid_status_label: Literal["Feeding to Building", "Charging Battery Bank", "Hybrid Split"] = (
        "Feeding to Building"
    )
    if grid_mode == "battery" or (grid_mode == "auto" and battery_soc_pct < 45):
        battery_share = 0.72
        grid_status_label = "Charging Battery Bank"
    elif grid_mode == "building" or (grid_mode == "auto" and battery_soc_pct >= 88):
        battery_share = 0.12
        grid_status_label = "Feeding to Building"
    else:
        battery_share = 0.38
        grid_status_label = "Feeding to Building"

    battery_input_watts = inverter_out_watts * battery_share
    battery_charge_watts = round(battery_input_watts * battery_charge_eff, 1)
    battery_loss_watts = round(battery_input_watts - battery_charge_watts, 1)
    building_grid_watts = round(inverter_out_watts - battery_input_watts, 1)

    delivered = battery_charge_watts + building_grid_watts
    net_efficiency_pct = (
        round((delivered / raw_machines_watts) * 100.0, 1) if raw_machines_watts > 0 else 0.0
    )

    return {
        "rawMachinesWatts": round(raw_machines_watts, 1),
        "dcBusWatts": dc_bus_watts,
        "dcBusLossWatts": dc_bus_loss_watts,
        "inverterOutWatts": inverter_out_watts,
        "inverterLossWatts": inverter_loss_watts,
        "batteryChargeWatts": battery_charge_watts,
        "batteryLossWatts": battery_loss_watts,
        "buildingGridWatts": building_grid_watts,
        "netEfficiencyPct": net_efficiency_pct,
        "gridStatusLabel": grid_status_label,
    }


def evaluate_member_badges(
    all_time_kwh: float,
    personal_best_watts: float,
    streak_days: int,
    sessions_completed: int,
    weekly_rank: int | None = None,
) -> list[BadgeCode]:
    badges: list[BadgeCode] = []
    if all_time_kwh >= 100:
        badges.append("power_user")
    if personal_best_watts > 500:
        badges.append("high_voltage")
    if streak_days >= 7:
        badges.append("on_fire")
    if weekly_rank is not None and weekly_rank <= 10:
        badges.append("eco_warrior")
    if sessions_completed >= 50:
        badges.append("iron_generator")
    return badges


def build_analytics_csv(rows: list[DailyImpactRecord], currency: CurrencyCode) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\n")
    writer.writerow(
        [
            "Date",
            "Total_kWh",
            "CO2_Offset_kg",
            "Trees_Equivalent",
            f"Cost_Saved_{currency}",
            "Peak_kW",
            "Peak_Time",
        ]
    )
    for row in rows:
        writer.writerow(
            [
                row["date"],
                f"{row['totalKwh']:.2f}",
                f"{row['co2OffsetKg']:.2f}",
                f"{row['treesEquivalent']:.1f}",
                f"{row['costSaved']:.2f}",
                f"{row['peakKw']:.2f}",
                row["peakTime"],
            ]
        )
    return buf.getvalue().rstrip("\n")


def calculate_per_hour_yield(energy_wh: float, duration_sec: float) -> dict[str, float]:
    if (
        not math.isfinite(energy_wh)
        or not math.isfinite(duration_sec)
        or energy_wh <= 0
        or duration_sec <= 0
    ):
        return {"whPerHour": 0.0, "kwhPerHour": 0.0}
    hours = duration_sec / 3600.0
    wh_per_hour = round(energy_wh / hours, 1)
    kwh_per_hour = round(wh_per_hour / 1000.0, 3)
    return {"whPerHour": wh_per_hour, "kwhPerHour": kwh_per_hour}


def aggregate_monthly_kwh_yield(rows: list[DailyImpactRecord]) -> list[MonthlyKwhSummary]:
    buckets: dict[str, dict[str, float | int]] = {}
    for row in rows:
        key = row["date"][:7]
        entry = buckets.setdefault(
            key,
            {"totalKwh": 0.0, "co2OffsetKg": 0.0, "costSaved": 0.0, "daysRecorded": 0},
        )
        entry["totalKwh"] = float(entry["totalKwh"]) + row["totalKwh"]
        entry["co2OffsetKg"] = float(entry["co2OffsetKg"]) + row["co2OffsetKg"]
        entry["costSaved"] = float(entry["costSaved"]) + row["costSaved"]
        entry["daysRecorded"] = int(entry["daysRecorded"]) + 1

    result: list[MonthlyKwhSummary] = []
    for month_key in sorted(buckets.keys()):
        val = buckets[month_key]
        year_str, month_str = month_key.split("-")
        month_idx = max(0, min(11, int(month_str) - 1))
        label = f"{_MONTH_NAMES[month_idx]} {year_str}"
        total_kwh = float(val["totalKwh"])
        days_recorded = int(val["daysRecorded"])
        result.append(
            {
                "monthKey": month_key,
                "label": label,
                "totalKwh": round(total_kwh, 1),
                "avgDailyKwh": round(total_kwh / max(1, days_recorded), 1),
                "co2OffsetKg": round(float(val["co2OffsetKg"]), 1),
                "costSaved": round(float(val["costSaved"]), 2),
                "daysRecorded": days_recorded,
            }
        )
    return result
