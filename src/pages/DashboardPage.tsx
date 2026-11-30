import { useMemo, useState } from 'react';
import { ArrowRight, Calendar, Clock, Eye, EyeOff, Zap } from 'lucide-react';
import type { TelemetrySnapshot } from '../hooks/useTelemetry';
import {
  EQUIPMENT_LABELS,
  FLOOR_ZONE_LABELS,
  WORKOUT_HOURLY_SPECS,
  type EquipmentType,
  type FloorZone,
  type GymMachine,
} from '../shared/energy';
import { EnergyFlowDiagram } from '../components/EnergyFlowDiagram';
import { GymFloorMap } from '../components/GymFloorMap';
import { LivePowerGrid } from '../components/LivePowerGrid';
import { MachineCard } from '../components/MachineCard';
import { MachineModal } from '../components/MachineModal';
import { WorkoutYieldSection } from '../components/WorkoutYieldSection';

interface DashboardPageProps {
  snapshot: TelemetrySnapshot | null;
  connectionState: 'connecting' | 'live' | 'reconnecting';
  error: string | null;
  onNavigate: (path: string) => void;
}

export function DashboardPage({
  snapshot,
  connectionState,
  error,
  onNavigate,
}: DashboardPageProps) {
  const [zoneFilter, setZoneFilter] = useState<'all' | FloorZone>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | EquipmentType>('all');
  const [showMemberNames, setShowMemberNames] = useState(true);
  const [selectedMachineId, setSelectedMachineId] = useState<string | null>(null);

  const filteredMachines = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.machines.filter((m) => {
      if (zoneFilter !== 'all' && m.floorZone !== zoneFilter) return false;
      if (typeFilter !== 'all' && m.type !== typeFilter) return false;
      return true;
    });
  }, [snapshot, zoneFilter, typeFilter]);

  const selectedMachine: GymMachine | null = useMemo(() => {
    if (!snapshot || !selectedMachineId) return null;
    return snapshot.machines.find((m) => m.id === selectedMachineId) ?? null;
  }, [snapshot, selectedMachineId]);

  if (!snapshot) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        {error ? (
          <div className="p-6 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm">
            {error}
          </div>
        ) : (
          <div className="space-y-4" aria-busy="true" aria-label="Loading live dashboard">
            <div className="h-36 rounded-xl bg-slate-200 animate-pulse" />
            <div className="h-96 rounded-xl bg-slate-200 animate-pulse" />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Real-Time Facility Telemetry
          </h1>
          <p className="text-sm text-slate-600">
            {snapshot.settings.facilityName} · Live equipment generation, floor distribution, and inverter conversion
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowMemberNames((v) => !v)}
          aria-pressed={!showMemberNames}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          {showMemberNames ? (
            <>
              <Eye className="w-4 h-4 text-emerald-700" aria-hidden="true" />
              <span>Member Names Visible</span>
            </>
          ) : (
            <>
              <EyeOff className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <span>Anonymous Mode</span>
            </>
          )}
        </button>
      </div>

      {/* Live Power Grid */}
      <LivePowerGrid snapshot={snapshot} connectionState={connectionState} />

      {/* Monthly Yield & Hourly Benchmark Highlight Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Calendar className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              <span>Monthly Yield ({snapshot.monthlyYield.currentMonthLabel})</span>
            </div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 whitespace-nowrap" data-testid="dashboard-monthly-kwh">
              {snapshot.monthlyYield.currentMonthKwh.toLocaleString('en-US', { maximumFractionDigits: 1 })}{' '}
              <span className="text-sm font-medium text-emerald-700">kWh</span>
            </div>
            <div className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
              Projected {snapshot.monthlyYield.projectedMonthKwh.toLocaleString('en-US', { maximumFractionDigits: 1 })} kWh month-end
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/analytics')}
            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <span>12-Mo Breakdown</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Zap className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
              <span>Highest Hourly Yield Workout</span>
            </div>
            <div className="mt-1 text-lg font-bold text-slate-900">
              {WORKOUT_HOURLY_SPECS.bike.label}{' '}
              <span className="font-mono tabular-nums text-emerald-700">
                {WORKOUT_HOURLY_SPECS.bike.avgWhPerHour} Wh/hr
              </span>
            </div>
            <div className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
              {WORKOUT_HOURLY_SPECS.bike.avgKwhPerHour.toFixed(3)} kWh/hr · up to {WORKOUT_HOURLY_SPECS.bike.maxWhPerHour} Wh/hr
            </div>
          </div>
          <a
            href="#workout-attribution"
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            All 7 Rates
          </a>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Clock className="w-3.5 h-3.5 text-sky-700" aria-hidden="true" />
              <span>Tracked Sessions Today</span>
            </div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 whitespace-nowrap">
              {snapshot.workoutLogs.length}{' '}
              <span className="text-sm font-medium text-slate-500">
                ({snapshot.workoutLogs.filter((l) => l.isLive).length} live now)
              </span>
            </div>
            <div className="mt-0.5 text-xs text-slate-500">
              Who, time window, workout &amp; Wh/hr logged
            </div>
          </div>
          <a
            href="#workout-attribution"
            className="px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            View Ledger
          </a>
        </div>
      </div>

      {/* Floor Plan + Energy Flow */}
      <GymFloorMap
        machines={snapshot.machines}
        showMemberNames={showMemberNames}
        onSelectMachine={(m) => setSelectedMachineId(m.id)}
      />

      <EnergyFlowDiagram
        flow={snapshot.energyFlow}
        batterySocPct={snapshot.settings.batterySocPct}
      />

      {/* Workout Hourly Rates & Attribution Ledger */}
      <div id="workout-attribution">
        <WorkoutYieldSection
          workoutLogs={snapshot.workoutLogs}
          showMemberNames={showMemberNames}
        />
      </div>

      {/* Individual Machine Cards Grid */}
      <section aria-label="Connected Gym Equipment" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Connected Equipment ({filteredMachines.length})
            </h2>
            <p className="text-sm text-slate-600">
              Live 10-second power waveform and session totals for each networked station.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg" role="group" aria-label="Filter by floor zone">
              {(['all', 'cardio', 'endurance', 'strength'] as const).map((zone) => (
                <button
                  key={zone}
                  type="button"
                  onClick={() => setZoneFilter(zone)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    zoneFilter === zone
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {zone === 'all' ? 'All Zones' : FLOOR_ZONE_LABELS[zone]}
                </button>
              ))}
            </div>

            <label className="sr-only" htmlFor="equipment-type-filter">
              Filter by equipment type
            </label>
            <select
              id="equipment-type-filter"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | EquipmentType)}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="all">All Equipment Types</option>
              {(Object.keys(EQUIPMENT_LABELS) as EquipmentType[]).map((t) => (
                <option key={t} value={t}>
                  {EQUIPMENT_LABELS[t]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredMachines.length === 0 ? (
          <div className="p-8 rounded-xl border border-slate-200 bg-white text-center">
            <p className="text-sm text-slate-600">No machines match the current zone and equipment filter.</p>
            <button
              type="button"
              onClick={() => {
                setZoneFilter('all');
                setTypeFilter('all');
              }}
              className="mt-3 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredMachines.map((machine) => (
              <MachineCard
                key={machine.id}
                machine={machine}
                showMemberNames={showMemberNames}
                onSelect={(m) => setSelectedMachineId(m.id)}
              />
            ))}
          </div>
        )}
      </section>

      <MachineModal
        machine={selectedMachine}
        showMemberNames={showMemberNames}
        onClose={() => setSelectedMachineId(null)}
        onOpenDetail={(id) => onNavigate(`/machine/${id}`)}
      />
    </div>
  );
}
