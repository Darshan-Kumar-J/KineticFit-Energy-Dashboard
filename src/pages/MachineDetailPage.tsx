import { useCallback, useEffect, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, ArrowLeft, CheckCircle2, Wrench } from 'lucide-react';
import type { TelemetrySnapshot } from '../hooks/useTelemetry';
import {
  EQUIPMENT_LABELS,
  FLOOR_ZONE_LABELS,
  formatDurationMMSS,
  type GymMachine,
  type MachineIssue,
} from '../shared/energy';
import { EquipmentIcon } from '../components/EquipmentIcon';

interface MachineDetailPageProps {
  machineId: string;
  snapshot: TelemetrySnapshot | null;
  onNavigate: (path: string) => void;
  onRefreshSnapshot: () => Promise<void>;
}

export function MachineDetailPage({
  machineId,
  snapshot,
  onNavigate,
  onRefreshSnapshot,
}: MachineDetailPageProps) {
  const [detailMachine, setDetailMachine] = useState<GymMachine | null>(null);
  const [issues, setIssues] = useState<MachineIssue[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Tip form
  const [tipAuthor, setTipAuthor] = useState('');
  const [tipText, setTipText] = useState('');
  const [tipNotice, setTipNotice] = useState<string | null>(null);

  // Issue form
  const [showIssueForm, setShowIssueForm] = useState(false);
  const [issueReporter, setIssueReporter] = useState('');
  const [issueSeverity, setIssueSeverity] = useState<'low' | 'medium' | 'critical'>('medium');
  const [issueDesc, setIssueDesc] = useState('');
  const [issueNotice, setIssueNotice] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/machines/${encodeURIComponent(machineId)}`);
      if (!res.ok) throw new Error('Machine diagnostics record not found');
      const json = (await res.json()) as { machine: GymMachine; issues: MachineIssue[] };
      setDetailMachine(json.machine);
      setIssues(json.issues);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load machine details');
    } finally {
      setLoading(false);
    }
  }, [machineId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  // Merge live WebSocket watts into machine detail when available
  const liveMatch = snapshot?.machines.find((m) => m.id === machineId);
  const machine = liveMatch ?? detailMachine;

  const handleTipSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTipNotice(null);
    if (!tipAuthor.trim() || !tipText.trim()) {
      setTipNotice('Please enter your name and training tip.');
      return;
    }
    const res = await fetch(`/api/machines/${encodeURIComponent(machineId)}/tips`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ author: tipAuthor, text: tipText }),
    });
    if (!res.ok) {
      const errData = (await res.json()) as { error?: string };
      setTipNotice(errData.error || 'Could not save tip.');
      return;
    }
    setTipAuthor('');
    setTipText('');
    setTipNotice('Training tip added.');
    await loadDetail();
    await onRefreshSnapshot();
  };

  const handleIssueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIssueNotice(null);
    if (!issueReporter.trim() || !issueDesc.trim()) {
      setIssueNotice('Please enter your name and describe the issue.');
      return;
    }
    const res = await fetch(`/api/machines/${encodeURIComponent(machineId)}/issues`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        severity: issueSeverity,
        description: issueDesc,
        reportedBy: issueReporter,
      }),
    });
    if (!res.ok) {
      const errData = (await res.json()) as { error?: string };
      setIssueNotice(errData.error || 'Could not submit issue report.');
      return;
    }
    setIssueReporter('');
    setIssueDesc('');
    setShowIssueForm(false);
    setIssueNotice('Issue reported to facility maintenance queue.');
    await loadDetail();
    await onRefreshSnapshot();
  };

  if (loading && !machine) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <div className="h-64 rounded-xl bg-slate-200 animate-pulse" aria-busy="true" />
      </div>
    );
  }

  if (error || !machine) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-4">
        <button
          type="button"
          onClick={() => onNavigate('/dashboard')}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Dashboard</span>
        </button>
        <div className="p-6 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm">
          {error || 'Machine not found.'}
        </div>
      </div>
    );
  }

  const sessionChartData = machine.historicalSessions.map((s, idx) => ({
    session: `S-${idx + 1}`,
    avgWatts: s.avgWatts,
    peakWatts: s.peakWatts,
    efficiencyPct: s.efficiencyPct,
  }));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/dashboard')}
            aria-label="Back to Live Dashboard"
            className="w-9 h-9 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <div className="w-10 h-10 rounded-lg bg-slate-900 text-white flex items-center justify-center">
            <EquipmentIcon type={machine.type} className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{machine.name}</h1>
            <p className="text-xs text-slate-500">
              {EQUIPMENT_LABELS[machine.type]} · {FLOOR_ZONE_LABELS[machine.floorZone]} · {machine.mqttTopic}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowIssueForm((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg whitespace-nowrap shrink-0"
        >
          <AlertTriangle className="w-4 h-4" aria-hidden="true" />
          <span>Report Issue</span>
        </button>
      </div>

      {issueNotice && (
        <div role="status" className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{issueNotice}</span>
        </div>
      )}

      {showIssueForm && (
        <form onSubmit={handleIssueSubmit} className="bg-white rounded-xl border border-amber-300 p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Report Hardware or Sensor Issue</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="issue-reporter" className="block text-xs font-medium text-slate-700 mb-1">
                Your Name
              </label>
              <input
                id="issue-reporter"
                type="text"
                value={issueReporter}
                onChange={(e) => setIssueReporter(e.target.value)}
                placeholder="e.g., Jordan Lee"
                required
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label htmlFor="issue-severity" className="block text-xs font-medium text-slate-700 mb-1">
                Severity
              </label>
              <select
                id="issue-severity"
                value={issueSeverity}
                onChange={(e) => setIssueSeverity(e.target.value as 'low' | 'medium' | 'critical')}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              >
                <option value="low">Low — Minor noise or cosmetic</option>
                <option value="medium">Medium — Wattage drift or belt slip</option>
                <option value="critical">Critical — Take machine offline for safety</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="issue-desc" className="block text-xs font-medium text-slate-700 mb-1">
              Description
            </label>
            <textarea
              id="issue-desc"
              rows={3}
              value={issueDesc}
              onChange={(e) => setIssueDesc(e.target.value)}
              placeholder="Describe the mechanical or sensor behavior observed..."
              required
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowIssueForm(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
            >
              Submit Report
            </button>
          </div>
        </form>
      )}

      {/* Live Electrical Telemetry Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-slate-900 text-white rounded-xl p-4">
          <div className="text-xs text-slate-400">Live Output</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-400">
            {Math.round(machine.watts)} W
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Voltage</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {machine.voltage.toFixed(1)} V
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Current</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {machine.current.toFixed(2)} A
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Efficiency</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {machine.efficiencyPct.toFixed(1)}%
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Session Energy</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {machine.sessionWh.toFixed(1)} Wh
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Session Time</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {formatDurationMMSS(machine.sessionDurationSec)}
          </div>
        </div>
      </div>

      {/* Historical Performance & Efficiency Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 p-5">
          <h2 className="text-base font-semibold text-slate-900">
            Session Performance &amp; Efficiency Trend
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Session-by-session average/peak wattage alongside generator efficiency (%)
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={sessionChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="session" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis yAxisId="watts" tick={{ fontSize: 11, fill: '#64748B' }} unit="W" />
                <YAxis yAxisId="eff" orientation="right" domain={[80, 100]} tick={{ fontSize: 11, fill: '#64748B' }} unit="%" />
                <Tooltip />
                <Line yAxisId="watts" type="monotone" dataKey="avgWatts" name="Avg Watts" stroke="#059669" strokeWidth={2} />
                <Line yAxisId="watts" type="monotone" dataKey="peakWatts" name="Peak Watts" stroke="#0284C7" strokeWidth={2} />
                <Line yAxisId="eff" type="monotone" dataKey="efficiencyPct" name="Efficiency %" stroke="#D97706" strokeWidth={2} strokeDasharray="4 4" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Maintenance Log */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-slate-600" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">Maintenance &amp; Calibration</h2>
          </div>
          <dl className="space-y-2.5 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">Operational Status</dt>
              <dd className="font-semibold capitalize text-slate-900">{machine.status}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Installed</dt>
              <dd className="font-mono text-slate-800">{machine.installationDate}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Last Service</dt>
              <dd className="font-mono text-slate-800">{machine.lastMaintenance}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Next Scheduled Due</dt>
              <dd className="font-mono text-emerald-700 font-semibold">{machine.nextMaintenance}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Sensor Calibration</dt>
              <dd className="font-mono text-slate-800">{machine.calibrationFactor.toFixed(2)}x</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Rated Peak Cap</dt>
              <dd className="font-mono text-slate-800">{machine.ratedMaxWatts} W</dd>
            </div>
          </dl>

          {issues.length > 0 && (
            <div className="pt-3 border-t border-slate-200 space-y-2">
              <div className="text-xs font-semibold text-slate-700">Issue History ({issues.length})</div>
              {issues.map((iss) => (
                <div key={iss.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                  <div className="flex justify-between font-semibold text-slate-800">
                    <span className="capitalize">{iss.severity}</span>
                    <span className={iss.status === 'open' ? 'text-amber-700' : 'text-emerald-700'}>
                      {iss.status}
                    </span>
                  </div>
                  <p className="text-slate-600 mt-1">{iss.description}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Community Member Tips */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Member Pacing Tips</h2>
          <p className="text-xs text-slate-500">
            Cadence and resistance settings shared by members for optimal energy yield on this unit
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {detailMachine?.tips.length ? (
            detailMachine.tips.map((tip) => (
              <div key={tip.id} className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-sm text-slate-800">{tip.text}</p>
                <div className="mt-2 text-xs text-slate-500">
                  {tip.author} · {tip.createdAt.slice(0, 10)}
                </div>
              </div>
            ))
          ) : (
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-500">
              No community tips logged yet. Share the first pacing tip on the right.
            </div>
          )}
        </div>

        <form onSubmit={handleTipSubmit} className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row gap-3">
          <label htmlFor="tip-author" className="sr-only">Your name</label>
          <input
            id="tip-author"
            type="text"
            value={tipAuthor}
            onChange={(e) => setTipAuthor(e.target.value)}
            placeholder="Your name"
            className="sm:w-48 px-3 py-2 text-sm rounded-lg border border-slate-300"
          />
          <label htmlFor="tip-text" className="sr-only">Training tip</label>
          <input
            id="tip-text"
            type="text"
            value={tipText}
            onChange={(e) => setTipText(e.target.value)}
            placeholder="Share a pacing or resistance tip for this machine..."
            className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300"
          />
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0"
          >
            Add Tip
          </button>
        </form>
        {tipNotice && <p className="text-xs text-emerald-700 font-medium">{tipNotice}</p>}
      </div>
    </div>
  );
}
