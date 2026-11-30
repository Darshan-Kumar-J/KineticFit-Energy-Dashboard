export type EquipmentType =
  | 'treadmill'
  | 'elliptical'
  | 'bike'
  | 'rower'
  | 'cable'
  | 'stair_climber'
  | 'arm_ergometer';

export type FloorZone = 'cardio' | 'endurance' | 'strength';

export type MachineStatus = 'active' | 'idle' | 'maintenance';

export type PowerTier = 'high' | 'medium' | 'low' | 'offline';

export type GridMode = 'auto' | 'building' | 'battery';

export type CurrencyCode = 'USD' | 'INR';

export type BadgeCode =
  | 'power_user'
  | 'high_voltage'
  | 'on_fire'
  | 'eco_warrior'
  | 'iron_generator';

export interface MachineSessionRecord {
  id: string;
  startedAt: string;
  durationSec: number;
  totalWh: number;
  avgWatts: number;
  peakWatts: number;
  efficiencyPct: number;
  memberLabel: string;
}

export interface MachineTip {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface MachineIssue {
  id: string;
  machineId: string;
  machineName: string;
  severity: 'low' | 'medium' | 'critical';
  description: string;
  reportedBy: string;
  status: 'open' | 'resolved';
  createdAt: string;
}

export interface GymMachine {
  id: string;
  name: string;
  type: EquipmentType;
  floorZone: FloorZone;
  ratedMaxWatts: number;
  installationDate: string;
  lastMaintenance: string;
  nextMaintenance: string;
  isActive: boolean;
  status: MachineStatus;
  mqttTopic: string;
  calibrationFactor: number;
  coords: { x: number; y: number };
  currentUser: string | null;
  watts: number;
  voltage: number;
  current: number;
  frequency: number;
  powerFactor: number;
  efficiencyPct: number;
  sessionDurationSec: number;
  sessionWh: number;
  history10s: number[];
  historicalSessions: MachineSessionRecord[];
  tips: MachineTip[];
}

export interface LeaderboardMember {
  id: string;
  name: string;
  role: 'member' | 'trainer' | 'staff';
  avatarUrl?: string;
  dailyKwh: number;
  weeklyKwh: number;
  monthlyKwh: number;
  allTimeKwh: number;
  avgWatts: number;
  sessionsCompleted: number;
  streakDays: number;
  personalBestWatts: number;
  badges: BadgeCode[];
}

export interface DailyImpactRecord {
  date: string; // YYYY-MM-DD
  totalKwh: number;
  co2OffsetKg: number;
  treesEquivalent: number;
  costSaved: number;
  peakKw: number;
  peakTime: string;
}

export interface FacilitySettings {
  facilityName: string;
  tariffRate: number;
  currency: CurrencyCode;
  emissionFactorKgPerKwh: number;
  offlineThresholdHours: number;
  alertEmail: string;
  gridMode: GridMode;
  batterySocPct: number;
  batteryCapacityKwh: number;
}

export interface EnergyFlowSummary {
  rawMachinesWatts: number;
  dcBusWatts: number;
  dcBusLossWatts: number;
  inverterOutWatts: number;
  inverterLossWatts: number;
  batteryChargeWatts: number;
  batteryLossWatts: number;
  buildingGridWatts: number;
  netEfficiencyPct: number;
  gridStatusLabel: 'Feeding to Building' | 'Charging Battery Bank' | 'Hybrid Split';
}

export interface BadgeDefinition {
  code: BadgeCode;
  name: string;
  description: string;
  criterion: string;
}

export const BADGE_DEFINITIONS: Record<BadgeCode, BadgeDefinition> = {
  power_user: {
    code: 'power_user',
    name: 'Power User',
    description: '100+ kWh cumulative kinetic energy generated',
    criterion: '100 kWh lifetime',
  },
  high_voltage: {
    code: 'high_voltage',
    name: 'High Voltage',
    description: 'Sustained peak sprint above 500W in a single session',
    criterion: 'Peak > 500W',
  },
  on_fire: {
    code: 'on_fire',
    name: 'On Fire',
    description: '7 or more consecutive days generating power',
    criterion: '7-day streak',
  },
  eco_warrior: {
    code: 'eco_warrior',
    name: 'Eco Warrior',
    description: 'Ranked in the weekly facility Top 10 contributors',
    criterion: 'Top 10 weekly',
  },
  iron_generator: {
    code: 'iron_generator',
    name: 'Iron Generator',
    description: 'Completed 50 or more tracked energy-harvesting sessions',
    criterion: '50+ sessions',
  },
};

export const EQUIPMENT_LABELS: Record<EquipmentType, string> = {
  treadmill: 'Treadmill',
  elliptical: 'Elliptical',
  bike: 'Stationary Bike',
  rower: 'Rowing Machine',
  cable: 'Cable Pull',
  stair_climber: 'Stair Climber',
  arm_ergometer: 'Arm Ergometer',
};

export const FLOOR_ZONE_LABELS: Record<FloorZone, string> = {
  cardio: 'Cardio Bay',
  endurance: 'Endurance Row',
  strength: 'Strength & Tension',
};

export function classifyPowerTier(watts: number, isActive: boolean, status: MachineStatus): PowerTier {
  if (!isActive || status === 'maintenance') {
    return 'offline';
  }
  if (watts > 100) {
    return 'high';
  }
  if (watts >= 50) {
    return 'medium';
  }
  return 'low';
}

export function calculateCo2OffsetKg(kwh: number, emissionFactor = 0.82): number {
  if (!Number.isFinite(kwh) || kwh <= 0) return 0;
  return Number((kwh * emissionFactor).toFixed(2));
}

export function calculateTreesEquivalent(co2OffsetKg: number): number {
  if (!Number.isFinite(co2OffsetKg) || co2OffsetKg <= 0) return 0;
  // 1 mature tree absorbs ~21 kg CO2/year
  return Number((co2OffsetKg / 21).toFixed(1));
}

export function calculateHomesPoweredHours(kwh: number): number {
  if (!Number.isFinite(kwh) || kwh <= 0) return 0;
  // Average residential continuous draw ~1.25 kW
  return Number((kwh / 1.25).toFixed(1));
}

export function calculateCostSaved(kwh: number, tariffRate: number): number {
  if (!Number.isFinite(kwh) || kwh <= 0 || !Number.isFinite(tariffRate) || tariffRate <= 0) return 0;
  return Number((kwh * tariffRate).toFixed(2));
}

export function formatCurrencyValue(amount: number, currency: CurrencyCode): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (currency === 'INR') {
    return `₹${safe.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `$${safe.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatDurationMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function calculateEnergyFlow(
  machines: Pick<GymMachine, 'watts' | 'isActive' | 'status'>[],
  gridMode: GridMode,
  batterySocPct: number,
): EnergyFlowSummary {
  const rawMachinesWatts = machines.reduce((sum, m) => {
    if (!m.isActive || m.status === 'maintenance') return sum;
    return sum + Math.max(0, m.watts);
  }, 0);

  const dcBusEff = 0.975;
  const inverterEff = 0.942;
  const batteryChargeEff = 0.968;

  const dcBusWatts = Number((rawMachinesWatts * dcBusEff).toFixed(1));
  const dcBusLossWatts = Number((rawMachinesWatts - dcBusWatts).toFixed(1));

  const inverterOutWatts = Number((dcBusWatts * inverterEff).toFixed(1));
  const inverterLossWatts = Number((dcBusWatts - inverterOutWatts).toFixed(1));

  let batteryShare = 0.35;
  let gridStatusLabel: EnergyFlowSummary['gridStatusLabel'] = 'Feeding to Building';

  if (gridMode === 'battery' || (gridMode === 'auto' && batterySocPct < 45)) {
    batteryShare = 0.72;
    gridStatusLabel = 'Charging Battery Bank';
  } else if (gridMode === 'building' || (gridMode === 'auto' && batterySocPct >= 88)) {
    batteryShare = 0.12;
    gridStatusLabel = 'Feeding to Building';
  } else {
    batteryShare = 0.38;
    gridStatusLabel = 'Feeding to Building';
  }

  const batteryInputWatts = inverterOutWatts * batteryShare;
  const batteryChargeWatts = Number((batteryInputWatts * batteryChargeEff).toFixed(1));
  const batteryLossWatts = Number((batteryInputWatts - batteryChargeWatts).toFixed(1));
  const buildingGridWatts = Number((inverterOutWatts - batteryInputWatts).toFixed(1));

  const delivered = batteryChargeWatts + buildingGridWatts;
  const netEfficiencyPct = rawMachinesWatts > 0 ? Number(((delivered / rawMachinesWatts) * 100).toFixed(1)) : 0;

  return {
    rawMachinesWatts: Number(rawMachinesWatts.toFixed(1)),
    dcBusWatts,
    dcBusLossWatts,
    inverterOutWatts,
    inverterLossWatts,
    batteryChargeWatts,
    batteryLossWatts,
    buildingGridWatts,
    netEfficiencyPct,
    gridStatusLabel,
  };
}

export function evaluateMemberBadges(member: {
  allTimeKwh: number;
  personalBestWatts: number;
  streakDays: number;
  sessionsCompleted: number;
  weeklyRank?: number;
}): BadgeCode[] {
  const badges: BadgeCode[] = [];
  if (member.allTimeKwh >= 100) badges.push('power_user');
  if (member.personalBestWatts > 500) badges.push('high_voltage');
  if (member.streakDays >= 7) badges.push('on_fire');
  if (member.weeklyRank !== undefined && member.weeklyRank <= 10) badges.push('eco_warrior');
  if (member.sessionsCompleted >= 50) badges.push('iron_generator');
  return badges;
}

export function buildAnalyticsCsv(rows: DailyImpactRecord[], currency: CurrencyCode): string {
  const header = ['Date', 'Total_kWh', 'CO2_Offset_kg', 'Trees_Equivalent', `Cost_Saved_${currency}`, 'Peak_kW', 'Peak_Time'];
  const lines = [header.join(',')];
  for (const row of rows) {
    lines.push([
      row.date,
      row.totalKwh.toFixed(2),
      row.co2OffsetKg.toFixed(2),
      row.treesEquivalent.toFixed(1),
      row.costSaved.toFixed(2),
      row.peakKw.toFixed(2),
      `"${row.peakTime.replace(/"/g, '""')}"`,
    ].join(','));
  }
  return lines.join('\n');
}

export interface WorkoutHourlySpec {
  type: EquipmentType;
  label: string;
  minWhPerHour: number;
  avgWhPerHour: number;
  maxWhPerHour: number;
  avgKwhPerHour: number;
  typicalPace: string;
}

export const WORKOUT_HOURLY_SPECS: Record<EquipmentType, WorkoutHourlySpec> = {
  bike: {
    type: 'bike',
    label: 'Stationary Bike',
    minWhPerHour: 150,
    avgWhPerHour: 240,
    maxWhPerHour: 450,
    avgKwhPerHour: 0.24,
    typicalPace: '85–95 RPM sustained spin',
  },
  rower: {
    type: 'rower',
    label: 'Rowing Machine',
    minWhPerHour: 140,
    avgWhPerHour: 215,
    maxWhPerHour: 380,
    avgKwhPerHour: 0.215,
    typicalPace: '24–28 strokes/min steady pull',
  },
  treadmill: {
    type: 'treadmill',
    label: 'Treadmill',
    minWhPerHour: 110,
    avgWhPerHour: 175,
    maxWhPerHour: 320,
    avgKwhPerHour: 0.175,
    typicalPace: '8.5–10.5 km/h at 3% incline',
  },
  stair_climber: {
    type: 'stair_climber',
    label: 'Stair Climber',
    minWhPerHour: 120,
    avgWhPerHour: 168,
    maxWhPerHour: 300,
    avgKwhPerHour: 0.168,
    typicalPace: '65–80 steps/min vertical climb',
  },
  elliptical: {
    type: 'elliptical',
    label: 'Elliptical',
    minWhPerHour: 90,
    avgWhPerHour: 145,
    maxWhPerHour: 260,
    avgKwhPerHour: 0.145,
    typicalPace: '130–150 strides/min',
  },
  cable: {
    type: 'cable',
    label: 'Cable Pull',
    minWhPerHour: 45,
    avgWhPerHour: 84,
    maxWhPerHour: 180,
    avgKwhPerHour: 0.084,
    typicalPace: '30–45 kg functional sets',
  },
  arm_ergometer: {
    type: 'arm_ergometer',
    label: 'Arm Ergometer',
    minWhPerHour: 35,
    avgWhPerHour: 68,
    maxWhPerHour: 140,
    avgKwhPerHour: 0.068,
    typicalPace: '70–85 RPM upper-body crank',
  },
};

export interface WorkoutSessionLog {
  id: string;
  machineId: string;
  machineName: string;
  workoutType: EquipmentType;
  memberName: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm or 'Live'
  date: string; // YYYY-MM-DD
  durationSec: number;
  energyWh: number;
  energyKwh: number;
  avgWatts: number;
  whPerHour: number;
  kwhPerHour: number;
  isLive: boolean;
}

export interface MonthlyKwhSummary {
  monthKey: string; // YYYY-MM
  label: string; // e.g., Nov 2026
  totalKwh: number;
  avgDailyKwh: number;
  co2OffsetKg: number;
  costSaved: number;
  daysRecorded: number;
}

export function calculatePerHourYield(
  energyWh: number,
  durationSec: number,
): { whPerHour: number; kwhPerHour: number } {
  if (!Number.isFinite(energyWh) || !Number.isFinite(durationSec) || energyWh <= 0 || durationSec <= 0) {
    return { whPerHour: 0, kwhPerHour: 0 };
  }
  const hours = durationSec / 3600;
  const whPerHour = Number((energyWh / hours).toFixed(1));
  const kwhPerHour = Number((whPerHour / 1000).toFixed(3));
  return { whPerHour, kwhPerHour };
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function aggregateMonthlyKwhYield(rows: DailyImpactRecord[]): MonthlyKwhSummary[] {
  const map = new Map<
    string,
    { totalKwh: number; co2OffsetKg: number; costSaved: number; daysRecorded: number }
  >();

  for (const row of rows) {
    const key = row.date.slice(0, 7);
    const prev = map.get(key) ?? { totalKwh: 0, co2OffsetKg: 0, costSaved: 0, daysRecorded: 0 };
    prev.totalKwh += row.totalKwh;
    prev.co2OffsetKg += row.co2OffsetKg;
    prev.costSaved += row.costSaved;
    prev.daysRecorded += 1;
    map.set(key, prev);
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, val]) => {
      const [yearStr, monthStr] = monthKey.split('-');
      const monthIdx = Math.max(0, Math.min(11, Number(monthStr) - 1));
      const label = `${MONTH_NAMES[monthIdx]} ${yearStr}`;
      return {
        monthKey,
        label,
        totalKwh: Number(val.totalKwh.toFixed(1)),
        avgDailyKwh: Number((val.totalKwh / Math.max(1, val.daysRecorded)).toFixed(1)),
        co2OffsetKg: Number(val.co2OffsetKg.toFixed(1)),
        costSaved: Number(val.costSaved.toFixed(2)),
        daysRecorded: val.daysRecorded,
      };
    });
}

