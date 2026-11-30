import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import {
  calculateCostSaved,
  calculateHomesPoweredHours,
  EQUIPMENT_LABELS,
  formatCurrencyValue,
  type CurrencyCode,
  type DailyImpactRecord,
  type EquipmentType,
  type FacilitySettings,
  type LeaderboardMember,
  type WorkoutSessionLog,
} from '../shared/energy';
import type { MonthlyYieldBundle } from '../hooks/useTelemetry';
import { MonthlyYieldPanel } from '../components/MonthlyYieldPanel';
import { WorkoutYieldSection } from '../components/WorkoutYieldSection';

interface AnalyticsResponse {
  range: string;
  settings: FacilitySettings;
  summary: {
    totalKwh: number;
    co2OffsetKg: number;
    treesEquivalent: number;
    costSaved: number;
  };
  trends: DailyImpactRecord[];
  heatmapMatrix: number[][];
  machineComparison: Array<{
    type: EquipmentType;
    avgWatts: number;
    peakWatts: number;
    machineCount: number;
  }>;
  workoutLogs: WorkoutSessionLog[];
  monthlyYield: MonthlyYieldBundle;
  topWeeklyMembers: LeaderboardMember[];
}

interface AnalyticsPageProps {
  onNavigate: (path: string) => void;
}

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function AnalyticsPage({ onNavigate }: AnalyticsPageProps) {
  const [range, setRange] = useState<'today' | 'week' | 'month' | 'year' | 'custom'>('week');
  const [customStart, setCustomStart] = useState('2026-11-10');
  const [customEnd, setCustomEnd] = useState('2026-11-30');
  const [currencyOverride, setCurrencyOverride] = useState<CurrencyCode | null>(null);
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hoveredCell, setHoveredCell] = useState<{ day: string; hour: number; kwh: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ range });
        if (range === 'custom') {
          params.set('start', customStart);
          params.set('end', customEnd);
        }
        const res = await fetch(`/api/analytics?${params.toString()}`);
        if (!res.ok) throw new Error('Failed to load analytics');
        const json = (await res.json()) as AnalyticsResponse;
        if (!cancelled) setData(json);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load analytics');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [range, customStart, customEnd]);

  const activeCurrency: CurrencyCode = currencyOverride ?? data?.settings.currency ?? 'USD';
  // Display rate conversion if user previews USD vs INR toggle locally
  const displayTariffRate =
    data && currencyOverride && currencyOverride !== data.settings.currency
      ? currencyOverride === 'INR'
        ? Number((data.settings.tariffRate * 83).toFixed(2))
        : Number((data.settings.tariffRate / 83).toFixed(2))
      : data?.settings.tariffRate ?? 0.18;

  const displayedCostSaved = data
    ? calculateCostSaved(data.summary.totalKwh, displayTariffRate)
    : 0;

  const handleExportCsv = () => {
    window.location.assign(`/api/analytics/export?range=${encodeURIComponent(range)}`);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Energy &amp; Environmental Analytics
          </h1>
          <p className="text-sm text-slate-600">
            Historical generation trends, peak facility demand hours, equipment benchmarks, and carbon offsets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg" role="group" aria-label="Currency display">
            {(['USD', 'INR'] as CurrencyCode[]).map((cur) => (
              <button
                key={cur}
                type="button"
                onClick={() => setCurrencyOverride(cur)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                  activeCurrency === cur
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cur === 'USD' ? '$ USD' : '₹ INR'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Time Range Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-3 rounded-xl border border-slate-200">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg" role="group" aria-label="Time range">
          {(['today', 'week', 'month', 'year', 'custom'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                range === r
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        {range === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label htmlFor="analytics-start" className="text-slate-600 font-medium">From</label>
            <input
              id="analytics-start"
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 font-mono text-xs"
            />
            <label htmlFor="analytics-end" className="text-slate-600 font-medium">To</label>
            <input
              id="analytics-end"
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 font-mono text-xs"
            />
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-sm text-rose-800">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" aria-busy="true">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-xl bg-slate-200 animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* Environmental Impact Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs font-medium text-slate-500">Total Energy Harvested</div>
              <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900" data-testid="analytics-total-kwh">
                {data.summary.totalKwh.toLocaleString('en-US', { maximumFractionDigits: 1 })} kWh
              </div>
              <div className="mt-1 text-xs text-emerald-700">
                {calculateHomesPoweredHours(data.summary.totalKwh)} home-hours powered
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs font-medium text-slate-500">CO₂ Offset</div>
              <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                {data.summary.co2OffsetKg.toLocaleString('en-US', { maximumFractionDigits: 1 })} kg
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Factor: {data.settings.emissionFactorKgPerKwh.toFixed(2)} kg CO₂/kWh
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs font-medium text-slate-500">Trees Planted Equivalent</div>
              <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                {data.summary.treesEquivalent.toFixed(1)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Based on 21 kg CO₂/tree/year
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs font-medium text-slate-500">Utility Cost Savings</div>
              <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700">
                {formatCurrencyValue(displayedCostSaved, activeCurrency)}
              </div>
              <div className="mt-1 text-xs text-slate-500 font-mono">
                Rate: {displayTariffRate} {activeCurrency}/kWh
              </div>
            </div>
          </div>

          {/* Generation Trends + Machine Performance Comparison */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5">
              <h2 className="text-base font-semibold text-slate-900">Generation Trends</h2>
              <p className="text-xs text-slate-500 mb-4">
                {range === 'today' ? 'Hourly energy output (kWh)' : 'Period energy output (kWh)'}
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.trends} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="kwhGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#059669" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} unit=" kWh" width={62} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        borderColor: '#334155',
                        borderRadius: '8px',
                        color: '#F8FAFC',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="totalKwh"
                      name="Energy (kWh)"
                      stroke="#059669"
                      strokeWidth={2}
                      fill="url(#kwhGrad)"
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5">
              <h2 className="text-base font-semibold text-slate-900">
                Machine Performance Comparison
              </h2>
              <p className="text-xs text-slate-500 mb-4">
                Average vs. peak sustained wattage by equipment category
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.machineComparison.map((m) => ({
                      ...m,
                      label: EQUIPMENT_LABELS[m.type].replace(' Machine', '').replace('Stationary ', ''),
                    }))}
                    margin={{ top: 8, right: 12, left: 0, bottom: 28 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#64748B' }} interval={0} angle={-18} textAnchor="end" height={48} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} unit="W" width={48} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        borderColor: '#334155',
                        borderRadius: '8px',
                        color: '#F8FAFC',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="avgWatts" name="Avg Watts" fill="#059669" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="peakWatts" name="Peak Watts" fill="#0284C7" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Peak Hours Heatmap */}
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Peak Hours Heatmap</h2>
                <p className="text-xs text-slate-500">
                  Average hourly generation intensity across day of week and hour of day
                </p>
              </div>
              <div className="text-xs font-mono text-slate-600">
                {hoveredCell
                  ? `${hoveredCell.day} ${String(hoveredCell.hour).padStart(2, '0')}:00 — ${hoveredCell.kwh.toFixed(2)} kWh`
                  : 'Hover a cell to inspect hourly load'}
              </div>
            </div>

            <div className="overflow-x-auto">
              <div className="min-w-[680px] space-y-1.5">
                <div className="grid grid-cols-[48px_repeat(24,minmax(0,1fr))] gap-1 text-[10px] font-mono text-slate-500">
                  <div />
                  {Array.from({ length: 24 }, (_, hr) => (
                    <div key={hr} className="text-center">
                      {hr % 3 === 0 ? `${String(hr).padStart(2, '0')}` : ''}
                    </div>
                  ))}
                </div>

                {data.heatmapMatrix.map((hours, dayIdx) => (
                  <div key={DAY_NAMES[dayIdx]} className="grid grid-cols-[48px_repeat(24,minmax(0,1fr))] gap-1 items-center">
                    <div className="text-xs font-medium text-slate-600">{DAY_NAMES[dayIdx]}</div>
                    {hours.map((kwh, hrIdx) => {
                      const tone =
                        kwh >= 4.0
                          ? 'bg-emerald-700'
                          : kwh >= 3.0
                            ? 'bg-emerald-500'
                            : kwh >= 2.0
                              ? 'bg-emerald-300'
                              : kwh >= 1.0
                                ? 'bg-emerald-100'
                                : 'bg-slate-100';
                      return (
                        <button
                          key={hrIdx}
                          type="button"
                          onMouseEnter={() => setHoveredCell({ day: DAY_NAMES[dayIdx], hour: hrIdx, kwh })}
                          onFocus={() => setHoveredCell({ day: DAY_NAMES[dayIdx], hour: hrIdx, kwh })}
                          aria-label={`${DAY_NAMES[dayIdx]} ${hrIdx}:00, ${kwh.toFixed(2)} kilowatt hours`}
                          className={`h-6 rounded-xs ${tone} transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-slate-900`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Monthly kWh Yield & 12-Month Breakdown */}
          <MonthlyYieldPanel
            monthlyYield={data.monthlyYield}
            currency={activeCurrency}
            tariffRate={displayTariffRate}
          />

          {/* Per-Hour Workout Yield & Session Attribution Ledger */}
          <WorkoutYieldSection workoutLogs={data.workoutLogs} showMemberNames={true} />

          {/* Weekly Top 10 Contributor Preview */}
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Weekly Top 10 Energy Contributors
                </h2>
                <p className="text-xs text-slate-500">
                  Members leading clean electricity generation this week
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/leaderboard')}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800"
              >
                Full Leaderboard
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2.5 text-left font-medium">Rank</th>
                    <th className="py-2.5 text-left font-medium">Member</th>
                    <th className="py-2.5 text-right font-medium">Weekly kWh</th>
                    <th className="py-2.5 text-right font-medium">Avg Watts</th>
                    <th className="py-2.5 text-right font-medium">Streak</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.topWeeklyMembers.map((member, idx) => (
                    <tr key={member.id} className="hover:bg-slate-50">
                      <td className="py-2.5 font-mono tabular-nums text-slate-500">#{idx + 1}</td>
                      <td className="py-2.5 font-medium text-slate-900">{member.name}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-emerald-700">
                        {member.weeklyKwh.toFixed(2)} kWh
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {member.avgWatts} W
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-600">
                        {member.streakDays}d
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
