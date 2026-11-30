import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateMonthlyKwhYield,
  buildAnalyticsCsv,
  calculateCo2OffsetKg,
  calculateCostSaved,
  calculateEnergyFlow,
  calculateHomesPoweredHours,
  calculatePerHourYield,
  calculateTreesEquivalent,
  classifyPowerTier,
  evaluateMemberBadges,
  formatDurationMMSS,
  WORKOUT_HOURLY_SPECS,
} from './energy';

test('classifyPowerTier maps active and offline machine power bands accurately', () => {
  assert.equal(classifyPowerTier(185, true, 'active'), 'high');
  assert.equal(classifyPowerTier(100, true, 'active'), 'medium');
  assert.equal(classifyPowerTier(50, true, 'active'), 'medium');
  assert.equal(classifyPowerTier(24, true, 'idle'), 'low');
  assert.equal(classifyPowerTier(240, false, 'active'), 'offline');
  assert.equal(classifyPowerTier(240, true, 'maintenance'), 'offline');
});

test('environmental impact calculations handle nominal and zero/negative values', () => {
  assert.equal(calculateCo2OffsetKg(100, 0.82), 82);
  assert.equal(calculateTreesEquivalent(42), 2);
  assert.equal(calculateHomesPoweredHours(12.5), 10);
  assert.equal(calculateCostSaved(50, 8.5), 425);
  assert.equal(calculateCo2OffsetKg(-5), 0);
  assert.equal(calculateTreesEquivalent(0), 0);
});

test('calculateEnergyFlow accounts for conversion losses and grid priority modes', () => {
  const flowBuilding = calculateEnergyFlow(
    [
      { watts: 400, isActive: true, status: 'active' },
      { watts: 600, isActive: true, status: 'active' },
      { watts: 250, isActive: false, status: 'idle' },
    ],
    'building',
    75,
  );
  assert.equal(flowBuilding.rawMachinesWatts, 1000);
  assert.equal(flowBuilding.dcBusWatts, 975);
  assert.equal(flowBuilding.dcBusLossWatts, 25);
  assert.equal(flowBuilding.gridStatusLabel, 'Feeding to Building');
  assert.ok(flowBuilding.buildingGridWatts > flowBuilding.batteryChargeWatts);
  assert.ok(flowBuilding.netEfficiencyPct > 85 && flowBuilding.netEfficiencyPct < 95);

  const flowBattery = calculateEnergyFlow(
    [{ watts: 1000, isActive: true, status: 'active' }],
    'auto',
    30,
  );
  assert.equal(flowBattery.gridStatusLabel, 'Charging Battery Bank');
  assert.ok(flowBattery.batteryChargeWatts > flowBattery.buildingGridWatts);
});

test('evaluateMemberBadges assigns earned badges accurately', () => {
  const badges = evaluateMemberBadges({
    allTimeKwh: 124.5,
    personalBestWatts: 540,
    streakDays: 9,
    sessionsCompleted: 54,
    weeklyRank: 3,
  });
  assert.deepEqual(badges, ['power_user', 'high_voltage', 'on_fire', 'eco_warrior', 'iron_generator']);

  const starterBadges = evaluateMemberBadges({
    allTimeKwh: 12,
    personalBestWatts: 280,
    streakDays: 2,
    sessionsCompleted: 8,
    weeklyRank: 15,
  });
  assert.deepEqual(starterBadges, []);
});

test('formatDurationMMSS and buildAnalyticsCsv produce expected formats', () => {
  assert.equal(formatDurationMMSS(125), '02:05');
  assert.equal(formatDurationMMSS(0), '00:00');
  const csv = buildAnalyticsCsv(
    [
      {
        date: '2026-11-30',
        totalKwh: 42.5,
        co2OffsetKg: 34.85,
        treesEquivalent: 1.7,
        costSaved: 361.25,
        peakKw: 3.4,
        peakTime: '18:30',
      },
    ],
    'INR',
  );
  assert.match(csv, /^Date,Total_kWh,CO2_Offset_kg,Trees_Equivalent,Cost_Saved_INR,Peak_kW,Peak_Time/);
  assert.match(csv, /2026-11-30,42\.50,34\.85,1\.7,361\.25,3\.40,"18:30"/);
});

test('calculatePerHourYield and WORKOUT_HOURLY_SPECS compute hourly electricity output accurately', () => {
  const yieldBike = calculatePerHourYield(120, 1800); // 120 Wh in 30 mins -> 240 Wh/hr
  assert.equal(yieldBike.whPerHour, 240);
  assert.equal(yieldBike.kwhPerHour, 0.24);
  assert.equal(calculatePerHourYield(0, 1800).whPerHour, 0);
  assert.equal(WORKOUT_HOURLY_SPECS.bike.avgWhPerHour, 240);
  assert.equal(WORKOUT_HOURLY_SPECS.rower.avgKwhPerHour, 0.215);
});

test('aggregateMonthlyKwhYield summarizes daily records into sorted monthly totals', () => {
  const monthly = aggregateMonthlyKwhYield([
    {
      date: '2026-10-30',
      totalKwh: 40,
      co2OffsetKg: 32.8,
      treesEquivalent: 1.6,
      costSaved: 7.2,
      peakKw: 2.5,
      peakTime: '18:00',
    },
    {
      date: '2026-10-31',
      totalKwh: 50,
      co2OffsetKg: 41.0,
      treesEquivalent: 2.0,
      costSaved: 9.0,
      peakKw: 2.8,
      peakTime: '18:15',
    },
    {
      date: '2026-11-01',
      totalKwh: 62.5,
      co2OffsetKg: 51.25,
      treesEquivalent: 2.4,
      costSaved: 11.25,
      peakKw: 3.1,
      peakTime: '07:45',
    },
  ]);

  assert.equal(monthly.length, 2);
  assert.equal(monthly[0].monthKey, '2026-10');
  assert.equal(monthly[0].label, 'Oct 2026');
  assert.equal(monthly[0].totalKwh, 90);
  assert.equal(monthly[0].avgDailyKwh, 45);
  assert.equal(monthly[1].monthKey, '2026-11');
  assert.equal(monthly[1].totalKwh, 62.5);
});

