import { BatteryCharging, Building2, Gauge, Radio, TrendingUp, Zap } from 'lucide-react';
import type { TelemetrySnapshot } from '../hooks/useTelemetry';

interface LivePowerGridProps {
  snapshot: TelemetrySnapshot;
  connectionState: 'connecting' | 'live' | 'reconnecting';
}

export function LivePowerGrid({ snapshot, connectionState }: LivePowerGridProps) {
  const maxFacilityKw = Math.max(
    4,
    snapshot.machines.reduce((sum, m) => sum + (m.isActive ? m.ratedMaxWatts : 0), 0) / 1000,
  );
  const ratio = Math.min(1, snapshot.totalCurrentKw / maxFacilityKw);
  const arcLength = 157; // Half circle r=50 -> pi*50
  const dashOffset = arcLength * (1 - ratio);

  // Sparkline SVG points scaled to recent dynamic window
  const pts = snapshot.todaySparklineKw;
  const maxPt = Math.max(...pts) + 0.12;
  const minPt = Math.max(0, Math.min(...pts) - 0.12);
  const span = Math.max(0.25, maxPt - minPt);
  const sparkPoints = pts
    .map((v, idx) => {
      const x = (idx / Math.max(1, pts.length - 1)) * 120;
      const y = 32 - ((v - minPt) / span) * 26;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <section
      aria-label="Live Power Grid Telemetry"
      className="bg-slate-900 text-slate-100 rounded-xl border border-slate-800 p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-800">
        <div className="flex items-center gap-2.5">
          <Zap className="w-4 h-4 text-emerald-400" aria-hidden="true" />
          <h2 className="text-sm font-semibold tracking-wide text-slate-100">
            Live Power Grid
          </h2>
          <span className="text-slate-500" aria-hidden="true">·</span>
          <span className="text-xs text-slate-400">{snapshot.settings.facilityName}</span>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono">
          <Radio
            className={`w-3.5 h-3.5 ${
              connectionState === 'live'
                ? 'text-emerald-400'
                : connectionState === 'connecting'
                  ? 'text-amber-400'
                  : 'text-rose-400'
            }`}
            aria-hidden="true"
          />
          <span className={connectionState === 'live' ? 'text-emerald-300' : 'text-amber-300'}>
            {connectionState === 'live'
              ? 'Stream live (1 Hz)'
              : connectionState === 'connecting'
                ? 'Connecting stream'
                : 'Reconnecting stream'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.3fr_1.35fr_0.95fr_0.95fr_1.15fr] gap-5 items-center">
        {/* 1. Total Current Output Gauge */}
        <div className="flex items-center gap-3.5">
          <div className="relative w-26 h-15 shrink-0">
            <svg viewBox="0 0 120 70" className="w-full h-full" aria-hidden="true">
              <path
                d="M 10 60 A 50 50 0 0 1 110 60"
                fill="none"
                stroke="#1E293B"
                strokeWidth="10"
                strokeLinecap="round"
              />
              <path
                d="M 10 60 A 50 50 0 0 1 110 60"
                fill="none"
                stroke="#10B981"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={arcLength}
                strokeDashoffset={dashOffset}
                className="transition-[stroke-dashoffset] duration-500 ease-out"
              />
            </svg>
            <div className="absolute inset-x-0 bottom-0 text-center">
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                {Math.round(ratio * 100)}% cap
              </span>
            </div>
          </div>
          <div className="min-w-0">
            <div className="text-xs text-slate-400 whitespace-nowrap">Total Output</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-white whitespace-nowrap" data-testid="live-total-kw">
              {snapshot.totalCurrentKw.toFixed(2)} <span className="text-sm font-medium text-emerald-400">kW</span>
            </div>
            <div className="text-xs text-slate-400 font-mono tabular-nums whitespace-nowrap">
              {Math.round(snapshot.totalCurrentKw * 1000)} W live load
            </div>
          </div>
        </div>

        {/* 2. Today's Generation + Sparkline */}
        <div className="lg:border-l lg:border-slate-800 lg:pl-5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-slate-400 whitespace-nowrap">Today&apos;s Generation</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-white whitespace-nowrap" data-testid="live-today-kwh">
              {snapshot.todayKwh.toFixed(2)} <span className="text-sm font-medium text-slate-400">kWh</span>
            </div>
            <div className="text-xs text-emerald-400 font-mono tabular-nums whitespace-nowrap">
              +{(snapshot.todayKwh * snapshot.settings.emissionFactorKgPerKwh).toFixed(1)} kg CO₂ offset
            </div>
          </div>
          <svg viewBox="0 0 120 36" className="w-20 h-9 shrink-0" aria-hidden="true">
            <polyline
              fill="none"
              stroke="#34D399"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={sparkPoints}
            />
          </svg>
        </div>

        {/* 3. Peak Output Today */}
        <div className="lg:border-l lg:border-slate-800 lg:pl-5">
          <div className="flex items-center gap-1.5 text-xs text-slate-400 whitespace-nowrap">
            <TrendingUp className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
            <span>Peak Output Today</span>
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-white mt-0.5 whitespace-nowrap">
            {snapshot.todayPeakKw.toFixed(2)} <span className="text-sm font-medium text-slate-400">kW</span>
          </div>
          <div className="text-xs text-slate-400 font-mono tabular-nums whitespace-nowrap">
            Recorded at {snapshot.todayPeakTime}
          </div>
        </div>

        {/* 4. Active Machines */}
        <div className="lg:border-l lg:border-slate-800 lg:pl-5">
          <div className="flex items-center gap-1.5 text-xs text-slate-400 whitespace-nowrap">
            <Gauge className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
            <span>Active Machines</span>
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-white mt-0.5 whitespace-nowrap" data-testid="live-active-machines">
            {snapshot.activeMachinesCount}{' '}
            <span className="text-sm font-normal text-slate-400">of {snapshot.totalMachinesCount} online</span>
          </div>
          <div className="text-xs text-slate-400 whitespace-nowrap">
            {snapshot.machines.filter((m) => m.status === 'maintenance').length} in maintenance
          </div>
        </div>

        {/* 5. Grid Status */}
        <div className="lg:border-l lg:border-slate-800 lg:pl-6">
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            {snapshot.energyFlow.gridStatusLabel === 'Charging Battery Bank' ? (
              <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            ) : (
              <Building2 className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            )}
            <span>Grid Status</span>
          </div>
          <div className="text-base font-semibold text-white mt-1">
            {snapshot.energyFlow.gridStatusLabel}
          </div>
          <div className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
            Battery {snapshot.settings.batterySocPct.toFixed(1)}% SoC · {snapshot.energyFlow.netEfficiencyPct}% eff
          </div>
        </div>
      </div>
    </section>
  );
}
