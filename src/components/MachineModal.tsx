import { useEffect } from 'react';
import { ArrowRight, X } from 'lucide-react';
import {
  EQUIPMENT_LABELS,
  FLOOR_ZONE_LABELS,
  formatDurationMMSS,
  type GymMachine,
} from '../shared/energy';
import { EquipmentIcon } from './EquipmentIcon';

interface MachineModalProps {
  machine: GymMachine | null;
  showMemberNames: boolean;
  onClose: () => void;
  onOpenDetail: (machineId: string) => void;
}

export function MachineModal({
  machine,
  showMemberNames,
  onClose,
  onOpenDetail,
}: MachineModalProps) {
  useEffect(() => {
    if (!machine) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [machine, onClose]);

  if (!machine) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="machine-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-white rounded-xl border border-slate-200 shadow-xl p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center">
              <EquipmentIcon type={machine.type} className="w-5 h-5" />
            </div>
            <div>
              <h3 id="machine-modal-title" className="text-lg font-bold text-slate-900">
                {machine.name}
              </h3>
              <p className="text-xs text-slate-500">
                {EQUIPMENT_LABELS[machine.type]} · {FLOOR_ZONE_LABELS[machine.floorZone]} · {machine.mqttTopic}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close machine telemetry modal"
            className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-4 border-y border-slate-200 py-4">
          <div>
            <div className="text-xs text-slate-500">Instant Output</div>
            <div className="text-xl font-bold font-mono tabular-nums text-emerald-700">
              {Math.round(machine.watts)} W
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Session Energy</div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900">
              {machine.sessionWh.toFixed(1)} Wh
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Duration</div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900">
              {formatDurationMMSS(machine.sessionDurationSec)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">DC Bus Voltage</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-slate-800">
              {machine.voltage.toFixed(1)} V
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Current Draw</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-slate-800">
              {machine.current.toFixed(2)} A
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Efficiency / PF</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-slate-800">
              {machine.efficiencyPct.toFixed(1)}% · {machine.powerFactor.toFixed(2)}
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
          <div>
            Current Rider:{' '}
            <span className="font-semibold text-slate-900">
              {machine.currentUser
                ? showMemberNames
                  ? machine.currentUser
                  : 'Anonymous Member'
                : 'Unoccupied'}
            </span>
          </div>
          <div className="font-mono">
            Last Service: {machine.lastMaintenance}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              const id = machine.id;
              onClose();
              onOpenDetail(id);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
          >
            <span>Open Full Diagnostics</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
