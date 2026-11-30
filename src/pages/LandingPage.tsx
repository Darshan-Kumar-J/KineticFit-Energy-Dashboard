import { useState } from 'react';
import { ArrowRight, Lock } from 'lucide-react';
import type { TelemetrySnapshot } from '../hooks/useTelemetry';
import {
  calculateCo2OffsetKg,
  calculateTreesEquivalent,
  EQUIPMENT_LABELS,
  WORKOUT_HOURLY_SPECS,
  type EquipmentType,
} from '../shared/energy';
import { EquipmentIcon } from '../components/EquipmentIcon';
import { ResilientImage } from '../components/ResilientImage';

interface LandingPageProps {
  snapshot: TelemetrySnapshot | null;
  onNavigate: (path: string) => void;
}

const STEP_EQUIPMENT_BENCHMARKS: Array<{
  type: EquipmentType;
  mechanism: string;
}> = [
  { type: 'bike', mechanism: 'Brushless permanent-magnet flywheel alternator' },
  { type: 'rower', mechanism: 'Linear pull-stroke regenerative clutch' },
  { type: 'treadmill', mechanism: 'Low-friction belt roller dynamo' },
  { type: 'stair_climber', mechanism: 'Vertical step-drive gear reducer' },
  { type: 'elliptical', mechanism: 'Dual-crank reciprocating generator' },
  { type: 'cable', mechanism: 'Eccentric-damped tension spool' },
  { type: 'arm_ergometer', mechanism: 'Upper-body rotary stator' },
];

export function LandingPage({ snapshot, onNavigate }: LandingPageProps) {
  const [selectedEquip, setSelectedEquip] = useState<EquipmentType>('bike');

  const todayKwh = snapshot?.todayKwh ?? 40.8;
  const monthlyKwh = snapshot?.monthlyYield.currentMonthKwh ?? snapshot?.monthlyTotalKwh ?? 1380;
  const monthLabel = snapshot?.monthlyYield.currentMonthLabel ?? 'This Month';
  const emissionFactor = snapshot?.settings.emissionFactorKgPerKwh ?? 0.82;
  const co2Saved = calculateCo2OffsetKg(todayKwh, emissionFactor);
  const treesEq = calculateTreesEquivalent(co2Saved);
  const activeBenchmark =
    STEP_EQUIPMENT_BENCHMARKS.find((b) => b.type === selectedEquip) ?? STEP_EQUIPMENT_BENCHMARKS[0];
  const activeSpec = WORKOUT_HOURLY_SPECS[activeBenchmark.type];

  return (
    <div className="bg-slate-50 text-slate-900">
      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-12 lg:pt-14 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-semibold tracking-normal text-emerald-700">
              Human-Powered Microgrid Telemetry
            </p>
            <h1
              className="mt-3 font-bold tracking-tight text-slate-900 leading-[1.08]"
              style={{ fontSize: 'clamp(2.25rem, 4vw, 3.75rem)', textWrap: 'balance' }}
            >
              Power Your Workout. Power Your World.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
              KineticFit converts mechanical effort from treadmills, stationary bikes, rowers, and strength rigs into metered DC electricity—feeding your fitness center&apos;s lighting and HVAC in real time.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={() => onNavigate('/dashboard')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
              >
                <span>View Live Dashboard</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/admin')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Lock className="w-4 h-4 text-slate-600" aria-hidden="true" />
                <span>Facility Login</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[280px] rounded-xl overflow-hidden border border-slate-200 bg-slate-900">
              <ResilientImage
                src="/src/assets/images/hero_kinetic_gym_1796057516047.jpg"
                alt="Sunlit sustainable fitness studio equipped with kinetic energy harvesting treadmills and stationary bikes"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-Width Live Impact Counter Strip */}
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white rounded-xl border border-slate-200 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="p-5 sm:p-6">
            <div className="text-xs font-medium text-slate-500">Generated Today (Live Facility)</div>
            <div className="mt-1 text-3xl font-bold font-mono tabular-nums text-slate-900 whitespace-nowrap" data-testid="hero-today-kwh">
              {todayKwh.toFixed(2)} <span className="text-base font-medium text-emerald-700">kWh</span>
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {snapshot ? `${snapshot.activeMachinesCount} active machines feeding microgrid` : 'Syncing telemetry stream'}
            </div>
          </div>

          <div className="p-5 sm:p-6">
            <div className="text-xs font-medium text-slate-500">Monthly Yield ({monthLabel})</div>
            <div className="mt-1 text-3xl font-bold font-mono tabular-nums text-slate-900 whitespace-nowrap" data-testid="hero-monthly-kwh">
              {monthlyKwh.toLocaleString('en-US', { maximumFractionDigits: 1 })}{' '}
              <span className="text-base font-medium text-emerald-700">kWh</span>
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {snapshot
                ? `Projected ${snapshot.monthlyYield.projectedMonthKwh.toLocaleString('en-US', { maximumFractionDigits: 0 })} kWh month-end`
                : 'Cumulative monthly harvest'}
            </div>
          </div>

          <div className="p-5 sm:p-6">
            <div className="text-xs font-medium text-slate-500">CO₂ Emissions Avoided Today</div>
            <div className="mt-1 text-3xl font-bold font-mono tabular-nums text-slate-900 whitespace-nowrap">
              {co2Saved.toFixed(1)} <span className="text-base font-medium text-emerald-700">kg CO₂</span>
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Calculated at {emissionFactor.toFixed(2)} kg CO₂/kWh grid factor
            </div>
          </div>

          <div className="p-5 sm:p-6">
            <div className="text-xs font-medium text-slate-500">Annual Tree Absorption Equivalent</div>
            <div className="mt-1 text-3xl font-bold font-mono tabular-nums text-slate-900 whitespace-nowrap">
              {treesEq.toFixed(1)} <span className="text-base font-medium text-emerald-700">trees</span>
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {snapshot
                ? `${snapshot.monthlyTotalKwh.toLocaleString('en-US', { maximumFractionDigits: 0 })} kWh harvested over last 30 days`
                : '30-day rolling total'}
            </div>
          </div>
        </div>
      </section>

      {/* How It Works — 3-Step Kinetic Conversion */}
      <section className="border-y border-slate-200 bg-white py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                From Human Cadence to Clean Building Power
              </h2>
              <p className="mt-2 text-sm sm:text-base text-slate-600 max-w-2xl">
                Select an equipment family below to inspect its mechanical-to-electrical conversion profile.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-lg">
              {STEP_EQUIPMENT_BENCHMARKS.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => setSelectedEquip(item.type)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    selectedEquip === item.type
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {EQUIPMENT_LABELS[item.type]}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-xl border border-slate-200 bg-slate-50">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">01. Workout Motion</span>
                <EquipmentIcon type={activeBenchmark.type} className="w-5 h-5 text-emerald-700" />
              </div>
              <h3 className="mt-3 text-lg font-bold text-slate-900">
                {EQUIPMENT_LABELS[activeBenchmark.type]}
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                {activeBenchmark.mechanism}. Typical pace: {activeSpec.typicalPace}.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-slate-200 bg-slate-50">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">02. Hourly Yield Rate</span>
                <span className="text-xs font-mono font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                  {activeSpec.avgWhPerHour} Wh/hr · {activeSpec.avgKwhPerHour.toFixed(3)} kWh/hr
                </span>
              </div>
              <h3 className="mt-3 text-lg font-bold text-slate-900">
                48V MPPT Micro-Inversion
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Generates <span className="font-mono font-semibold text-slate-800">{activeSpec.minWhPerHour}–{activeSpec.maxWhPerHour} Wh/hr</span> conditioned across a shared 48V bus at 97.5% efficiency without jarring resistance spikes.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-slate-200 bg-slate-50">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">03. Facility Electricity</span>
                <span className="text-xs font-mono font-semibold text-slate-700 tabular-nums">
                  50 Hz AC Sync
                </span>
              </div>
              <h3 className="mt-3 text-lg font-bold text-slate-900">
                Battery &amp; Building Microgrid
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Grid-tie inverters route clean power directly to studio lighting and ventilation or store surplus in LiFePO₄ racks for peak tariff shaving.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Blurred Live Gym Floor Map Teaser */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-16">
        <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">Live Gym Floor Map Preview</h2>
              <p className="text-sm text-slate-600 mt-1">
                Inspect every machine&apos;s real-time wattage, zone load, and energy flow in the live dashboard.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/dashboard')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0"
            >
              <span>Open Live Floor Map</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="relative rounded-lg border border-slate-200 bg-slate-100 overflow-hidden h-64 sm:h-72">
            {/* Blurred floor plan teaser */}
            <div className="absolute inset-0 p-6 grid grid-cols-3 gap-4 filter blur-[4px] opacity-75 pointer-events-none select-none" aria-hidden="true">
              <div className="col-span-2 rounded-lg bg-white border border-slate-300 p-4 grid grid-cols-4 gap-3 items-center">
                {(snapshot?.machines ?? []).slice(0, 8).map((m) => (
                  <div key={m.id} className="h-14 rounded-lg bg-emerald-600/80 text-white p-2 text-xs font-mono">
                    {Math.round(m.watts)}W
                  </div>
                ))}
              </div>
              <div className="rounded-lg bg-white border border-slate-300 p-4 grid grid-cols-2 gap-3 items-center">
                {(snapshot?.machines ?? []).slice(8, 12).map((m) => (
                  <div key={m.id} className="h-14 rounded-lg bg-amber-500/80 text-slate-950 p-2 text-xs font-mono">
                    {Math.round(m.watts)}W
                  </div>
                ))}
              </div>
            </div>

            <div className="relative z-10 h-full flex flex-col items-center justify-center bg-slate-900/20 p-6 text-center">
              <div className="bg-white/95 backdrop-blur rounded-xl border border-slate-200 px-6 py-5 shadow-md max-w-md">
                <div className="text-sm font-semibold text-slate-900">
                  {snapshot
                    ? `${snapshot.activeMachinesCount} of ${snapshot.totalMachinesCount} machines generating ${snapshot.totalCurrentKw.toFixed(2)} kW right now`
                    : 'Real-time floor map ready'}
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Hover nodes for instant rider output, inspect DC-to-AC conversion losses, and filter by floor zone.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('/dashboard')}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg"
                >
                  <span>Enter Live Dashboard</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Proof & Testimonials Adjacent to Facility Photo */}
      <section className="border-t border-slate-200 bg-white py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-5">
              <div className="h-full min-h-[260px] rounded-xl overflow-hidden border border-slate-200">
                <ResilientImage
                  src="/src/assets/images/facility_cardio_bay_1796057518370.jpg"
                  alt="Athletes training on stationary kinetic bikes inside a sunlit modern fitness center"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col justify-between gap-6">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
                  Proven Across Commercial Studios &amp; University Rec Centers
                </h2>
                <p className="mt-2 text-sm text-slate-600">
                  Measured facility outcomes over 12 months of continuous kinetic harvesting.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <blockquote className="p-5 rounded-xl border border-slate-200 bg-slate-50">
                  <p className="text-sm text-slate-700 leading-relaxed">
                    &ldquo;Retrofitting 18 cardio stations cut our evening HVAC peak draw by 14.2% and lifted group cycling attendance by 28% within one quarter.&rdquo;
                  </p>
                  <footer className="mt-4 text-xs text-slate-600">
                    <span className="font-semibold text-slate-900">Kiran Deshmukh</span> · Director of Operations, Apex Performance Club
                  </footer>
                </blockquote>

                <blockquote className="p-5 rounded-xl border border-slate-200 bg-slate-50">
                  <p className="text-sm text-slate-700 leading-relaxed">
                    &ldquo;Students track their session Wh against residence-hall lighting loads. Over two semesters we harvested 18.4 MWh directly from rec center workouts.&rdquo;
                  </p>
                  <footer className="mt-4 text-xs text-slate-600">
                    <span className="font-semibold text-slate-900">Dr. Maya Lin</span> · Campus Sustainability Lead, Pacific Polytech
                  </footer>
                </blockquote>
              </div>

              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center gap-x-8 gap-y-2 text-xs font-semibold text-slate-500">
                <span>Apex Performance Club</span>
                <span>Pacific Polytech Rec</span>
                <span>Verdant Athletic Labs</span>
                <span>Nordic Grid Fitness</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-slate-50 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <div className="font-semibold text-slate-800">KineticFit Energy Dashboard</div>
          <div className="flex flex-wrap items-center gap-5">
            <a href="/dashboard" onClick={(e) => { e.preventDefault(); onNavigate('/dashboard'); }} className="hover:text-slate-800">Live Dashboard</a>
            <a href="/analytics" onClick={(e) => { e.preventDefault(); onNavigate('/analytics'); }} className="hover:text-slate-800">Analytics</a>
            <a href="/leaderboard" onClick={(e) => { e.preventDefault(); onNavigate('/leaderboard'); }} className="hover:text-slate-800">Leaderboard</a>
            <a href="/impact" onClick={(e) => { e.preventDefault(); onNavigate('/impact'); }} className="hover:text-slate-800">Public Impact</a>
            <a href="/admin" onClick={(e) => { e.preventDefault(); onNavigate('/admin'); }} className="hover:text-slate-800">Facility Admin</a>
          </div>
          <div>© 2026 KineticFit Systems</div>
        </div>
      </footer>
    </div>
  );
}
