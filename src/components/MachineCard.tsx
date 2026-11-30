import {
  classifyPowerTier,
  EQUIPMENT_LABELS,
  FLOOR_ZONE_LABELS,
  formatDurationMMSS,
  type GymMachine,
} from '../shared/energy';
import { EquipmentIcon } from './EquipmentIcon';

interface MachineCardProps {
  machine: GymMachine;
  showMemberNames: boolean;
  onSelect: (machine: GymMachine) => void;
}

export function MachineCard({
  machine,
  showMemberNames,
  onSelect,
}: MachineCardProps) {
  const tier = classifyPowerTier(machine.watts, machine.isActive, machine.status);
  const maxVal = Math.max(50, machine.ratedMaxWatts * 0.85, ...machine.history10s);
  const points = machine.history10s
    .map((val, idx) => {
      const x = (idx / Math.max(1, machine.history10s.length - 1)) * 180;
      const y = 38 - (Math.max(0, val) / maxVal) * 32;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const strokeColor =
    tier === 'high'
      ? '#059669'
      : tier === 'medium'
        ? '#D97706'
        : tier === 'low'
          ? '#0284C7'
          : '#94A3B8';

  const statusText =
    machine.status === 'maintenance' || !machine.isActive
      ? 'Maintenance'
      : machine.status === 'idle'
        ? 'Idle'
        : 'Active';

  const statusTextColor =
    statusText === 'Active'
      ? 'text-emerald-700'
      : statusText === 'Idle'
        ? 'text-sky-700'
        : 'text-slate-500';

  return (
    <button
      type="button"
      onClick={() => onSelect(machine)}
      className="w-full text-left bg-white rounded-xl border border-slate-200 hover:border-slate-300 p-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
            <EquipmentIcon type={machine.type} className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900 truncate">
              {machine.name}
            </div>
            <div className="text-xs text-slate-500 truncate">
              {EQUIPMENT_LABELS[machine.type]} · {FLOOR_ZONE_LABELS[machine.floorZone]}
            </div>
          </div>
        </div>

        <span className={`text-xs font-semibold shrink-0 ${statusTextColor}`}>
          {statusText}
        </span>
      </div>

      <div className="mt-4 flex items-baseline justify-between gap-2">
        <div>
          <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {Math.round(machine.watts)}
          </span>
          <span className="text-xs font-mono text-slate-500 ml-1">W</span>
        </div>
        <div className="text-xs text-slate-600 truncate max-w-[140px]">
          {machine.currentUser
            ? showMemberNames
              ? machine.currentUser
              : 'Member Active'
            : 'Standby'}
        </div>
      </div>

      <div className="mt-2.5 h-10 w-full bg-slate-50 rounded border border-slate-100 px-1.5 py-1">
        <svg viewBox="0 0 180 40" className="w-full h-full" aria-hidden="true">
          <polyline
            fill="none"
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={points}
          />
        </svg>
      </div>

      <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-xs">
        <div>
          <div className="text-slate-500">Duration</div>
          <div className="font-mono tabular-nums font-semibold text-slate-800">
            {formatDurationMMSS(machine.sessionDurationSec)}
          </div>
        </div>
        <div>
          <div className="text-slate-500">Session</div>
          <div className="font-mono tabular-nums font-semibold text-slate-800">
            {machine.sessionWh.toFixed(1)} Wh
          </div>
        </div>
        <div className="text-right">
          <div className="text-slate-500">Efficiency</div>
          <div className="font-mono tabular-nums font-semibold text-slate-800">
            {machine.efficiencyPct.toFixed(1)}%
          </div>
        </div>
      </div>
    </button>
  );
}
