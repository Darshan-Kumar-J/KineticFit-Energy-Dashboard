import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Download,
  Lock,
  LogOut,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  buildAnalyticsCsv,
  EQUIPMENT_LABELS,
  FLOOR_ZONE_LABELS,
  type CurrencyCode,
  type EquipmentType,
  type FacilitySettings,
  type FloorZone,
  type GridMode,
  type GymMachine,
  type MachineIssue,
} from '../shared/energy';

interface FacilityUser {
  id: string;
  name: string;
  email: string;
  role: 'member' | 'trainer' | 'staff';
  status: 'active' | 'suspended';
  joinedDate: string;
  totalKwh: number;
}

interface AdminOverview {
  machines: GymMachine[];
  settings: FacilitySettings;
  issues: MachineIssue[];
  users: FacilityUser[];
  health: {
    uptimeSec: number;
    wsClients: number;
    storeBytes: number;
  };
}

interface AdminPageProps {
  onRefreshSnapshot: () => Promise<void>;
}

export function AdminPage({ onRefreshSnapshot }: AdminPageProps) {
  // Token kept strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [hasCredential, setHasCredential] = useState<boolean>(true);
  const [usingEnvPasscode, setUsingEnvPasscode] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [confirmPasscodeInput, setConfirmPasscodeInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'machines' | 'settings' | 'health' | 'users'>('machines');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // New machine form
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<EquipmentType>('bike');
  const [newZone, setNewZone] = useState<FloorZone>('cardio');
  const [newWatts, setNewWatts] = useState('450');
  const [newTopic, setNewTopic] = useState('gym/floor1/bike/004');

  // Settings draft
  const [facilityName, setFacilityName] = useState('');
  const [tariffRate, setTariffRate] = useState('0.18');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [emissionFactor, setEmissionFactor] = useState('0.82');
  const [offlineHours, setOfflineHours] = useState('24');
  const [alertEmail, setAlertEmail] = useState('');
  const [gridMode, setGridMode] = useState<GridMode>('auto');

  // New user form
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userRole, setUserRole] = useState<'member' | 'trainer' | 'staff'>('member');

  const checkAuthStatus = useCallback(async () => {
    setAuthLoading(true);
    try {
      const res = await fetch('/api/auth/status');
      const data = (await res.json()) as {
        hasAdminCredential: boolean;
        usingEnvPasscode: boolean;
      };
      setHasCredential(data.hasAdminCredential);
      setUsingEnvPasscode(data.usingEnvPasscode);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkAuthStatus();
  }, [checkAuthStatus]);

  const loadOverview = useCallback(async (activeToken: string) => {
    const res = await fetch('/api/admin/overview', {
      headers: { Authorization: `Bearer ${activeToken}` },
    });
    if (res.status === 401) {
      setToken(null);
      return;
    }
    if (!res.ok) return;
    const data = (await res.json()) as AdminOverview;
    setOverview(data);
    setFacilityName(data.settings.facilityName);
    setTariffRate(String(data.settings.tariffRate));
    setCurrency(data.settings.currency);
    setEmissionFactor(String(data.settings.emissionFactorKgPerKwh));
    setOfflineHours(String(data.settings.offlineThresholdHours));
    setAlertEmail(data.settings.alertEmail);
    setGridMode(data.settings.gridMode);
  }, []);

  useEffect(() => {
    if (token) {
      void loadOverview(token);
    }
  }, [token, loadOverview]);

  const handleSetupAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (passcodeInput.trim().length < 6) {
      setAuthError('Choose a passcode of at least 6 characters.');
      return;
    }
    if (passcodeInput !== confirmPasscodeInput) {
      setAuthError('Passcodes do not match.');
      return;
    }
    const res = await fetch('/api/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: passcodeInput }),
    });
    const data = (await res.json()) as { token?: string; error?: string };
    if (!res.ok || !data.token) {
      setAuthError(data.error || 'Setup failed.');
      return;
    }
    setToken(data.token);
    setHasCredential(true);
    setPasscodeInput('');
    setConfirmPasscodeInput('');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: passcodeInput }),
    });
    const data = (await res.json()) as { token?: string; error?: string };
    if (!res.ok || !data.token) {
      setAuthError(data.error || 'Sign-in failed.');
      return;
    }
    setToken(data.token);
    setPasscodeInput('');
  };

  const handleAddMachine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setActionNotice(null);
    const res = await fetch('/api/admin/machines', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        name: newName,
        type: newType,
        floorZone: newZone,
        ratedMaxWatts: Number(newWatts),
        mqttTopic: newTopic,
      }),
    });
    const data = (await res.json()) as { error?: string; name?: string };
    if (!res.ok) {
      setActionNotice(data.error || 'Could not add machine.');
      return;
    }
    setNewName('');
    setNewTopic(`gym/floor1/${newType}/${Math.floor(100 + Math.random() * 899)}`);
    setActionNotice(`Added machine "${data.name}".`);
    await loadOverview(token);
    await onRefreshSnapshot();
  };

  const handleToggleMachine = async (m: GymMachine) => {
    if (!token) return;
    await fetch(`/api/admin/machines/${encodeURIComponent(m.id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ isActive: !m.isActive }),
    });
    await loadOverview(token);
    await onRefreshSnapshot();
  };

  const handleCalibrate = async (m: GymMachine, factor: number) => {
    if (!token) return;
    await fetch(`/api/admin/machines/${encodeURIComponent(m.id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ calibrationFactor: factor }),
    });
    setActionNotice(`Updated calibration factor for ${m.name} to ${factor.toFixed(2)}x.`);
    await loadOverview(token);
    await onRefreshSnapshot();
  };

  const handleDeleteMachine = async (m: GymMachine) => {
    if (!token) return;
    await fetch(`/api/admin/machines/${encodeURIComponent(m.id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    setActionNotice(`Removed ${m.name}.`);
    await loadOverview(token);
    await onRefreshSnapshot();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setActionNotice(null);
    const res = await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        facilityName,
        tariffRate: Number(tariffRate),
        currency,
        emissionFactorKgPerKwh: Number(emissionFactor),
        offlineThresholdHours: Number(offlineHours),
        alertEmail,
        gridMode,
      }),
    });
    if (res.ok) {
      setActionNotice('Tariff, alert thresholds, and grid settings saved.');
      await loadOverview(token);
      await onRefreshSnapshot();
    }
  };

  const handleResolveIssue = async (issueId: string) => {
    if (!token) return;
    await fetch(`/api/admin/issues/${encodeURIComponent(issueId)}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
    });
    setActionNotice('Marked maintenance issue resolved.');
    await loadOverview(token);
    await onRefreshSnapshot();
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ name: userName, email: userEmail, role: userRole }),
    });
    if (res.ok) {
      setUserName('');
      setUserEmail('');
      setActionNotice('Facility user account added.');
      await loadOverview(token);
    }
  };

  const handleToggleUserStatus = async (u: FacilityUser) => {
    if (!token) return;
    await fetch(`/api/admin/users/${encodeURIComponent(u.id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status: u.status === 'active' ? 'suspended' : 'active' }),
    });
    await loadOverview(token);
  };

  const handleDownloadMonthlyCert = async () => {
    const res = await fetch('/api/analytics?range=month');
    if (!res.ok) return;
    const analytics = await res.json();
    const csv = buildAnalyticsCsv(analytics.trends, analytics.settings.currency);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kineticfit-sustainability-certification-monthly.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (authLoading) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="h-64 rounded-xl bg-slate-200 animate-pulse" aria-busy="true" />
      </div>
    );
  }

  if (!token) {
    return (
      <div className="max-w-md mx-auto px-4 py-14">
        <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-xs">
          <div className="w-11 h-11 rounded-lg bg-slate-900 text-white flex items-center justify-center mb-4">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>

          {!hasCredential ? (
            <form onSubmit={handleSetupAdmin} className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-slate-900">Claim Facility Admin Access</h1>
                <p className="mt-1 text-sm text-slate-600">
                  Set an administrator passcode to unlock machine calibration, tariff settings, and sustainability reports.
                </p>
              </div>

              <div>
                <label htmlFor="admin-setup-pass" className="block text-xs font-medium text-slate-700 mb-1">
                  New Admin Passcode (min 6 characters)
                </label>
                <input
                  id="admin-setup-pass"
                  type="password"
                  required
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label htmlFor="admin-setup-confirm" className="block text-xs font-medium text-slate-700 mb-1">
                  Confirm Passcode
                </label>
                <input
                  id="admin-setup-confirm"
                  type="password"
                  required
                  value={confirmPasscodeInput}
                  onChange={(e) => setConfirmPasscodeInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>

              {authError && (
                <p role="alert" className="text-xs font-medium text-rose-700">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg"
              >
                Set Passcode &amp; Enter Console
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-slate-900">Facility Admin Sign In</h1>
                <p className="mt-1 text-sm text-slate-600">
                  Enter your facility administrator passcode{usingEnvPasscode ? ' configured in environment secrets' : ''}.
                </p>
              </div>

              <div>
                <label htmlFor="admin-login-pass" className="block text-xs font-medium text-slate-700 mb-1">
                  Admin Passcode
                </label>
                <input
                  id="admin-login-pass"
                  type="password"
                  required
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>

              {authError && (
                <p role="alert" className="text-xs font-medium text-rose-700">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
              >
                Sign In to Admin Panel
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Facility Operations &amp; Admin
          </h1>
          <p className="text-sm text-slate-600">
            Equipment provisioning, sensor calibration, utility tariffs, alert rules, and certification exports.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setToken(null)}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>

      {actionNotice && (
        <div role="status" className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{actionNotice}</span>
        </div>
      )}

      {/* Admin Tabs */}
      <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-lg w-fit" role="tablist">
        {(
          [
            ['machines', 'Machines'],
            ['settings', 'Tariffs & Alerts'],
            ['health', 'Issues & Health'],
            ['users', 'Users & Reports'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={activeTab === key}
            onClick={() => setActiveTab(key)}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === key
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {!overview ? (
        <div className="h-64 rounded-xl bg-slate-200 animate-pulse" aria-busy="true" />
      ) : (
        <>
          {activeTab === 'machines' && (
            <div className="space-y-6">
              {/* Add Machine Form */}
              <form onSubmit={handleAddMachine} className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                <h2 className="text-base font-semibold text-slate-900">Provision New Machine</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <div>
                    <label htmlFor="new-m-name" className="block text-xs font-medium text-slate-600 mb-1">Machine Name</label>
                    <input
                      id="new-m-name"
                      type="text"
                      required
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="e.g., VoltCycle Spin BK-04"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label htmlFor="new-m-type" className="block text-xs font-medium text-slate-600 mb-1">Type</label>
                    <select
                      id="new-m-type"
                      value={newType}
                      onChange={(e) => setNewType(e.target.value as EquipmentType)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                    >
                      {(Object.keys(EQUIPMENT_LABELS) as EquipmentType[]).map((t) => (
                        <option key={t} value={t}>{EQUIPMENT_LABELS[t]}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="new-m-zone" className="block text-xs font-medium text-slate-600 mb-1">Floor Zone</label>
                    <select
                      id="new-m-zone"
                      value={newZone}
                      onChange={(e) => setNewZone(e.target.value as FloorZone)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                    >
                      {(Object.keys(FLOOR_ZONE_LABELS) as FloorZone[]).map((z) => (
                        <option key={z} value={z}>{FLOOR_ZONE_LABELS[z]}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="new-m-watts" className="block text-xs font-medium text-slate-600 mb-1">Rated Max W</label>
                    <input
                      id="new-m-watts"
                      type="number"
                      min={50}
                      max={2000}
                      required
                      value={newWatts}
                      onChange={(e) => setNewWatts(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="new-m-topic" className="block text-xs font-medium text-slate-600 mb-1">MQTT Topic</label>
                    <input
                      id="new-m-topic"
                      type="text"
                      required
                      value={newTopic}
                      onChange={(e) => setNewTopic(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Add Machine</span>
                </button>
              </form>

              {/* Machines Table */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                        <th className="px-4 py-3 text-left font-medium">Machine</th>
                        <th className="px-4 py-3 text-left font-medium">Zone</th>
                        <th className="px-4 py-3 text-left font-medium">MQTT Topic</th>
                        <th className="px-4 py-3 text-right font-medium">Calibration</th>
                        <th className="px-4 py-3 text-center font-medium">State</th>
                        <th className="px-4 py-3 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {overview.machines.map((m) => (
                        <tr key={m.id}>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">{m.name}</div>
                            <div className="text-xs text-slate-500">{EQUIPMENT_LABELS[m.type]}</div>
                          </td>
                          <td className="px-4 py-3 text-slate-700">{FLOOR_ZONE_LABELS[m.floorZone]}</td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-600">{m.mqttTopic}</td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <span className="font-mono text-xs text-slate-800">{m.calibrationFactor.toFixed(2)}x</span>
                              <button
                                type="button"
                                onClick={() => handleCalibrate(m, Number(Math.min(1.2, m.calibrationFactor + 0.02).toFixed(2)))}
                                aria-label={`Increase calibration for ${m.name}`}
                                className="px-1.5 py-0.5 text-xs border border-slate-200 rounded hover:bg-slate-50"
                              >
                                +
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCalibrate(m, Number(Math.max(0.8, m.calibrationFactor - 0.02).toFixed(2)))}
                                aria-label={`Decrease calibration for ${m.name}`}
                                className="px-1.5 py-0.5 text-xs border border-slate-200 rounded hover:bg-slate-50"
                              >
                                -
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleMachine(m)}
                              className={`px-2.5 py-1 text-xs font-semibold rounded border ${
                                m.isActive
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                  : 'bg-slate-100 border-slate-300 text-slate-700'
                              }`}
                            >
                              {m.isActive ? 'Online' : 'Maintenance'}
                            </button>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteMachine(m)}
                              aria-label={`Delete ${m.name}`}
                              className="p-1.5 text-slate-500 hover:text-rose-700 rounded"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'settings' && (
            <form onSubmit={handleSaveSettings} className="bg-white rounded-xl border border-slate-200 p-6 space-y-5 max-w-3xl">
              <h2 className="text-base font-semibold text-slate-900">Tariff, Grid Priority &amp; Alert Configuration</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="cfg-facility" className="block text-xs font-medium text-slate-700 mb-1">Facility Name</label>
                  <input
                    id="cfg-facility"
                    type="text"
                    required
                    value={facilityName}
                    onChange={(e) => setFacilityName(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label htmlFor="cfg-currency" className="block text-xs font-medium text-slate-700 mb-1">Billing Currency</label>
                  <select
                    id="cfg-currency"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  >
                    <option value="USD">USD ($)</option>
                    <option value="INR">INR (₹)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="cfg-tariff" className="block text-xs font-medium text-slate-700 mb-1">Electricity Tariff ({currency}/kWh)</label>
                  <input
                    id="cfg-tariff"
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={tariffRate}
                    onChange={(e) => setTariffRate(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="cfg-co2" className="block text-xs font-medium text-slate-700 mb-1">Grid Emission Factor (kg CO₂/kWh)</label>
                  <input
                    id="cfg-co2"
                    type="number"
                    step="0.01"
                    min="0.05"
                    max="2"
                    required
                    value={emissionFactor}
                    onChange={(e) => setEmissionFactor(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="cfg-offline" className="block text-xs font-medium text-slate-700 mb-1">Offline Alert Threshold (hours)</label>
                  <input
                    id="cfg-offline"
                    type="number"
                    min="1"
                    max="168"
                    required
                    value={offlineHours}
                    onChange={(e) => setOfflineHours(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="cfg-email" className="block text-xs font-medium text-slate-700 mb-1">Alert Dispatch Email</label>
                  <input
                    id="cfg-email"
                    type="email"
                    required
                    value={alertEmail}
                    onChange={(e) => setAlertEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="cfg-grid" className="block text-xs font-medium text-slate-700 mb-1">Inverter Dispatch Priority</label>
                  <select
                    id="cfg-grid"
                    value={gridMode}
                    onChange={(e) => setGridMode(e.target.value as GridMode)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  >
                    <option value="auto">Automatic (Balance Battery SoC &amp; Building Feed)</option>
                    <option value="building">Building Microgrid Priority (Direct Offset)</option>
                    <option value="battery">Battery Bank Priority (Store for Peak Tariff)</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                className="px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
              >
                Save Configuration
              </button>
            </form>
          )}

          {activeTab === 'health' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white rounded-xl border border-slate-200 p-5">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Activity className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                    <span>Server Uptime</span>
                  </div>
                  <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                    {overview.health.uptimeSec} s
                  </div>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-5">
                  <div className="text-xs text-slate-500">Active WebSocket Clients</div>
                  <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                    {overview.health.wsClients}
                  </div>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-5">
                  <div className="text-xs text-slate-500">Time-Series Store Footprint</div>
                  <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                    {(overview.health.storeBytes / 1024).toFixed(1)} KB
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
                <h2 className="text-base font-semibold text-slate-900">Reported Hardware Issues ({overview.issues.length})</h2>
                {overview.issues.length === 0 ? (
                  <p className="text-sm text-slate-500">No hardware issues reported.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {overview.issues.map((iss) => (
                      <div key={iss.id} className="py-3 flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <div className="text-sm font-semibold text-slate-900">
                            {iss.machineName} · <span className="capitalize">{iss.severity}</span>
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5">{iss.description}</p>
                          <div className="text-[11px] text-slate-500 mt-1">
                            Reported by {iss.reportedBy} · {iss.createdAt.slice(0, 10)}
                          </div>
                        </div>
                        {iss.status === 'open' ? (
                          <button
                            type="button"
                            onClick={() => handleResolveIssue(iss.id)}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg"
                          >
                            Mark Resolved
                          </button>
                        ) : (
                          <span className="text-xs font-semibold text-emerald-700">Resolved</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'users' && (
            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Monthly Sustainability Certification Export</h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Download verified 30-day kWh generation, CO₂ offset, and peak demand logs.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadMonthlyCert}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Export Monthly Report (CSV)</span>
                </button>
              </div>

              <form onSubmit={handleAddUser} className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                <h2 className="text-base font-semibold text-slate-900">Add Member or Staff Account</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={userName}
                    onChange={(e) => setUserName(e.target.value)}
                    placeholder="Full Name"
                    aria-label="New user full name"
                    className="px-3 py-2 text-sm rounded-lg border border-slate-300"
                  />
                  <input
                    type="email"
                    required
                    value={userEmail}
                    onChange={(e) => setUserEmail(e.target.value)}
                    placeholder="Email Address"
                    aria-label="New user email"
                    className="px-3 py-2 text-sm rounded-lg border border-slate-300"
                  />
                  <select
                    value={userRole}
                    onChange={(e) => setUserRole(e.target.value as 'member' | 'trainer' | 'staff')}
                    aria-label="New user role"
                    className="px-3 py-2 text-sm rounded-lg border border-slate-300"
                  >
                    <option value="member">Member</option>
                    <option value="trainer">Trainer</option>
                    <option value="staff">Staff</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg"
                >
                  Add User
                </button>
              </form>

              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                        <th className="px-4 py-3 text-left font-medium">Name</th>
                        <th className="px-4 py-3 text-left font-medium">Email</th>
                        <th className="px-4 py-3 text-left font-medium">Role</th>
                        <th className="px-4 py-3 text-right font-medium">Lifetime kWh</th>
                        <th className="px-4 py-3 text-right font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {overview.users.map((u) => (
                        <tr key={u.id}>
                          <td className="px-4 py-3 font-medium text-slate-900">{u.name}</td>
                          <td className="px-4 py-3 text-slate-600">{u.email}</td>
                          <td className="px-4 py-3 capitalize text-slate-700">{u.role}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                            {u.totalKwh.toFixed(1)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleToggleUserStatus(u)}
                              className={`px-2.5 py-1 text-xs font-semibold rounded border ${
                                u.status === 'active'
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                  : 'bg-slate-100 border-slate-300 text-slate-600'
                              }`}
                            >
                              {u.status}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
