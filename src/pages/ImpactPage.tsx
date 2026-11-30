import { useState } from 'react';
import { Check, Code2, Copy, Download, FileText } from 'lucide-react';
import type { TelemetrySnapshot } from '../hooks/useTelemetry';
import {
  calculateCo2OffsetKg,
  calculateCostSaved,
  calculateHomesPoweredHours,
  calculateTreesEquivalent,
  formatCurrencyValue,
} from '../shared/energy';
import { ResilientImage } from '../components/ResilientImage';

interface ImpactPageProps {
  snapshot: TelemetrySnapshot | null;
}

export function ImpactPage({ snapshot }: ImpactPageProps) {
  const [copiedEmbed, setCopiedEmbed] = useState(false);

  const monthlyKwh = snapshot?.monthlyTotalKwh ?? 1428.5;
  const emissionFactor = snapshot?.settings.emissionFactorKgPerKwh ?? 0.82;
  const tariffRate = snapshot?.settings.tariffRate ?? 0.18;
  const currency = snapshot?.settings.currency ?? 'USD';

  const co2Kg = calculateCo2OffsetKg(monthlyKwh, emissionFactor);
  const trees = calculateTreesEquivalent(co2Kg);
  const homesHr = calculateHomesPoweredHours(monthlyKwh);
  const costSaved = calculateCostSaved(monthlyKwh, tariffRate);

  const originUrl = typeof window !== 'undefined' ? window.location.origin : 'https://kineticfit.studio';
  const embedSnippet = `<iframe src="${originUrl}/impact?embed=1" width="100%" height="260" style="border:1px solid #E2E8F0;border-radius:12px;" title="KineticFit Live Sustainability Impact"></iframe>`;

  const handleDownloadMonthlyPng = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 675;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, 1200, 675);

    ctx.fillStyle = '#10B981';
    ctx.fillRect(64, 60, 96, 8);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 20px sans-serif';
    ctx.fillText('THIS MONTH AT A GLANCE · KINETICFIT SUSTAINABILITY REPORT', 64, 112);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 44px sans-serif';
    ctx.fillText(snapshot?.settings.facilityName ?? 'KineticFit Flagship Studio', 64, 174);

    const cards = [
      { label: 'CLEAN ELECTRICITY', value: `${monthlyKwh.toFixed(1)} kWh` },
      { label: 'CO2 EMISSIONS OFFSET', value: `${co2Kg.toFixed(1)} kg` },
      { label: 'TREES EQUIVALENT', value: `${trees.toFixed(1)} trees` },
      { label: 'HOMES POWERED (1H)', value: `${homesHr.toFixed(0)} homes` },
    ];

    cards.forEach((c, idx) => {
      const x = 64 + idx * 276;
      const y = 240;
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(x, y, 252, 220);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, 252, 220);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 15px sans-serif';
      ctx.fillText(c.label, x + 22, y + 48);

      ctx.fillStyle = '#34D399';
      ctx.font = '700 38px monospace';
      ctx.fillText(c.value, x + 22, y + 125);
    });

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '500 20px sans-serif';
    ctx.fillText(
      `Utility Savings: ${formatCurrencyValue(costSaved, currency)}  ·  Active Stations: ${snapshot?.totalMachinesCount ?? 14}`,
      64,
      545,
    );
    ctx.fillStyle = '#64748B';
    ctx.font = '400 16px sans-serif';
    ctx.fillText('Generated directly from live KineticFit microgrid telemetry', 64, 605);

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = 'kineticfit-month-at-a-glance.png';
    a.click();
  };

  const handleDownloadPressKit = () => {
    const factsheet = [
      `KINETICFIT ENERGY DASHBOARD — FACILITY PRESS FACTSHEET`,
      `Facility: ${snapshot?.settings.facilityName ?? 'KineticFit Flagship Studio'}`,
      `Generated Date: ${new Date().toISOString().slice(0, 10)}`,
      ``,
      `30-DAY SUSTAINABILITY SUMMARY`,
      `- Total Clean Electricity Harvested: ${monthlyKwh.toFixed(2)} kWh`,
      `- CO2 Emissions Avoided: ${co2Kg.toFixed(2)} kg (${emissionFactor} kg CO2/kWh)`,
      `- Tree Absorption Equivalent: ${trees.toFixed(1)} mature trees/yr`,
      `- Residential Homes Powered (1h): ${homesHr.toFixed(1)} homes`,
      `- Utility Savings: ${formatCurrencyValue(costSaved, currency)}`,
      ``,
      `CONNECTED HARDWARE ARCHITECTURE`,
      `- Supported Equipment: Treadmills, Ellipticals, Stationary Bikes, Rowers, Stair Climbers, Cable Pulls, Arm Ergometers`,
      `- Conversion Bus: 48V DC MPPT (97.5%) -> Hybrid Inverter (94.2%) -> LiFePO4 Bank & Building Microgrid`,
    ].join('\n');

    const blob = new Blob([factsheet], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kineticfit-press-factsheet.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyEmbed = async () => {
    try {
      await navigator.clipboard.writeText(embedSnippet);
      setCopiedEmbed(true);
      window.setTimeout(() => setCopiedEmbed(false), 2500);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8">
      {/* Header Showcase */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-center">
          <p className="text-xs font-semibold text-emerald-700">
            Public Sustainability Showcase
          </p>
          <h1
            className="mt-2 font-bold tracking-tight text-slate-900 leading-tight"
            style={{ fontSize: 'clamp(2rem, 3.5vw, 3rem)', textWrap: 'balance' }}
          >
            30 Days of Human-Powered Grid Impact
          </h1>
          <p className="mt-3 text-base text-slate-600 max-w-2xl">
            Every watt harvested inside {snapshot?.settings.facilityName ?? 'our studio'} is metered on the building microgrid and verified against regional carbon intensity.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleDownloadMonthlyPng}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Download Monthly Infographic (PNG)</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPressKit}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg whitespace-nowrap shrink-0"
            >
              <FileText className="w-4 h-4" aria-hidden="true" />
              <span>Download Press Factsheet</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="h-full min-h-[220px] rounded-xl overflow-hidden border border-slate-200">
            <ResilientImage
              src="/src/assets/images/facility_cardio_bay_1796057518370.jpg"
              alt="Athletes generating electricity on KineticFit bikes"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>

      {/* Large Impact Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900 text-white rounded-xl p-6">
          <div className="text-xs text-slate-400">30-Day Clean Generation</div>
          <div className="mt-2 text-3xl font-bold font-mono tabular-nums text-emerald-400">
            {monthlyKwh.toFixed(1)} kWh
          </div>
          <div className="mt-2 text-xs text-slate-400">
            +{snapshot?.todayKwh.toFixed(2) ?? '40.80'} kWh harvested today
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6">
          <div className="text-xs text-slate-500">Carbon Emissions Offset</div>
          <div className="mt-2 text-3xl font-bold font-mono tabular-nums text-slate-900">
            {co2Kg.toFixed(1)} kg
          </div>
          <div className="mt-2 text-xs text-slate-500">
            CO₂ prevented from grid draw
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6">
          <div className="text-xs text-slate-500">Mature Trees Equivalent</div>
          <div className="mt-2 text-3xl font-bold font-mono tabular-nums text-slate-900">
            {trees.toFixed(1)}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Annual carbon sequestration rate
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6">
          <div className="text-xs text-slate-500">Homes Powered (1 Hour)</div>
          <div className="mt-2 text-3xl font-bold font-mono tabular-nums text-slate-900">
            {homesHr.toFixed(0)}
          </div>
          <div className="mt-2 text-xs text-emerald-700 font-semibold">
            {formatCurrencyValue(costSaved, currency)} utility offset
          </div>
        </div>
      </div>

      {/* Embed Widget Code */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Code2 className="w-5 h-5 text-emerald-700" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">Website Embed Widget</h2>
              <p className="text-xs text-slate-500">
                Paste this snippet into your studio&apos;s main website to display live sustainability metrics.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyEmbed}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
          >
            {copiedEmbed ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span>Snippet Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copy Embed Code</span>
              </>
            )}
          </button>
        </div>

        <pre className="p-4 rounded-lg bg-slate-900 text-emerald-300 text-xs font-mono overflow-x-auto">
          {embedSnippet}
        </pre>
      </div>
    </div>
  );
}
