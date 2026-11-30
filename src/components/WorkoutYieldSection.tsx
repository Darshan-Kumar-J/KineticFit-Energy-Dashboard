import { useMemo, useState } from 'react';
import { Clock, Radio, Search, UserCheck, Zap } from 'lucide-react';
import {
  EQUIPMENT_LABELS,
  formatDurationMMSS,
  WORKOUT_HOURLY_SPECS,
  type EquipmentType,
  type WorkoutSessionLog,
} from '../shared/energy';
import { EquipmentIcon } from './EquipmentIcon';

interface WorkoutYieldSectionProps {
  workoutLogs: WorkoutSessionLog[];
  showMemberNames?: boolean;
}

const ORDERED_WORKOUT_SPECS = Object.values(WORKOUT_HOURLY_SPECS).sort(
  (a, b) => b.avgWhPerHour - a.avgWhPerHour,
);

const MAX_SPEC_WH = Math.max(...ORDERED_WORKOUT_SPECS.map((s) => s.avgWhPerHour));

function formatSessionDuration(durationSec: number, isLive: boolean): string {
  if (isLive) {
    return formatDurationMMSS(durationSec);
  }
  const mins = Math.round(durationSec / 60);
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return `${hrs}h ${rem}m`;
  }
  return `${mins} min`;
}

export function WorkoutYieldSection({
  workoutLogs,
  showMemberNames = true,
}: WorkoutYieldSectionProps) {
  const [selectedWorkout, setSelectedWorkout] = useState<'all' | EquipmentType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'live' | 'completed'>('all');
  const [memberSearch, setMemberSearch] = useState('');

  const filteredLogs = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return workoutLogs.filter((log) => {
      if (selectedWorkout !== 'all' && log.workoutType !== selectedWorkout) return false;
      if (statusFilter === 'live' && !log.isLive) return false;
      if (statusFilter === 'completed' && log.isLive) return false;
      if (q) {
        const memberTarget = showMemberNames ? log.memberName.toLowerCase() : 'anonymous';
        const machineTarget = log.machineName.toLowerCase();
        const workoutTarget = EQUIPMENT_LABELS[log.workoutType].toLowerCase();
        if (
          !memberTarget.includes(q) &&
          !machineTarget.includes(q) &&
          !workoutTarget.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [workoutLogs, selectedWorkout, statusFilter, memberSearch, showMemberNames]);

  const totals = useMemo(() => {
    const totalWh = filteredLogs.reduce((sum, l) => sum + l.energyWh, 0);
    const totalSec = filteredLogs.reduce((sum, l) => sum + l.durationSec, 0);
    const weightedWhPerHr = totalSec > 0 ? (totalWh / (totalSec / 3600)) : 0;
    return {
      count: filteredLogs.length,
      totalWh: Number(totalWh.toFixed(1)),
      totalKwh: Number((totalWh / 1000).toFixed(3)),
      weightedWhPerHr: Number(weightedWhPerHr.toFixed(1)),
    };
  }, [filteredLogs]);

  return (
    <section
      aria-label="Workout Hourly Output and Attribution Ledger"
      className="space-y-6"
      data-testid="workout-yield-section"
    >
      {/* Part A: Electricity Produced Per Hour by Workout Type */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
              <Zap className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Equipment Output Benchmarks</span>
            </div>
            <h2 className="mt-1 text-lg font-semibold text-slate-900">
              Electricity Produced Per Hour by Workout Type
            </h2>
            <p className="text-sm text-slate-600">
              Verified hourly harvest rates across all 7 workout modalities. Select any workout card to filter session logs below.
            </p>
          </div>

          {selectedWorkout !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedWorkout('all')}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Show All Workouts
            </button>
          )}
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
          {ORDERED_WORKOUT_SPECS.map((spec) => {
            const isSelected = selectedWorkout === spec.type;
            const fillPct = Math.round((spec.avgWhPerHour / MAX_SPEC_WH) * 100);
            return (
              <button
                key={spec.type}
                type="button"
                onClick={() =>
                  setSelectedWorkout((prev) => (prev === spec.type ? 'all' : spec.type))
                }
                aria-pressed={isSelected}
                data-testid={`workout-spec-${spec.type}`}
                className={`text-left rounded-xl border p-3.5 transition-all flex flex-col justify-between gap-3 ${
                  isSelected
                    ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600'
                    : 'border-slate-200 bg-slate-50/60 hover:bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      isSelected
                        ? 'bg-emerald-700 text-white'
                        : 'bg-white border border-slate-200 text-slate-700'
                    }`}
                  >
                    <EquipmentIcon type={spec.type} className="w-4 h-4" />
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    {spec.minWhPerHour}–{spec.maxWhPerHour} Wh/hr
                  </span>
                </div>

                <div>
                  <div className="text-sm font-semibold text-slate-900 leading-snug">
                    {spec.label}
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5 whitespace-nowrap">
                    <span className="text-xl font-bold font-mono tabular-nums text-slate-900">
                      {spec.avgWhPerHour}
                    </span>
                    <span className="text-xs font-mono font-medium text-emerald-700">
                      Wh/hr
                    </span>
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    {spec.avgKwhPerHour.toFixed(3)} kWh/hr avg
                  </div>
                </div>

                <div className="space-y-1.5">
                  <svg
                    viewBox="0 0 100 6"
                    preserveAspectRatio="none"
                    className="h-1.5 w-full rounded-full overflow-hidden"
                    aria-hidden="true"
                  >
                    <rect x="0" y="0" width="100" height="6" fill="#E2E8F0" />
                    <rect
                      x="0"
                      y="0"
                      width={fillPct}
                      height="6"
                      fill={isSelected ? '#059669' : '#10B981'}
                    />
                  </svg>
                  <div className="text-[11px] text-slate-500 leading-tight line-clamp-2">
                    {spec.typicalPace}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Part B: Workout Attribution Ledger (What · When · From Whom · How Much) */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <Clock className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>Session Attribution &amp; Time Windows</span>
              </div>
              <h2 className="mt-1 text-lg font-semibold text-slate-900">
                Workout Generation Ledger
              </h2>
              <p className="text-sm text-slate-600">
                Exact time window, equipment workout type, athlete attribution, energy produced, and sustained hourly output rate.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 bg-slate-900 text-slate-100 rounded-xl px-4 py-2.5 text-xs">
              <div>
                <div className="text-slate-400">Sessions</div>
                <div className="font-mono font-bold tabular-nums text-sm text-white">
                  {totals.count}
                </div>
              </div>
              <div className="h-6 w-px bg-slate-700" aria-hidden="true" />
              <div>
                <div className="text-slate-400">Harvested</div>
                <div className="font-mono font-bold tabular-nums text-sm text-emerald-400 whitespace-nowrap">
                  {totals.totalWh.toLocaleString('en-US', { maximumFractionDigits: 1 })} Wh · {totals.totalKwh.toFixed(2)} kWh
                </div>
              </div>
              <div className="h-6 w-px bg-slate-700" aria-hidden="true" />
              <div>
                <div className="text-slate-400">Avg Rate</div>
                <div className="font-mono font-bold tabular-nums text-sm text-white whitespace-nowrap">
                  {totals.weightedWhPerHr} Wh/hr
                </div>
              </div>
            </div>
          </div>

          {/* Filter Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[220px]">
              <div className="relative flex-1 max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                <label htmlFor="workout-member-search" className="sr-only">
                  Search by member, machine, or workout type
                </label>
                <input
                  id="workout-member-search"
                  type="search"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Search member or machine..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-2 focus:outline-emerald-600"
                />
              </div>

              <label htmlFor="workout-type-select" className="sr-only">
                Filter ledger by workout type
              </label>
              <select
                id="workout-type-select"
                value={selectedWorkout}
                onChange={(e) => setSelectedWorkout(e.target.value as 'all' | EquipmentType)}
                className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700"
              >
                <option value="all">All Workout Types</option>
                {ORDERED_WORKOUT_SPECS.map((spec) => (
                  <option key={spec.type} value={spec.type}>
                    {spec.label} ({spec.avgWhPerHour} Wh/hr)
                  </option>
                ))}
              </select>
            </div>

            <div
              className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
              role="group"
              aria-label="Filter sessions by status"
            >
              {(['all', 'live', 'completed'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === st
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st === 'all' ? 'All Sessions' : st === 'live' ? 'Live Now' : 'Completed'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-600">
              No workout sessions match the current filters.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedWorkout('all');
                setStatusFilter('all');
                setMemberSearch('');
              }}
              className="mt-3 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
            >
              Reset Ledger Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="workout-ledger-table">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-3 px-4 sm:px-5 text-left font-medium">Workout &amp; Station</th>
                  <th className="py-3 px-4 text-left font-medium">From Whom</th>
                  <th className="py-3 px-4 text-left font-medium">Time Window</th>
                  <th className="py-3 px-4 text-right font-medium">Electricity Produced</th>
                  <th className="py-3 px-4 text-right font-medium">Output Per Hour</th>
                  <th className="py-3 px-4 sm:px-5 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.map((log) => (
                  <tr
                    key={log.id}
                    className={`transition-colors ${
                      log.isLive ? 'bg-emerald-50/35 hover:bg-emerald-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-3.5 px-4 sm:px-5">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                            log.isLive
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          <EquipmentIcon type={log.workoutType} className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900">
                            {EQUIPMENT_LABELS[log.workoutType]}
                          </div>
                          <div className="text-xs text-slate-500 font-mono truncate">
                            {log.machineName}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="inline-flex items-center gap-1.5 text-slate-800 font-medium">
                        <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                        <span>{showMemberNames ? log.memberName : 'Anonymous Athlete'}</span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {log.startTime} – {log.endTime}
                      </div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
                        {log.date} · {formatSessionDuration(log.durationSec, log.isLive)}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                        {log.energyWh.toFixed(1)} Wh
                      </div>
                      <div className="text-xs font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                        {log.energyKwh.toFixed(3)} kWh
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {log.whPerHour.toFixed(1)} Wh/hr
                      </div>
                      <div className="text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {log.kwhPerHour.toFixed(3)} kWh/hr
                      </div>
                    </td>

                    <td className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap">
                      {log.isLive ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Live</span>
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-slate-500">Completed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
