import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Calendar, TrendingUp } from 'lucide-react';
import type { MonthlyYieldBundle } from '../hooks/useTelemetry';
import {
  calculateCostSaved,
  EQUIPMENT_LABELS,
  formatCurrencyValue,
  type CurrencyCode,
} from '../shared/energy';
import { EquipmentIcon } from './EquipmentIcon';

interface MonthlyYieldPanelProps {
  monthlyYield: MonthlyYieldBundle;
  currency: CurrencyCode;
  tariffRate: number;
}

export function MonthlyYieldPanel({
  monthlyYield,
  currency,
  tariffRate,
}: MonthlyYieldPanelProps) {
  const latestMonth = monthlyYield.monthlySeries[monthlyYield.monthlySeries.length - 1];
  const latestCo2Kg = latestMonth?.co2OffsetKg ?? 0;
  const latestCostSaved = calculateCostSaved(monthlyYield.currentMonthKwh, tariffRate);
  const annualTotalKwh = monthlyYield.monthlySeries.reduce((sum, m) => sum + m.totalKwh, 0);
  const maxTypeKwh = Math.max(
    1,
    ...monthlyYield.monthlyByWorkoutType.map((item) => item.monthlyKwh),
  );

  return (
    <section
      aria-label="Monthly kWh Generation Yield"
      className="space-y-6"
      data-testid="monthly-yield-panel"
    >
      {/* Hero Monthly Yield Summary Strip */}
      <div className="bg-slate-900 text-slate-100 rounded-xl border border-slate-800 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <Calendar className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <h2 className="text-sm font-semibold tracking-wide text-slate-100">
              Monthly Electricity Yield
            </h2>
            <span className="text-slate-500" aria-hidden="true">·</span>
            <span className="text-xs text-slate-400">{monthlyYield.currentMonthLabel}</span>
          </div>
          <span className="text-xs font-mono text-emerald-300">
            12-Month Rolling Total: {annualTotalKwh.toLocaleString('en-US', { maximumFractionDigits: 1 })} kWh
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div>
            <div className="text-xs text-slate-400">Yield This Month ({monthlyYield.currentMonthLabel})</div>
            <div
              className="mt-1 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white whitespace-nowrap"
              data-testid="monthly-current-kwh"
            >
              {monthlyYield.currentMonthKwh.toLocaleString('en-US', { maximumFractionDigits: 1 })}{' '}
              <span className="text-sm font-medium text-emerald-400">kWh</span>
            </div>
            <div className="mt-1 text-xs text-slate-400 font-mono tabular-nums">
              {latestMonth ? `${latestMonth.avgDailyKwh.toFixed(1)} kWh/day avg` : 'Monthly total'}
            </div>
          </div>

          <div className="lg:border-l lg:border-slate-800 lg:pl-5">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <TrendingUp className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
              <span>Projected Month-End Yield</span>
            </div>
            <div className="mt-1 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white whitespace-nowrap">
              {monthlyYield.projectedMonthKwh.toLocaleString('en-US', { maximumFractionDigits: 1 })}{' '}
              <span className="text-sm font-medium text-sky-400">kWh</span>
            </div>
            <div className="mt-1 text-xs text-slate-400">
              30-day run rate at current cadence
            </div>
          </div>

          <div className="lg:border-l lg:border-slate-800 lg:pl-5">
            <div className="text-xs text-slate-400">Monthly CO₂ Offset</div>
            <div className="mt-1 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white whitespace-nowrap">
              {latestCo2Kg.toLocaleString('en-US', { maximumFractionDigits: 1 })}{' '}
              <span className="text-sm font-medium text-slate-400">kg CO₂</span>
            </div>
            <div className="mt-1 text-xs text-emerald-400">
              Clean electricity fed into studio grid
            </div>
          </div>

          <div className="lg:border-l lg:border-slate-800 lg:pl-5">
            <div className="text-xs text-slate-400">Monthly Utility Savings</div>
            <div className="mt-1 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-emerald-400 whitespace-nowrap">
              {formatCurrencyValue(latestCostSaved, currency)}
            </div>
            <div className="mt-1 text-xs text-slate-400 font-mono tabular-nums">
              Tariff: {tariffRate} {currency}/kWh
            </div>
          </div>
        </div>
      </div>

      {/* 12-Month Bar Chart + Workout Type Monthly Contribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5">
          <div className="mb-4">
            <h3 className="text-base font-semibold text-slate-900">
              Month-by-Month Electricity Yield (kWh)
            </h3>
            <p className="text-xs text-slate-500">
              Cumulative kinetic kilowatt-hours generated across each month of the past year
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyYield.monthlySeries}
                margin={{ top: 8, right: 12, left: 0, bottom: 24 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: '#64748B' }}
                  interval={0}
                  angle={-22}
                  textAnchor="end"
                  height={44}
                />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} unit=" kWh" width={76} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="totalKwh"
                  name="Monthly Yield (kWh)"
                  fill="#059669"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Monthly kWh Yield by Workout Type
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Share of {monthlyYield.currentMonthLabel} output ({monthlyYield.currentMonthKwh.toLocaleString('en-US', { maximumFractionDigits: 1 })} kWh) contributed per machine class
            </p>

            <div className="space-y-3.5">
              {monthlyYield.monthlyByWorkoutType.map((item) => {
                const widthPct = Math.round((item.monthlyKwh / maxTypeKwh) * 100);
                return (
                  <div key={item.type} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 font-medium text-slate-800">
                        <EquipmentIcon type={item.type} className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span>{EQUIPMENT_LABELS[item.type]}</span>
                      </div>
                      <div className="font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        <span className="font-semibold">{item.monthlyKwh.toFixed(1)} kWh</span>{' '}
                        <span className="text-slate-500">({item.sharePct}%)</span>
                      </div>
                    </div>
                    <svg
                      viewBox="0 0 100 8"
                      preserveAspectRatio="none"
                      className="h-2 w-full rounded-full overflow-hidden"
                      aria-hidden="true"
                    >
                      <rect x="0" y="0" width="100" height="8" fill="#F1F5F9" />
                      <rect x="0" y="0" width={widthPct} height="8" fill="#059669" />
                    </svg>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Monthly Yield Breakdown Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Monthly Harvest Ledger</h3>
            <p className="text-xs text-slate-500">
              Monthly kWh totals, daily average output, CO₂ reduction, and tariff savings
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2.5 px-5 text-left font-medium">Month</th>
                <th className="py-2.5 px-4 text-right font-medium">Total Yield (kWh)</th>
                <th className="py-2.5 px-4 text-right font-medium">Daily Avg</th>
                <th className="py-2.5 px-4 text-right font-medium">Days</th>
                <th className="py-2.5 px-4 text-right font-medium">CO₂ Offset</th>
                <th className="py-2.5 px-5 text-right font-medium">Cost Saved</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[...monthlyYield.monthlySeries].reverse().map((row) => (
                <tr key={row.monthKey} className="hover:bg-slate-50">
                  <td className="py-2.5 px-5 font-medium text-slate-900">{row.label}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                    {row.totalKwh.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kWh
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {row.avgDailyKwh.toFixed(1)} kWh/d
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500">
                    {row.daysRecorded}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {row.co2OffsetKg.toLocaleString('en-US', { maximumFractionDigits: 1 })} kg
                  </td>
                  <td className="py-2.5 px-5 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                    {formatCurrencyValue(calculateCostSaved(row.totalKwh, tariffRate), currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
