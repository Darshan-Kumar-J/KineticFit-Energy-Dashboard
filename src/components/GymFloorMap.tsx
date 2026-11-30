import { useState } from 'react';
import {
  classifyPowerTier,
  EQUIPMENT_LABELS,
  FLOOR_ZONE_LABELS,
  type GymMachine,
  type PowerTier,
} from '../shared/energy';
import { EquipmentIcon } from './EquipmentIcon';

interface GymFloorMapProps {
  machines: GymMachine[];
  showMemberNames: boolean;
  onSelectMachine: (machine: GymMachine) => void;
}

const TIER_STYLES: Record<
  PowerTier,
  {
    bg: string;
    border: string;
    text: string;
    label: string;
    shortCode: string;
  }
> = {
  high: {
    bg: 'bg-emerald-600 hover:bg-emerald-500',
    border: 'border-emerald-200',
    text: 'text-white',
    label: 'High (>100W)',
    shortCode: 'H',
  },
  medium: {
    bg: 'bg-amber-500 hover:bg-amber-400',
    border: 'border-amber-200',
    text: 'text-slate-950',
    label: 'Medium (50–100W)',
    shortCode: 'M',
  },
  low: {
    bg: 'bg-sky-600 hover:bg-sky-500',
    border: 'border-sky-200',
    text: 'text-white',
    label: 'Low (<50W)',
    shortCode: 'L',
  },
  offline: {
    bg: 'bg-slate-600 hover:bg-slate-500',
    border: 'border-slate-300',
    text: 'text-slate-100',
    label: 'Offline',
    shortCode: 'OFF',
  },
};

export function GymFloorMap({
  machines,
  showMemberNames,
  onSelectMachine,
}: GymFloorMapProps) {
  const [hoveredMachine, setHoveredMachine] = useState<GymMachine | null>(null);

  return (
    <section
      aria-label="Interactive Gym Floor Plan"
      className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Gym Floor Power Map
          </h2>
          <p className="text-sm text-slate-600">
            Select any equipment node to inspect electrical telemetry or launch full diagnostics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
          {(['high', 'medium', 'low', 'offline'] as PowerTier[]).map((tier) => (
            <div key={tier} className="flex items-center gap-1.5">
              <span
                className={`inline-flex items-center justify-center w-5 h-5 rounded text-[10px] font-mono font-bold ${TIER_STYLES[tier].bg} ${TIER_STYLES[tier].text}`}
                aria-hidden="true"
              >
                {TIER_STYLES[tier].shortCode}
              </span>
              <span>{TIER_STYLES[tier].label}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="relative w-full aspect-[960/520] min-h-[280px] bg-slate-50 rounded-lg border border-slate-200 overflow-hidden">
        <svg
          viewBox="0 0 960 520"
          className="w-full h-full block"
          aria-hidden="true"
        >
          <defs>
            <pattern id="floor-grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="1"
              />
            </pattern>
          </defs>

          <rect width="960" height="520" fill="url(#floor-grid)" />

          {/* Zone 1: Cardio Bay */}
          <rect
            x="24"
            y="24"
            width="520"
            height="472"
            rx="12"
            fill="#FFFFFF"
            fillOpacity="0.82"
            stroke="#CBD5E1"
            strokeWidth="1.5"
          />
          <text x="44" y="54" fill="#334155" fontSize="13" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
            CARDIO BAY · TREADMILLS, BIKES &amp; ELLIPTICALS
          </text>
          <line x1="44" y1="68" x2="524" y2="68" stroke="#E2E8F0" strokeWidth="1" />

          {/* Zone 2: Endurance Row */}
          <rect
            x="568"
            y="24"
            width="368"
            height="286"
            rx="12"
            fill="#FFFFFF"
            fillOpacity="0.82"
            stroke="#CBD5E1"
            strokeWidth="1.5"
          />
          <text x="588" y="54" fill="#334155" fontSize="13" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
            ENDURANCE ROW · ROWERS &amp; CLIMBERS
          </text>
          <line x1="588" y1="68" x2="916" y2="68" stroke="#E2E8F0" strokeWidth="1" />

          {/* Zone 3: Strength & Tension */}
          <rect
            x="568"
            y="330"
            width="368"
            height="166"
            rx="12"
            fill="#FFFFFF"
            fillOpacity="0.82"
            stroke="#CBD5E1"
            strokeWidth="1.5"
          />
          <text x="588" y="360" fill="#334155" fontSize="13" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
            STRENGTH &amp; TENSION · CABLES &amp; ERGOS
          </text>
          <line x1="588" y1="374" x2="916" y2="374" stroke="#E2E8F0" strokeWidth="1" />

          {/* DC Bus Conduit Spine */}
          <path
            d="M 544 260 L 568 260"
            stroke="#10B981"
            strokeWidth="3"
            strokeDasharray="6 4"
          />
        </svg>

        {/* Interactive HTML button nodes mapped onto SVG coordinates */}
        {machines.map((machine) => {
          const tier = classifyPowerTier(machine.watts, machine.isActive, machine.status);
          const style = TIER_STYLES[tier];
          const leftPct = Math.max(6, Math.min(93, (machine.coords.x / 960) * 100));
          const topPct = Math.max(12, Math.min(90, (machine.coords.y / 520) * 100));

          return (
            <button
              key={machine.id}
              type="button"
              onClick={() => onSelectMachine(machine)}
              onMouseEnter={() => setHoveredMachine(machine)}
              onMouseLeave={() => setHoveredMachine((prev) => (prev?.id === machine.id ? null : prev))}
              onFocus={() => setHoveredMachine(machine)}
              onBlur={() => setHoveredMachine((prev) => (prev?.id === machine.id ? null : prev))}
              style={{ left: `${leftPct}%`, top: `${topPct}%` }}
              aria-label={`${machine.name}, ${EQUIPMENT_LABELS[machine.type]}, ${Math.round(machine.watts)} watts, ${style.label}`}
              className={`absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border shadow-sm transition-transform duration-150 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${style.bg} ${style.border} ${style.text}`}
            >
              <EquipmentIcon type={machine.type} className="w-4 h-4 shrink-0" />
              <div className="text-left leading-tight">
                <div className="text-[11px] font-semibold whitespace-nowrap">
                  {machine.name.split(' ').slice(-1)[0]}
                </div>
                <div className="text-[10px] font-mono tabular-nums whitespace-nowrap opacity-95">
                  {tier === 'offline' ? 'OFF' : `${Math.round(machine.watts)}W`}
                </div>
              </div>
            </button>
          );
        })}

        {/* Hover / Focus Tooltip Card */}
        {hoveredMachine && (
          <div
            role="status"
            className="pointer-events-none absolute left-4 bottom-4 z-20 bg-slate-900/95 text-white rounded-lg border border-slate-700 px-3.5 py-2.5 shadow-lg max-w-xs"
          >
            <div className="text-xs font-semibold text-white">
              {hoveredMachine.name}
            </div>
            <div className="text-[11px] text-slate-300 mt-0.5">
              {EQUIPMENT_LABELS[hoveredMachine.type]} · {FLOOR_ZONE_LABELS[hoveredMachine.floorZone]}
            </div>
            <div className="mt-1.5 flex items-center gap-3 text-xs font-mono tabular-nums">
              <span className="text-emerald-400 font-semibold">
                {Math.round(hoveredMachine.watts)} W
              </span>
              <span className="text-slate-300">
                {hoveredMachine.sessionWh.toFixed(1)} Wh
              </span>
              <span className="text-slate-400">
                {hoveredMachine.currentUser
                  ? showMemberNames
                    ? hoveredMachine.currentUser
                    : 'Member'
                  : 'Unoccupied'}
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
