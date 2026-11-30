import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  aggregateMonthlyKwhYield,
  calculateCo2OffsetKg,
  calculateCostSaved,
  calculateEnergyFlow,
  calculatePerHourYield,
  calculateTreesEquivalent,
  evaluateMemberBadges,
  type CurrencyCode,
  type DailyImpactRecord,
  type EnergyFlowSummary,
  type EquipmentType,
  type FacilitySettings,
  type FloorZone,
  type GridMode,
  type GymMachine,
  type LeaderboardMember,
  type MachineIssue,
  type MachineStatus,
  type MonthlyKwhSummary,
  type WorkoutSessionLog,
} from '../src/shared/energy.ts';

export interface FacilityUser {
  id: string;
  name: string;
  email: string;
  role: 'member' | 'trainer' | 'staff';
  status: 'active' | 'suspended';
  joinedDate: string;
  totalKwh: number;
}

export interface PersistedState {
  adminCredentialHash: string | null;
  settings: FacilitySettings;
  machines: GymMachine[];
  issues: MachineIssue[];
  leaderboard: LeaderboardMember[];
  facilityUsers: FacilityUser[];
  dailyImpact: DailyImpactRecord[];
  todayKwh: number;
  todayPeakKw: number;
  todayPeakTime: string;
  todayHourlyKwh: { hour: string; kwh: number }[];
  todaySparklineKw: number[];
  heatmapMatrix: number[][]; // 7 days (Mon..Sun) x 24 hours
  completedWorkouts: WorkoutSessionLog[];
}

export interface TelemetryTickPayload {
  timestamp: string;
  todayKwh: number;
  todayPeakKw: number;
  todayPeakTime: string;
  totalCurrentKw: number;
  activeMachinesCount: number;
  totalMachinesCount: number;
  batterySocPct: number;
  energyFlow: EnergyFlowSummary;
  todaySparklineKw: number[];
  machines: Array<{
    id: string;
    watts: number;
    voltage: number;
    current: number;
    frequency: number;
    powerFactor: number;
    efficiencyPct: number;
    sessionDurationSec: number;
    sessionWh: number;
    status: MachineStatus;
    isActive: boolean;
    currentUser: string | null;
    history10s: number[];
  }>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STATE_FILE = path.join(DATA_DIR, 'kineticfit-state.json');

function createSeedDailyImpact(settings: FacilitySettings): DailyImpactRecord[] {
  const rows: DailyImpactRecord[] = [];
  const baseDate = new Date('2026-11-30T12:00:00Z');
  for (let i = 364; i >= 1; i--) {
    const d = new Date(baseDate.getTime() - i * 86400_000);
    const iso = d.toISOString().slice(0, 10);
    const dayOfWeek = d.getUTCDay();
    const weekendFactor = dayOfWeek === 0 || dayOfWeek === 6 ? 1.18 : 1.0;
    const wave = Math.sin(i * 0.23) * 8 + Math.cos(i * 0.07) * 6;
    const totalKwh = Number(Math.max(24, (46 + wave) * weekendFactor).toFixed(2));
    const co2OffsetKg = calculateCo2OffsetKg(totalKwh, settings.emissionFactorKgPerKwh);
    const treesEquivalent = calculateTreesEquivalent(co2OffsetKg);
    const costSaved = calculateCostSaved(totalKwh, settings.tariffRate);
    const peakKw = Number((2.6 + ((i % 9) * 0.14) + (weekendFactor > 1 ? 0.3 : 0)).toFixed(2));
    const peakHour = 17 + (i % 3);
    rows.push({
      date: iso,
      totalKwh,
      co2OffsetKg,
      treesEquivalent,
      costSaved,
      peakKw,
      peakTime: `${String(peakHour).padStart(2, '0')}:${String((i * 11) % 60).padStart(2, '0')}`,
    });
  }
  return rows;
}

function createSeedHeatmap(): number[][] {
  const matrix: number[][] = [];
  for (let day = 0; day < 7; day++) {
    const hours: number[] = [];
    const isWeekend = day >= 5;
    for (let hr = 0; hr < 24; hr++) {
      let kwh = 0.08;
      if (hr >= 5 && hr <= 9) {
        kwh = isWeekend ? 2.4 + (hr - 5) * 0.45 : 3.4 + Math.sin(hr - 5) * 1.1;
      } else if (hr >= 10 && hr <= 15) {
        kwh = isWeekend ? 2.9 : 1.65 + (hr % 3) * 0.25;
      } else if (hr >= 16 && hr <= 20) {
        kwh = isWeekend ? 3.1 : 4.2 + Math.cos(hr - 18) * 0.85;
      } else if (hr >= 21 && hr <= 22) {
        kwh = 1.2;
      }
      hours.push(Number((kwh + ((day + hr) % 4) * 0.12).toFixed(2)));
    }
    matrix.push(hours);
  }
  return matrix;
}

function createSeedMachines(): GymMachine[] {
  const makeSessions = (baseWatts: number, seedLabel: string) => [
    {
      id: crypto.randomUUID(),
      startedAt: '2026-11-30T06:15:00Z',
      durationSec: 2140,
      totalWh: Math.round((baseWatts * 2140) / 3600),
      avgWatts: baseWatts,
      peakWatts: Math.round(baseWatts * 1.48),
      efficiencyPct: 92.4,
      memberLabel: seedLabel,
    },
    {
      id: crypto.randomUUID(),
      startedAt: '2026-11-29T18:10:00Z',
      durationSec: 2700,
      totalWh: Math.round((baseWatts * 0.94 * 2700) / 3600),
      avgWatts: Math.round(baseWatts * 0.94),
      peakWatts: Math.round(baseWatts * 1.38),
      efficiencyPct: 91.8,
      memberLabel: 'Rohan M.',
    },
    {
      id: crypto.randomUUID(),
      startedAt: '2026-11-28T07:45:00Z',
      durationSec: 1850,
      totalWh: Math.round((baseWatts * 1.05 * 1850) / 3600),
      avgWatts: Math.round(baseWatts * 1.05),
      peakWatts: Math.round(baseWatts * 1.52),
      efficiencyPct: 93.1,
      memberLabel: 'Maya K.',
    },
    {
      id: crypto.randomUUID(),
      startedAt: '2026-11-27T17:30:00Z',
      durationSec: 2400,
      totalWh: Math.round((baseWatts * 0.89 * 2400) / 3600),
      avgWatts: Math.round(baseWatts * 0.89),
      peakWatts: Math.round(baseWatts * 1.31),
      efficiencyPct: 90.6,
      memberLabel: 'Elena R.',
    },
  ];

  return [
    {
      id: 'tm-01',
      name: 'Strider Pro TM-01',
      type: 'treadmill',
      floorZone: 'cardio',
      ratedMaxWatts: 380,
      installationDate: '2025-03-14',
      lastMaintenance: '2026-10-18',
      nextMaintenance: '2027-01-18',
      isActive: true,
      status: 'active',
      mqttTopic: 'gym/floor1/treadmill/001',
      calibrationFactor: 1.0,
      coords: { x: 140, y: 120 },
      currentUser: 'Ananya Sharma',
      watts: 184,
      voltage: 48.2,
      current: 3.82,
      frequency: 50.0,
      powerFactor: 0.97,
      efficiencyPct: 92.6,
      sessionDurationSec: 1420,
      sessionWh: 71.4,
      history10s: [172, 176, 180, 179, 185, 188, 182, 186, 183, 184],
      historicalSessions: makeSessions(178, 'Ananya S.'),
      tips: [
        {
          id: 'tip-1',
          author: 'Ananya Sharma',
          text: 'Maintaining a 4% incline at 9.5 km/h keeps output steady above 180W.',
          createdAt: '2026-11-24T09:15:00Z',
        },
      ],
    },
    {
      id: 'tm-02',
      name: 'Strider Pro TM-02',
      type: 'treadmill',
      floorZone: 'cardio',
      ratedMaxWatts: 380,
      installationDate: '2025-03-14',
      lastMaintenance: '2026-10-18',
      nextMaintenance: '2027-01-18',
      isActive: true,
      status: 'active',
      mqttTopic: 'gym/floor1/treadmill/002',
      calibrationFactor: 1.0,
      coords: { x: 250, y: 120 },
      currentUser: 'Vikram Nair',
      watts: 142,
      voltage: 47.9,
      current: 2.96,
      frequency: 50.0,
      powerFactor: 0.96,
      efficiencyPct: 91.4,
      sessionDurationSec: 980,
      sessionWh: 38.2,
      history10s: [135, 138, 141, 144, 140, 143, 145, 141, 140, 142],
      historicalSessions: makeSessions(145, 'Vikram N.'),
      tips: [],
    },
    {
      id: 'tm-03',
      name: 'Strider Pro TM-03',
      type: 'treadmill',
      floorZone: 'cardio',
      ratedMaxWatts: 380,
      installationDate: '2025-04-02',
      lastMaintenance: '2026-11-02',
      nextMaintenance: '2027-02-02',
      isActive: true,
      status: 'idle',
      mqttTopic: 'gym/floor1/treadmill/003',
      calibrationFactor: 1.0,
      coords: { x: 360, y: 120 },
      currentUser: null,
      watts: 12,
      voltage: 48.0,
      current: 0.25,
      frequency: 50.0,
      powerFactor: 0.91,
      efficiencyPct: 88.2,
      sessionDurationSec: 0,
      sessionWh: 0,
      history10s: [12, 11, 12, 13, 12, 12, 11, 12, 12, 12],
      historicalSessions: makeSessions(152, 'Priya T.'),
      tips: [],
    },
    {
      id: 'tm-04',
      name: 'Strider Pro TM-04',
      type: 'treadmill',
      floorZone: 'cardio',
      ratedMaxWatts: 380,
      installationDate: '2025-04-02',
      lastMaintenance: '2026-09-12',
      nextMaintenance: '2026-12-12',
      isActive: false,
      status: 'maintenance',
      mqttTopic: 'gym/floor1/treadmill/004',
      calibrationFactor: 0.98,
      coords: { x: 470, y: 120 },
      currentUser: null,
      watts: 0,
      voltage: 0,
      current: 0,
      frequency: 0,
      powerFactor: 0,
      efficiencyPct: 0,
      sessionDurationSec: 0,
      sessionWh: 0,
      history10s: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      historicalSessions: makeSessions(164, 'Kabir D.'),
      tips: [],
    },
    {
      id: 'bk-01',
      name: 'VoltCycle Spin BK-01',
      type: 'bike',
      floorZone: 'cardio',
      ratedMaxWatts: 550,
      installationDate: '2025-01-20',
      lastMaintenance: '2026-11-10',
      nextMaintenance: '2027-02-10',
      isActive: true,
      status: 'active',
      mqttTopic: 'gym/floor1/bike/001',
      calibrationFactor: 1.0,
      coords: { x: 140, y: 270 },
      currentUser: 'Elena Rostova',
      watts: 268,
      voltage: 49.4,
      current: 5.42,
      frequency: 50.0,
      powerFactor: 0.98,
      efficiencyPct: 95.1,
      sessionDurationSec: 1940,
      sessionWh: 141.6,
      history10s: [252, 258, 261, 266, 270, 274, 269, 265, 271, 268],
      historicalSessions: makeSessions(255, 'Elena R.'),
      tips: [
        {
          id: 'tip-2',
          author: 'Elena Rostova',
          text: '90 RPM at resistance level 14 gives the cleanest torque curve without knee fatigue.',
          createdAt: '2026-11-28T17:40:00Z',
        },
      ],
    },
    {
      id: 'bk-02',
      name: 'VoltCycle Spin BK-02',
      type: 'bike',
      floorZone: 'cardio',
      ratedMaxWatts: 550,
      installationDate: '2025-01-20',
      lastMaintenance: '2026-11-10',
      nextMaintenance: '2027-02-10',
      isActive: true,
      status: 'active',
      mqttTopic: 'gym/floor1/bike/002',
      calibrationFactor: 1.0,
      coords: { x: 250, y: 270 },
      currentUser: 'Arjun Patel',
      watts: 214,
      voltage: 48.9,
      current: 4.38,
      frequency: 50.0,
      powerFactor: 0.98,
      efficiencyPct: 94.3,
      sessionDurationSec: 1185,
      sessionWh: 69.8,
      history10s: [208, 211, 215, 219, 217, 212, 214, 216, 213, 214],
      historicalSessions: makeSessions(218, 'Arjun P.'),
      tips: [],
    },
    {
      id: 'bk-03',
      name: 'VoltCycle Spin BK-03',
      type: 'bike',
      floorZone: 'cardio',
      ratedMaxWatts: 550,
      installationDate: '2025-02-11',
      lastMaintenance: '2026-10-29',
      nextMaintenance: '2027-01-29',
      isActive: true,
      status: 'active',
      mqttTopic: 'gym/floor1/bike/003',
      calibrationFactor: 1.0,
      coords: { x: 360, y: 270 },
      currentUser: 'Maya Kapoor',
      watts: 86,
      voltage: 47.6,
      current: 1.81,
      frequency: 50.0,
      powerFactor: 0.95,
      efficiencyPct: 91.0,
      sessionDurationSec: 640,
      sessionWh: 15.1,
      history10s: [82, 84, 88, 85, 87, 89, 86, 84, 85, 86],
      historicalSessions: makeSessions(175, 'Maya K.'),
      tips: [],
    },
    {
      id: 'el-01',
      name: 'ArcMotion Elliptical EL-01',
      type: 'elliptical',
      floorZone: 'cardio',
      ratedMaxWatts: 340,
      installationDate: '2025-05-09',
      lastMaintenance: '2026-11-05',
      nextMaintenance: '2027-02-05',
      isActive: true,
      status: 'active',
      mqttTopic: 'gym/floor1/elliptical/001',
      calibrationFactor: 1.0,
      coords: { x: 470, y: 270 },
      currentUser: 'Siddharth Rao',
      watts: 156,
      voltage: 48.1,
      current: 3.24,
      frequency: 50.0,
      powerFactor: 0.96,
      efficiencyPct: 92.1,
      sessionDurationSec: 1560,
      sessionWh: 66.8,
      history10s: [148, 151, 154, 158, 155, 153, 157, 159, 154, 156],
      historicalSessions: makeSessions(150, 'Siddharth R.'),
      tips: [],
    },
    {
      id: 'el-02',
      name: 'ArcMotion Elliptical EL-02',
      type: 'elliptical',
      floorZone: 'cardio',
      ratedMaxWatts: 340,
      installationDate: '2025-05-09',
      lastMaintenance: '2026-11-05',
      nextMaintenance: '2027-02-05',
      isActive: true,
      status: 'active',
      mqttTopic: 'gym/floor1/elliptical/002',
      calibrationFactor: 1.0,
      coords: { x: 140, y: 420 },
      currentUser: 'Neha Verma',
      watts: 78,
      voltage: 47.4,
      current: 1.65,
      frequency: 50.0,
      powerFactor: 0.94,
      efficiencyPct: 89.8,
      sessionDurationSec: 890,
      sessionWh: 19.2,
      history10s: [74, 76, 79, 81, 77, 75, 78, 80, 77, 78],
      historicalSessions: makeSessions(132, 'Neha V.'),
      tips: [],
    },
    {
      id: 'rw-01',
      name: 'HydroPull Rower RW-01',
      type: 'rower',
      floorZone: 'endurance',
      ratedMaxWatts: 460,
      installationDate: '2025-02-18',
      lastMaintenance: '2026-10-25',
      nextMaintenance: '2027-01-25',
      isActive: true,
      status: 'active',
      mqttTopic: 'gym/floor1/rower/001',
      calibrationFactor: 1.0,
      coords: { x: 650, y: 130 },
      currentUser: 'Devika Menon',
      watts: 232,
      voltage: 49.0,
      current: 4.73,
      frequency: 50.0,
      powerFactor: 0.97,
      efficiencyPct: 93.8,
      sessionDurationSec: 1230,
      sessionWh: 78.9,
      history10s: [215, 238, 224, 241, 229, 236, 226, 239, 228, 232],
      historicalSessions: makeSessions(220, 'Devika M.'),
      tips: [
        {
          id: 'tip-3',
          author: 'Devika Menon',
          text: 'Damper at 6 with steady 26 strokes/min harvests more consistent Wh than erratic sprints.',
          createdAt: '2026-11-26T18:20:00Z',
        },
      ],
    },
    {
      id: 'rw-02',
      name: 'HydroPull Rower RW-02',
      type: 'rower',
      floorZone: 'endurance',
      ratedMaxWatts: 460,
      installationDate: '2025-02-18',
      lastMaintenance: '2026-10-25',
      nextMaintenance: '2027-01-25',
      isActive: true,
      status: 'active',
      mqttTopic: 'gym/floor1/rower/002',
      calibrationFactor: 1.0,
      coords: { x: 820, y: 130 },
      currentUser: 'Liam OConnor',
      watts: 196,
      voltage: 48.6,
      current: 4.03,
      frequency: 50.0,
      powerFactor: 0.97,
      efficiencyPct: 93.1,
      sessionDurationSec: 1050,
      sessionWh: 56.4,
      history10s: [188, 204, 192, 201, 194, 199, 191, 198, 195, 196],
      historicalSessions: makeSessions(195, 'Liam O.'),
      tips: [],
    },
    {
      id: 'sc-01',
      name: 'ApexClimb Stair SC-01',
      type: 'stair_climber',
      floorZone: 'endurance',
      ratedMaxWatts: 420,
      installationDate: '2025-06-01',
      lastMaintenance: '2026-11-12',
      nextMaintenance: '2027-02-12',
      isActive: true,
      status: 'active',
      mqttTopic: 'gym/floor1/stair/001',
      calibrationFactor: 1.0,
      coords: { x: 735, y: 265 },
      currentUser: 'Zoya Khan',
      watts: 168,
      voltage: 48.3,
      current: 3.48,
      frequency: 50.0,
      powerFactor: 0.96,
      efficiencyPct: 91.7,
      sessionDurationSec: 810,
      sessionWh: 37.5,
      history10s: [162, 165, 168, 171, 169, 166, 167, 170, 166, 168],
      historicalSessions: makeSessions(166, 'Zoya K.'),
      tips: [],
    },
    {
      id: 'cp-01',
      name: 'DynamoRack Cable CP-01',
      type: 'cable',
      floorZone: 'strength',
      ratedMaxWatts: 320,
      installationDate: '2025-07-15',
      lastMaintenance: '2026-11-01',
      nextMaintenance: '2027-02-01',
      isActive: true,
      status: 'active',
      mqttTopic: 'gym/floor1/cable/001',
      calibrationFactor: 1.0,
      coords: { x: 660, y: 420 },
      currentUser: 'Marcus Vance',
      watts: 64,
      voltage: 47.2,
      current: 1.36,
      frequency: 50.0,
      powerFactor: 0.92,
      efficiencyPct: 87.9,
      sessionDurationSec: 720,
      sessionWh: 12.6,
      history10s: [42, 88, 56, 79, 44, 92, 58, 76, 48, 64],
      historicalSessions: makeSessions(84, 'Marcus V.'),
      tips: [],
    },
    {
      id: 'ae-01',
      name: 'TorqueArm Ergo AE-01',
      type: 'arm_ergometer',
      floorZone: 'strength',
      ratedMaxWatts: 260,
      installationDate: '2025-07-15',
      lastMaintenance: '2026-11-01',
      nextMaintenance: '2027-02-01',
      isActive: true,
      status: 'active',
      mqttTopic: 'gym/floor1/ergo/001',
      calibrationFactor: 1.0,
      coords: { x: 830, y: 420 },
      currentUser: 'Tara Iyer',
      watts: 38,
      voltage: 46.9,
      current: 0.81,
      frequency: 50.0,
      powerFactor: 0.91,
      efficiencyPct: 86.4,
      sessionDurationSec: 495,
      sessionWh: 5.2,
      history10s: [35, 37, 40, 39, 36, 38, 41, 37, 39, 38],
      historicalSessions: makeSessions(68, 'Tara I.'),
      tips: [],
    },
  ];
}

function createSeedLeaderboard(): LeaderboardMember[] {
  const raw = [
    {
      id: 'mem-1',
      name: 'Elena Rostova',
      role: 'trainer' as const,
      avatarUrl: '/src/assets/images/avatar_athlete_1_1796057516974.jpg',
      dailyKwh: 0.84,
      weeklyKwh: 5.92,
      monthlyKwh: 23.4,
      allTimeKwh: 186.4,
      avgWatts: 248,
      sessionsCompleted: 89,
      streakDays: 14,
      personalBestWatts: 562,
    },
    {
      id: 'mem-2',
      name: 'Arjun Patel',
      role: 'member' as const,
      avatarUrl: '/src/assets/images/avatar_athlete_2_1796057517454.jpg',
      dailyKwh: 0.72,
      weeklyKwh: 5.14,
      monthlyKwh: 20.1,
      allTimeKwh: 142.8,
      avgWatts: 224,
      sessionsCompleted: 74,
      streakDays: 11,
      personalBestWatts: 534,
    },
    {
      id: 'mem-3',
      name: 'Ananya Sharma',
      role: 'trainer' as const,
      avatarUrl: '/src/assets/images/avatar_athlete_3_1796057517690.jpg',
      dailyKwh: 0.65,
      weeklyKwh: 4.48,
      monthlyKwh: 18.7,
      allTimeKwh: 128.5,
      avgWatts: 198,
      sessionsCompleted: 63,
      streakDays: 9,
      personalBestWatts: 486,
    },
    {
      id: 'mem-4',
      name: 'Devika Menon',
      role: 'member' as const,
      dailyKwh: 0.59,
      weeklyKwh: 4.12,
      monthlyKwh: 16.9,
      allTimeKwh: 112.0,
      avgWatts: 215,
      sessionsCompleted: 55,
      streakDays: 8,
      personalBestWatts: 518,
    },
    {
      id: 'mem-5',
      name: 'Vikram Nair',
      role: 'member' as const,
      dailyKwh: 0.52,
      weeklyKwh: 3.74,
      monthlyKwh: 14.8,
      allTimeKwh: 94.2,
      avgWatts: 182,
      sessionsCompleted: 51,
      streakDays: 7,
      personalBestWatts: 445,
    },
    {
      id: 'mem-6',
      name: 'Liam OConnor',
      role: 'member' as const,
      dailyKwh: 0.48,
      weeklyKwh: 3.35,
      monthlyKwh: 13.4,
      allTimeKwh: 82.7,
      avgWatts: 194,
      sessionsCompleted: 42,
      streakDays: 5,
      personalBestWatts: 508,
    },
    {
      id: 'mem-7',
      name: 'Siddharth Rao',
      role: 'member' as const,
      dailyKwh: 0.43,
      weeklyKwh: 2.98,
      monthlyKwh: 11.9,
      allTimeKwh: 74.1,
      avgWatts: 164,
      sessionsCompleted: 39,
      streakDays: 6,
      personalBestWatts: 390,
    },
    {
      id: 'mem-8',
      name: 'Zoya Khan',
      role: 'member' as const,
      dailyKwh: 0.39,
      weeklyKwh: 2.64,
      monthlyKwh: 10.6,
      allTimeKwh: 68.3,
      avgWatts: 171,
      sessionsCompleted: 36,
      streakDays: 4,
      personalBestWatts: 412,
    },
    {
      id: 'mem-9',
      name: 'Maya Kapoor',
      role: 'member' as const,
      dailyKwh: 0.31,
      weeklyKwh: 2.18,
      monthlyKwh: 9.2,
      allTimeKwh: 54.6,
      avgWatts: 146,
      sessionsCompleted: 31,
      streakDays: 7,
      personalBestWatts: 368,
    },
    {
      id: 'mem-10',
      name: 'Marcus Vance',
      role: 'staff' as const,
      dailyKwh: 0.27,
      weeklyKwh: 1.95,
      monthlyKwh: 8.1,
      allTimeKwh: 47.2,
      avgWatts: 138,
      sessionsCompleted: 27,
      streakDays: 3,
      personalBestWatts: 344,
    },
    {
      id: 'mem-11',
      name: 'Neha Verma',
      role: 'member' as const,
      dailyKwh: 0.22,
      weeklyKwh: 1.62,
      monthlyKwh: 6.9,
      allTimeKwh: 38.4,
      avgWatts: 126,
      sessionsCompleted: 21,
      streakDays: 2,
      personalBestWatts: 295,
    },
    {
      id: 'mem-12',
      name: 'Tara Iyer',
      role: 'member' as const,
      dailyKwh: 0.19,
      weeklyKwh: 1.41,
      monthlyKwh: 5.8,
      allTimeKwh: 29.5,
      avgWatts: 112,
      sessionsCompleted: 18,
      streakDays: 4,
      personalBestWatts: 274,
    },
  ];

  return raw.map((m, idx) => ({
    ...m,
    badges: evaluateMemberBadges({
      allTimeKwh: m.allTimeKwh,
      personalBestWatts: m.personalBestWatts,
      streakDays: m.streakDays,
      sessionsCompleted: m.sessionsCompleted,
      weeklyRank: idx + 1,
    }),
  }));
}

function createInitialState(): PersistedState {
  const settings: FacilitySettings = {
    facilityName: 'KineticFit Flagship Studio',
    tariffRate: 0.18,
    currency: 'USD',
    emissionFactorKgPerKwh: 0.82,
    offlineThresholdHours: 24,
    alertEmail: 'facilities@kineticfit.studio',
    gridMode: 'auto',
    batterySocPct: 68.4,
    batteryCapacityKwh: 80,
  };

  const machines = createSeedMachines();
  const leaderboard = createSeedLeaderboard();

  const issues: MachineIssue[] = [
    {
      id: 'iss-1',
      machineId: 'tm-04',
      machineName: 'Strider Pro TM-04',
      severity: 'critical',
      description: 'Belt tension encoder showing intermittent optical slip above 10 km/h; locked for scheduled bearing alignment.',
      reportedBy: 'Facility Engineering',
      status: 'open',
      createdAt: '2026-11-29T14:20:00Z',
    },
    {
      id: 'iss-2',
      machineId: 'cp-01',
      machineName: 'DynamoRack Cable CP-01',
      severity: 'low',
      description: 'Pulley return spring slightly noisy on eccentric phase; lubrication scheduled.',
      reportedBy: 'Marcus Vance',
      status: 'open',
      createdAt: '2026-11-30T07:05:00Z',
    },
  ];

  const facilityUsers: FacilityUser[] = leaderboard.map((m, idx) => ({
    id: m.id,
    name: m.name,
    email: `${m.name.toLowerCase().replace(/\s+/g, '.')}@kineticfit.studio`,
    role: m.role,
    status: 'active',
    joinedDate: `2025-0${(idx % 8) + 1}-15`,
    totalKwh: m.allTimeKwh,
  }));

  const todayHourlyKwh = [
    { hour: '05:00', kwh: 2.4 },
    { hour: '06:00', kwh: 4.8 },
    { hour: '07:00', kwh: 6.3 },
    { hour: '08:00', kwh: 5.9 },
    { hour: '09:00', kwh: 3.7 },
    { hour: '10:00', kwh: 2.1 },
    { hour: '11:00', kwh: 1.8 },
    { hour: '12:00', kwh: 2.9 },
    { hour: '13:00', kwh: 2.2 },
    { hour: '14:00', kwh: 1.9 },
    { hour: '15:00', kwh: 2.6 },
    { hour: '16:00', kwh: 4.2 },
  ];

  const todayKwh = Number(todayHourlyKwh.reduce((acc, h) => acc + h.kwh, 0).toFixed(3));

  return {
    adminCredentialHash: null,
    settings,
    machines,
    issues,
    leaderboard,
    facilityUsers,
    dailyImpact: createSeedDailyImpact(settings),
    todayKwh,
    todayPeakKw: 2.84,
    todayPeakTime: '07:42',
    todayHourlyKwh,
    todaySparklineKw: [1.42, 1.58, 1.65, 1.71, 1.69, 1.78, 1.84, 1.79, 1.74, 1.81, 1.76, 1.71],
    heatmapMatrix: createSeedHeatmap(),
    completedWorkouts: createSeedCompletedWorkouts(),
  };
}

function createSeedCompletedWorkouts(): WorkoutSessionLog[] {
  const entries: Array<{
    id: string;
    machineId: string;
    machineName: string;
    workoutType: EquipmentType;
    memberName: string;
    startTime: string;
    endTime: string;
    date: string;
    durationSec: number;
    avgWatts: number;
  }> = [
    {
      id: 'wk-101',
      machineId: 'bk-01',
      machineName: 'VoltCycle Spin BK-01',
      workoutType: 'bike',
      memberName: 'Elena Rostova',
      startTime: '06:00',
      endTime: '06:48',
      date: '2026-11-30',
      durationSec: 2880,
      avgWatts: 256,
    },
    {
      id: 'wk-102',
      machineId: 'rw-01',
      machineName: 'HydroPull Rower RW-01',
      workoutType: 'rower',
      memberName: 'Devika Menon',
      startTime: '06:15',
      endTime: '06:55',
      date: '2026-11-30',
      durationSec: 2400,
      avgWatts: 224,
    },
    {
      id: 'wk-103',
      machineId: 'tm-01',
      machineName: 'Strider Pro TM-01',
      workoutType: 'treadmill',
      memberName: 'Ananya Sharma',
      startTime: '06:30',
      endTime: '07:15',
      date: '2026-11-30',
      durationSec: 2700,
      avgWatts: 186,
    },
    {
      id: 'wk-104',
      machineId: 'sc-01',
      machineName: 'ApexClimb Stair SC-01',
      workoutType: 'stair_climber',
      memberName: 'Zoya Khan',
      startTime: '07:00',
      endTime: '07:35',
      date: '2026-11-30',
      durationSec: 2100,
      avgWatts: 174,
    },
    {
      id: 'wk-105',
      machineId: 'bk-02',
      machineName: 'VoltCycle Spin BK-02',
      workoutType: 'bike',
      memberName: 'Arjun Patel',
      startTime: '07:10',
      endTime: '07:55',
      date: '2026-11-30',
      durationSec: 2700,
      avgWatts: 232,
    },
    {
      id: 'wk-106',
      machineId: 'el-01',
      machineName: 'ArcMotion Elliptical EL-01',
      workoutType: 'elliptical',
      memberName: 'Siddharth Rao',
      startTime: '07:20',
      endTime: '08:02',
      date: '2026-11-30',
      durationSec: 2520,
      avgWatts: 152,
    },
    {
      id: 'wk-107',
      machineId: 'cp-01',
      machineName: 'DynamoRack Cable CP-01',
      workoutType: 'cable',
      memberName: 'Marcus Vance',
      startTime: '07:45',
      endTime: '08:15',
      date: '2026-11-30',
      durationSec: 1800,
      avgWatts: 88,
    },
    {
      id: 'wk-108',
      machineId: 'ae-01',
      machineName: 'TorqueArm Ergo AE-01',
      workoutType: 'arm_ergometer',
      memberName: 'Tara Iyer',
      startTime: '08:00',
      endTime: '08:25',
      date: '2026-11-30',
      durationSec: 1500,
      avgWatts: 72,
    },
    {
      id: 'wk-109',
      machineId: 'tm-02',
      machineName: 'Strider Pro TM-02',
      workoutType: 'treadmill',
      memberName: 'Vikram Nair',
      startTime: '08:05',
      endTime: '08:40',
      date: '2026-11-30',
      durationSec: 2100,
      avgWatts: 162,
    },
    {
      id: 'wk-110',
      machineId: 'rw-02',
      machineName: 'HydroPull Rower RW-02',
      workoutType: 'rower',
      memberName: 'Liam OConnor',
      startTime: '08:15',
      endTime: '08:45',
      date: '2026-11-30',
      durationSec: 1800,
      avgWatts: 205,
    },
  ];

  return entries.map((e) => {
    const energyWh = Number(((e.avgWatts * e.durationSec) / 3600).toFixed(1));
    const energyKwh = Number((energyWh / 1000).toFixed(3));
    const { whPerHour, kwhPerHour } = calculatePerHourYield(energyWh, e.durationSec);
    return {
      id: e.id,
      machineId: e.machineId,
      machineName: e.machineName,
      workoutType: e.workoutType,
      memberName: e.memberName,
      startTime: e.startTime,
      endTime: e.endTime,
      date: e.date,
      durationSec: e.durationSec,
      energyWh,
      energyKwh,
      avgWatts: e.avgWatts,
      whPerHour,
      kwhPerHour,
      isLive: false,
    };
  });
}

class KineticStore {
  private state: PersistedState;
  private tickCounter = 0;

  constructor() {
    this.state = this.loadOrSeed();
  }

  private loadOrSeed(): PersistedState {
    try {
      if (fs.existsSync(STATE_FILE)) {
        const raw = fs.readFileSync(STATE_FILE, 'utf8');
        const parsed = JSON.parse(raw) as PersistedState;
        if (parsed && Array.isArray(parsed.machines) && parsed.settings) {
          if (!Array.isArray(parsed.completedWorkouts)) {
            parsed.completedWorkouts = createSeedCompletedWorkouts();
          }
          return parsed;
        }
      }
    } catch (err) {
      console.error('Failed to read persisted store, seeding fresh state:', err);
    }
    const seeded = createInitialState();
    this.save(seeded);
    return seeded;
  }

  private save(nextState = this.state): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmp = `${STATE_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(nextState, null, 2), 'utf8');
      fs.renameSync(tmp, STATE_FILE);
    } catch (err) {
      console.error('Failed to persist store:', err);
    }
  }

  public getState(): PersistedState {
    return this.state;
  }

  public hasAdminCredential(): boolean {
    return Boolean(process.env.ADMIN_PASSCODE?.trim() || this.state.adminCredentialHash);
  }

  public getAdminCredentialHash(): string | null {
    return this.state.adminCredentialHash;
  }

  public setAdminCredentialHash(hash: string): void {
    this.state.adminCredentialHash = hash;
    this.save();
  }

  public tickTelemetry(): TelemetryTickPayload {
    this.tickCounter += 1;
    let totalWatts = 0;
    let activeCount = 0;

    for (let i = 0; i < this.state.machines.length; i++) {
      const m = this.state.machines[i];
      if (!m.isActive || m.status === 'maintenance') {
        m.watts = 0;
        m.voltage = 0;
        m.current = 0;
        m.frequency = 0;
        m.powerFactor = 0;
        m.efficiencyPct = 0;
        m.history10s = [...m.history10s.slice(1), 0];
        continue;
      }

      if (m.status === 'idle') {
        const standby = Number((10 + Math.sin(this.tickCounter * 0.4 + i) * 2).toFixed(1));
        m.watts = standby;
        m.voltage = 48.0;
        m.current = Number((standby / 48.0).toFixed(2));
        m.frequency = 50.0;
        m.powerFactor = 0.91;
        m.efficiencyPct = 88.2;
        m.history10s = [...m.history10s.slice(1), standby];
        totalWatts += standby;
        continue;
      }

      activeCount += 1;
      const cadenceWave =
        Math.sin(this.tickCounter * 0.45 + i * 1.7) * (m.ratedMaxWatts * 0.04) +
        Math.cos(this.tickCounter * 0.19 + i) * (m.ratedMaxWatts * 0.025);
      const minFloor = m.type === 'arm_ergometer' ? 28 : m.type === 'cable' ? 40 : 62;
      const baseWatts = Math.max(minFloor, Math.min(m.ratedMaxWatts * 0.92, m.watts + cadenceWave * 0.35));
      const calibratedWatts = Number((baseWatts * m.calibrationFactor).toFixed(1));

      m.watts = calibratedWatts;
      m.voltage = Number((47.2 + (calibratedWatts / m.ratedMaxWatts) * 2.6).toFixed(2));
      m.current = Number((calibratedWatts / m.voltage).toFixed(2));
      m.frequency = 50.0;
      m.powerFactor = Number(Math.min(0.99, 0.93 + (calibratedWatts / m.ratedMaxWatts) * 0.06).toFixed(2));
      m.efficiencyPct = Number(
        Math.min(96.5, Math.max(85.0, 88.5 + (calibratedWatts / m.ratedMaxWatts) * 7.2)).toFixed(1),
      );
      m.sessionDurationSec += 1;
      m.sessionWh = Number((m.sessionWh + calibratedWatts / 3600).toFixed(2));
      m.history10s = [...m.history10s.slice(1), calibratedWatts];
      totalWatts += calibratedWatts;
    }

    const totalCurrentKw = Number((totalWatts / 1000).toFixed(3));
    const deltaKwh = totalWatts / 3_600_000;
    this.state.todayKwh = Number((this.state.todayKwh + deltaKwh).toFixed(4));

    if (totalCurrentKw > this.state.todayPeakKw) {
      this.state.todayPeakKw = Number(totalCurrentKw.toFixed(2));
      const now = new Date();
      this.state.todayPeakTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    }

    const flow = calculateEnergyFlow(
      this.state.machines,
      this.state.settings.gridMode,
      this.state.settings.batterySocPct,
    );

    const batteryKwhDelta = flow.batteryChargeWatts / 3_600_000;
    const nextSoc =
      this.state.settings.batterySocPct +
      (batteryKwhDelta / Math.max(1, this.state.settings.batteryCapacityKwh)) * 100;
    this.state.settings.batterySocPct = Number(Math.min(99.5, Math.max(18, nextSoc)).toFixed(2));

    if (this.tickCounter % 3 === 0) {
      this.state.todaySparklineKw = [
        ...this.state.todaySparklineKw.slice(1),
        Number(totalCurrentKw.toFixed(2)),
      ];
    }

    // Periodically persist state to disk (every 15 ticks)
    if (this.tickCounter % 15 === 0) {
      this.save();
    }

    return {
      timestamp: new Date().toISOString(),
      todayKwh: Number(this.state.todayKwh.toFixed(2)),
      todayPeakKw: this.state.todayPeakKw,
      todayPeakTime: this.state.todayPeakTime,
      totalCurrentKw,
      activeMachinesCount: activeCount,
      totalMachinesCount: this.state.machines.length,
      batterySocPct: this.state.settings.batterySocPct,
      energyFlow: flow,
      todaySparklineKw: this.state.todaySparklineKw,
      machines: this.state.machines.map((m) => ({
        id: m.id,
        watts: m.watts,
        voltage: m.voltage,
        current: m.current,
        frequency: m.frequency,
        powerFactor: m.powerFactor,
        efficiencyPct: m.efficiencyPct,
        sessionDurationSec: m.sessionDurationSec,
        sessionWh: m.sessionWh,
        status: m.status,
        isActive: m.isActive,
        currentUser: m.currentUser,
        history10s: m.history10s,
      })),
    };
  }

  public getWorkoutLogs(): WorkoutSessionLog[] {
    const now = new Date();
    const todayDate = now.toISOString().slice(0, 10);
    const liveLogs: WorkoutSessionLog[] = this.state.machines
      .filter((m) => m.isActive && m.status === 'active' && m.sessionDurationSec > 0)
      .map((m) => {
        const startDate = new Date(now.getTime() - m.sessionDurationSec * 1000);
        const startTime = `${String(startDate.getHours()).padStart(2, '0')}:${String(startDate.getMinutes()).padStart(2, '0')}`;
        const energyWh = Number(m.sessionWh.toFixed(1));
        const energyKwh = Number((energyWh / 1000).toFixed(3));
        const { whPerHour, kwhPerHour } = calculatePerHourYield(energyWh, m.sessionDurationSec);
        return {
          id: `live-${m.id}`,
          machineId: m.id,
          machineName: m.name,
          workoutType: m.type,
          memberName: m.currentUser || 'Active Member',
          startTime,
          endTime: 'Live',
          date: todayDate,
          durationSec: m.sessionDurationSec,
          energyWh,
          energyKwh,
          avgWatts: Math.round(whPerHour),
          whPerHour,
          kwhPerHour,
          isLive: true,
        };
      });

    return [...liveLogs, ...this.state.completedWorkouts];
  }

  public getMonthlyYieldSummary(): {
    monthlySeries: MonthlyKwhSummary[];
    currentMonthKwh: number;
    currentMonthLabel: string;
    projectedMonthKwh: number;
    monthlyByWorkoutType: Array<{ type: EquipmentType; monthlyKwh: number; sharePct: number }>;
  } {
    const s = this.state.settings;
    const normalizedDaily = this.state.dailyImpact.map((r) => {
      const co2 = calculateCo2OffsetKg(r.totalKwh, s.emissionFactorKgPerKwh);
      return {
        ...r,
        co2OffsetKg: co2,
        treesEquivalent: calculateTreesEquivalent(co2),
        costSaved: calculateCostSaved(r.totalKwh, s.tariffRate),
      };
    });

    // Include today's cumulative generation in the current month
    const todayCo2 = calculateCo2OffsetKg(this.state.todayKwh, s.emissionFactorKgPerKwh);
    const withToday: DailyImpactRecord[] = [
      ...normalizedDaily,
      {
        date: '2026-11-30',
        totalKwh: Number(this.state.todayKwh.toFixed(2)),
        co2OffsetKg: todayCo2,
        treesEquivalent: calculateTreesEquivalent(todayCo2),
        costSaved: calculateCostSaved(this.state.todayKwh, s.tariffRate),
        peakKw: this.state.todayPeakKw,
        peakTime: this.state.todayPeakTime,
      },
    ];

    const monthlySeries = aggregateMonthlyKwhYield(withToday);
    const latestMonth = monthlySeries[monthlySeries.length - 1];
    const currentMonthKwh = latestMonth?.totalKwh ?? 0;
    const currentMonthLabel = latestMonth?.label ?? 'Nov 2026';
    const projectedMonthKwh = latestMonth
      ? Number(
          Math.max(
            latestMonth.totalKwh,
            (latestMonth.totalKwh / Math.max(1, latestMonth.daysRecorded)) * 30,
          ).toFixed(1),
        )
      : 0;

    // Distribute monthly kWh across workout types proportional to machine count & average hourly output
    const weights: Record<EquipmentType, number> = {
      bike: 0.28,
      treadmill: 0.24,
      rower: 0.19,
      elliptical: 0.13,
      stair_climber: 0.09,
      cable: 0.04,
      arm_ergometer: 0.03,
    };
    const monthlyByWorkoutType = (Object.keys(weights) as EquipmentType[]).map((type) => ({
      type,
      monthlyKwh: Number((currentMonthKwh * weights[type]).toFixed(1)),
      sharePct: Math.round(weights[type] * 100),
    }));

    return {
      monthlySeries,
      currentMonthKwh,
      currentMonthLabel,
      projectedMonthKwh,
      monthlyByWorkoutType,
    };
  }

  public getPublicSnapshot() {
    const totalWatts = this.state.machines.reduce(
      (sum, m) => sum + (m.isActive && m.status !== 'maintenance' ? m.watts : 0),
      0,
    );
    const activeMachinesCount = this.state.machines.filter(
      (m) => m.isActive && m.status === 'active',
    ).length;
    const energyFlow = calculateEnergyFlow(
      this.state.machines,
      this.state.settings.gridMode,
      this.state.settings.batterySocPct,
    );
    const monthlySummary = this.getMonthlyYieldSummary();

    return {
      settings: this.state.settings,
      machines: this.state.machines,
      leaderboard: this.state.leaderboard,
      issues: this.state.issues,
      workoutLogs: this.getWorkoutLogs(),
      monthlyYield: monthlySummary,
      todayKwh: Number(this.state.todayKwh.toFixed(2)),
      todayPeakKw: this.state.todayPeakKw,
      todayPeakTime: this.state.todayPeakTime,
      totalCurrentKw: Number((totalWatts / 1000).toFixed(3)),
      activeMachinesCount,
      totalMachinesCount: this.state.machines.length,
      energyFlow,
      todaySparklineKw: this.state.todaySparklineKw,
      monthlyTotalKwh: Number(
        (
          this.state.dailyImpact.slice(-29).reduce((acc, r) => acc + r.totalKwh, 0) +
          this.state.todayKwh
        ).toFixed(1),
      ),
    };
  }

  public getAnalytics(range: string, customStart?: string, customEnd?: string) {
    const s = this.state.settings;
    let trendRows: DailyImpactRecord[] = [];

    if (range === 'today') {
      const hourlyRows: DailyImpactRecord[] = this.state.todayHourlyKwh.map((h) => {
        const co2 = calculateCo2OffsetKg(h.kwh, s.emissionFactorKgPerKwh);
        return {
          date: h.hour,
          totalKwh: h.kwh,
          co2OffsetKg: co2,
          treesEquivalent: calculateTreesEquivalent(co2),
          costSaved: calculateCostSaved(h.kwh, s.tariffRate),
          peakKw: Number((h.kwh * 0.48).toFixed(2)),
          peakTime: h.hour,
        };
      });
      trendRows = hourlyRows;
    } else if (range === 'week') {
      trendRows = this.state.dailyImpact.slice(-7);
    } else if (range === 'month') {
      trendRows = this.state.dailyImpact.slice(-30);
    } else if (range === 'custom' && customStart && customEnd) {
      trendRows = this.state.dailyImpact.filter(
        (r) => r.date >= customStart && r.date <= customEnd,
      );
      if (trendRows.length === 0) {
        trendRows = this.state.dailyImpact.slice(-14);
      }
    } else {
      // year aggregated by month (12 buckets)
      const byMonth = new Map<string, DailyImpactRecord>();
      for (const r of this.state.dailyImpact) {
        const ym = r.date.slice(0, 7);
        const existing = byMonth.get(ym);
        if (!existing) {
          byMonth.set(ym, { ...r, date: ym });
        } else {
          existing.totalKwh = Number((existing.totalKwh + r.totalKwh).toFixed(2));
          existing.co2OffsetKg = calculateCo2OffsetKg(existing.totalKwh, s.emissionFactorKgPerKwh);
          existing.treesEquivalent = calculateTreesEquivalent(existing.co2OffsetKg);
          existing.costSaved = calculateCostSaved(existing.totalKwh, s.tariffRate);
          if (r.peakKw > existing.peakKw) {
            existing.peakKw = r.peakKw;
            existing.peakTime = r.date;
          }
        }
      }
      trendRows = Array.from(byMonth.values());
    }

    // Recalculate cost & CO2 using live facility settings
    const normalizedTrends = trendRows.map((r) => {
      const co2 = calculateCo2OffsetKg(r.totalKwh, s.emissionFactorKgPerKwh);
      return {
        ...r,
        co2OffsetKg: co2,
        treesEquivalent: calculateTreesEquivalent(co2),
        costSaved: calculateCostSaved(r.totalKwh, s.tariffRate),
      };
    });

    const totalKwh = Number(
      normalizedTrends.reduce((sum, r) => sum + r.totalKwh, 0).toFixed(2),
    );
    const totalCo2Kg = calculateCo2OffsetKg(totalKwh, s.emissionFactorKgPerKwh);
    const totalTrees = calculateTreesEquivalent(totalCo2Kg);
    const totalCostSaved = calculateCostSaved(totalKwh, s.tariffRate);

    const byTypeMap = new Map<EquipmentType, { sumAvg: number; count: number; peak: number }>();
    for (const m of this.state.machines) {
      const avgSessionW =
        m.historicalSessions.length > 0
          ? m.historicalSessions.reduce((a, b) => a + b.avgWatts, 0) / m.historicalSessions.length
          : m.watts;
      const entry = byTypeMap.get(m.type) || { sumAvg: 0, count: 0, peak: 0 };
      entry.sumAvg += avgSessionW;
      entry.count += 1;
      entry.peak = Math.max(entry.peak, m.ratedMaxWatts * 0.86);
      byTypeMap.set(m.type, entry);
    }

    const machineComparison = Array.from(byTypeMap.entries()).map(([type, data]) => ({
      type,
      avgWatts: Math.round(data.sumAvg / Math.max(1, data.count)),
      peakWatts: Math.round(data.peak),
      machineCount: data.count,
    }));

    return {
      range,
      settings: s,
      summary: {
        totalKwh,
        co2OffsetKg: totalCo2Kg,
        treesEquivalent: totalTrees,
        costSaved: totalCostSaved,
      },
      trends: normalizedTrends,
      heatmapMatrix: this.state.heatmapMatrix,
      machineComparison,
      workoutLogs: this.getWorkoutLogs(),
      monthlyYield: this.getMonthlyYieldSummary(),
      topWeeklyMembers: [...this.state.leaderboard]
        .sort((a, b) => b.weeklyKwh - a.weeklyKwh)
        .slice(0, 10),
    };
  }

  public getMachineById(id: string): { machine: GymMachine; issues: MachineIssue[] } | null {
    const machine = this.state.machines.find((m) => m.id === id);
    if (!machine) return null;
    const issues = this.state.issues.filter((i) => i.machineId === id);
    return { machine, issues };
  }

  public addMachineTip(machineId: string, author: string, text: string) {
    const machine = this.state.machines.find((m) => m.id === machineId);
    if (!machine) return null;
    const tip = {
      id: crypto.randomUUID(),
      author: author.trim(),
      text: text.trim(),
      createdAt: new Date().toISOString(),
    };
    machine.tips.unshift(tip);
    this.save();
    return tip;
  }

  public reportMachineIssue(
    machineId: string,
    severity: 'low' | 'medium' | 'critical',
    description: string,
    reportedBy: string,
  ): MachineIssue | null {
    const machine = this.state.machines.find((m) => m.id === machineId);
    if (!machine) return null;
    const issue: MachineIssue = {
      id: `iss-${Date.now().toString(36)}`,
      machineId: machine.id,
      machineName: machine.name,
      severity,
      description: description.trim(),
      reportedBy: reportedBy.trim(),
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    this.state.issues.unshift(issue);
    if (severity === 'critical') {
      machine.status = 'maintenance';
      machine.isActive = false;
      machine.watts = 0;
    }
    this.save();
    return issue;
  }

  public resolveIssue(issueId: string): MachineIssue | null {
    const issue = this.state.issues.find((i) => i.id === issueId);
    if (!issue) return null;
    issue.status = 'resolved';
    const machine = this.state.machines.find((m) => m.id === issue.machineId);
    if (machine && machine.status === 'maintenance') {
      const stillOpenCritical = this.state.issues.some(
        (i) => i.machineId === machine.id && i.status === 'open' && i.severity === 'critical',
      );
      if (!stillOpenCritical) {
        machine.isActive = true;
        machine.status = 'idle';
        machine.lastMaintenance = new Date().toISOString().slice(0, 10);
      }
    }
    this.save();
    return issue;
  }

  public addMachine(input: {
    name: string;
    type: EquipmentType;
    floorZone: FloorZone;
    ratedMaxWatts: number;
    mqttTopic: string;
  }): GymMachine {
    const id = `${input.type.slice(0, 2)}-${String(this.state.machines.length + 1).padStart(2, '0')}-${Date.now().toString(36).slice(-3)}`;
    const zoneCoords: Record<FloorZone, { x: number; y: number }> = {
      cardio: { x: 200 + (this.state.machines.length % 4) * 90, y: 185 },
      endurance: { x: 700 + (this.state.machines.length % 3) * 80, y: 200 },
      strength: { x: 710 + (this.state.machines.length % 2) * 110, y: 360 },
    };
    const today = new Date().toISOString().slice(0, 10);
    const machine: GymMachine = {
      id,
      name: input.name.trim(),
      type: input.type,
      floorZone: input.floorZone,
      ratedMaxWatts: input.ratedMaxWatts,
      installationDate: today,
      lastMaintenance: today,
      nextMaintenance: '2027-03-01',
      isActive: true,
      status: 'active',
      mqttTopic: input.mqttTopic.trim(),
      calibrationFactor: 1.0,
      coords: zoneCoords[input.floorZone],
      currentUser: 'Demo Member',
      watts: Math.round(input.ratedMaxWatts * 0.42),
      voltage: 48.1,
      current: Number(((input.ratedMaxWatts * 0.42) / 48.1).toFixed(2)),
      frequency: 50.0,
      powerFactor: 0.96,
      efficiencyPct: 91.5,
      sessionDurationSec: 60,
      sessionWh: 2.5,
      history10s: Array(10).fill(Math.round(input.ratedMaxWatts * 0.42)),
      historicalSessions: [],
      tips: [],
    };
    this.state.machines.push(machine);
    this.save();
    return machine;
  }

  public updateMachine(
    id: string,
    patch: Partial<{
      name: string;
      floorZone: FloorZone;
      ratedMaxWatts: number;
      isActive: boolean;
      status: MachineStatus;
      calibrationFactor: number;
      lastMaintenance: string;
      nextMaintenance: string;
    }>,
  ): GymMachine | null {
    const machine = this.state.machines.find((m) => m.id === id);
    if (!machine) return null;
    if (patch.name !== undefined) machine.name = patch.name.trim();
    if (patch.floorZone !== undefined) machine.floorZone = patch.floorZone;
    if (patch.ratedMaxWatts !== undefined) machine.ratedMaxWatts = patch.ratedMaxWatts;
    if (patch.calibrationFactor !== undefined) machine.calibrationFactor = patch.calibrationFactor;
    if (patch.lastMaintenance !== undefined) machine.lastMaintenance = patch.lastMaintenance;
    if (patch.nextMaintenance !== undefined) machine.nextMaintenance = patch.nextMaintenance;
    if (patch.isActive !== undefined) {
      machine.isActive = patch.isActive;
      if (!patch.isActive) {
        machine.status = 'maintenance';
        machine.watts = 0;
      } else if (machine.status === 'maintenance') {
        machine.status = 'active';
        machine.watts = Math.round(machine.ratedMaxWatts * 0.35);
      }
    }
    if (patch.status !== undefined) {
      machine.status = patch.status;
      machine.isActive = patch.status !== 'maintenance';
      if (patch.status === 'active' && machine.watts < 20) {
        machine.watts = Math.round(machine.ratedMaxWatts * 0.38);
      }
    }
    this.save();
    return machine;
  }

  public deleteMachine(id: string): boolean {
    const before = this.state.machines.length;
    this.state.machines = this.state.machines.filter((m) => m.id !== id);
    if (this.state.machines.length === before) return false;
    this.save();
    return true;
  }

  public updateSettings(
    patch: Partial<{
      facilityName: string;
      tariffRate: number;
      currency: CurrencyCode;
      emissionFactorKgPerKwh: number;
      offlineThresholdHours: number;
      alertEmail: string;
      gridMode: GridMode;
    }>,
  ): FacilitySettings {
    const s = this.state.settings;
    if (patch.facilityName !== undefined) s.facilityName = patch.facilityName.trim();
    if (patch.tariffRate !== undefined) s.tariffRate = patch.tariffRate;
    if (patch.currency !== undefined) s.currency = patch.currency;
    if (patch.emissionFactorKgPerKwh !== undefined) {
      s.emissionFactorKgPerKwh = patch.emissionFactorKgPerKwh;
    }
    if (patch.offlineThresholdHours !== undefined) {
      s.offlineThresholdHours = patch.offlineThresholdHours;
    }
    if (patch.alertEmail !== undefined) s.alertEmail = patch.alertEmail.trim();
    if (patch.gridMode !== undefined) s.gridMode = patch.gridMode;
    this.save();
    return s;
  }

  public getFacilityUsers(): FacilityUser[] {
    return this.state.facilityUsers;
  }

  public addFacilityUser(input: { name: string; email: string; role: 'member' | 'trainer' | 'staff' }): FacilityUser {
    const user: FacilityUser = {
      id: `usr-${Date.now().toString(36)}`,
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      role: input.role,
      status: 'active',
      joinedDate: new Date().toISOString().slice(0, 10),
      totalKwh: 0,
    };
    this.state.facilityUsers.unshift(user);
    this.save();
    return user;
  }

  public updateFacilityUser(
    id: string,
    patch: Partial<{ role: 'member' | 'trainer' | 'staff'; status: 'active' | 'suspended' }>,
  ): FacilityUser | null {
    const user = this.state.facilityUsers.find((u) => u.id === id);
    if (!user) return null;
    if (patch.role) user.role = patch.role;
    if (patch.status) user.status = patch.status;
    this.save();
    return user;
  }
}

export const kineticStore = new KineticStore();
