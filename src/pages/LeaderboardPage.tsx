import { useMemo, useState } from 'react';
import { Check, Copy, Download, Share2 } from 'lucide-react';
import type { TelemetrySnapshot } from '../hooks/useTelemetry';
import { BADGE_DEFINITIONS, type BadgeCode, type LeaderboardMember } from '../shared/energy';
import { BadgeGlyph } from '../components/EquipmentIcon';
import { ResilientImage } from '../components/ResilientImage';

interface LeaderboardPageProps {
  snapshot: TelemetrySnapshot | null;
}

type Timeframe = 'daily' | 'weekly' | 'monthly' | 'all_time';
type SortMetric = 'kwh' | 'avgWatts' | 'sessions' | 'streak';

function getMemberKwh(member: LeaderboardMember, timeframe: Timeframe): number {
  switch (timeframe) {
    case 'daily':
      return member.dailyKwh;
    case 'weekly':
      return member.weeklyKwh;
    case 'monthly':
      return member.monthlyKwh;
    case 'all_time':
      return member.allTimeKwh;
  }
}

export function LeaderboardPage({ snapshot }: LeaderboardPageProps) {
  const [timeframe, setTimeframe] = useState<Timeframe>('weekly');
  const [sortBy, setSortBy] = useState<SortMetric>('kwh');
  const [sharingMember, setSharingMember] = useState<LeaderboardMember | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const rankedMembers = useMemo(() => {
    if (!snapshot) return [];
    const list = [...snapshot.leaderboard];
    list.sort((a, b) => {
      if (sortBy === 'avgWatts') return b.avgWatts - a.avgWatts;
      if (sortBy === 'sessions') return b.sessionsCompleted - a.sessionsCompleted;
      if (sortBy === 'streak') return b.streakDays - a.streakDays;
      return getMemberKwh(b, timeframe) - getMemberKwh(a, timeframe);
    });
    return list;
  }, [snapshot, timeframe, sortBy]);

  const topThree = rankedMembers.slice(0, 3);

  const handleCopyShare = async (member: LeaderboardMember) => {
    const kwh = getMemberKwh(member, timeframe).toFixed(2);
    const text = `${member.name} generated ${kwh} kWh of clean electricity (${timeframe.replace('_', ' ')}) at ${snapshot?.settings.facilityName ?? 'KineticFit'} — averaging ${member.avgWatts}W with a ${member.streakDays}-day streak.`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(member.id);
      window.setTimeout(() => setCopiedId(null), 2500);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleDownloadShareCard = (member: LeaderboardMember) => {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 500;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, 960, 500);

    ctx.fillStyle = '#10B981';
    ctx.fillRect(56, 56, 72, 6);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 18px sans-serif';
    ctx.fillText('KINETICFIT ENERGY ACHIEVEMENT', 56, 100);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 48px sans-serif';
    ctx.fillText(member.name, 56, 170);

    const kwh = getMemberKwh(member, timeframe).toFixed(2);
    ctx.fillStyle = '#34D399';
    ctx.font = '700 64px monospace';
    ctx.fillText(`${kwh} kWh`, 56, 270);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '500 22px sans-serif';
    ctx.fillText(
      `Avg Output: ${member.avgWatts} W  ·  Personal Best: ${member.personalBestWatts} W  ·  Streak: ${member.streakDays} days`,
      56,
      340,
    );

    ctx.fillStyle = '#64748B';
    ctx.font = '500 16px sans-serif';
    ctx.fillText(
      `Earned Badges: ${member.badges.map((b) => BADGE_DEFINITIONS[b].name).join(' · ') || 'Rising Contributor'}`,
      56,
      415,
    );

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `kineticfit-${member.name.toLowerCase().replace(/\s+/g, '-')}-card.png`;
    a.click();
  };

  if (!snapshot) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <div className="h-64 rounded-xl bg-slate-200 animate-pulse" aria-busy="true" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Power Leaderboard &amp; Badges
          </h1>
          <p className="text-sm text-slate-600">
            Member rankings across kinetic kWh output, sustained wattage, completed sessions, and active streaks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg" role="group" aria-label="Leaderboard timeframe">
            {(
              [
                ['daily', 'Daily'],
                ['weekly', 'Weekly'],
                ['monthly', 'Monthly'],
                ['all_time', 'All-Time'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTimeframe(key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  timeframe === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <label htmlFor="leaderboard-sort" className="sr-only">Sort leaderboard by</label>
          <select
            id="leaderboard-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortMetric)}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700"
          >
            <option value="kwh">Sort: Total kWh</option>
            <option value="avgWatts">Sort: Avg Watts</option>
            <option value="sessions">Sort: Sessions</option>
            <option value="streak">Sort: Day Streak</option>
          </select>
        </div>
      </div>

      {/* Top 3 Podium */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {topThree.map((member, idx) => (
          <div
            key={member.id}
            className={`rounded-xl border p-5 ${
              idx === 0
                ? 'bg-slate-900 text-white border-slate-800'
                : 'bg-white text-slate-900 border-slate-200'
            }`}
          >
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-full overflow-hidden border border-slate-300 shrink-0 bg-slate-200">
                {member.avatarUrl ? (
                  <ResilientImage
                    src={member.avatarUrl}
                    alt={`${member.name} portrait`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center font-bold text-slate-700">
                    {member.name.split(' ').map((n) => n[0]).join('')}
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className={`text-xs font-mono ${idx === 0 ? 'text-emerald-400' : 'text-emerald-700'}`}>
                  Rank #{idx + 1} · {member.role}
                </div>
                <div className="text-lg font-bold truncate">{member.name}</div>
                <div className={`text-xs font-mono tabular-nums ${idx === 0 ? 'text-slate-300' : 'text-slate-500'}`}>
                  Peak {member.personalBestWatts} W · {member.streakDays}d streak
                </div>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-slate-200/20 flex items-baseline justify-between">
              <div>
                <div className={`text-xs ${idx === 0 ? 'text-slate-400' : 'text-slate-500'}`}>
                  {timeframe.replace('_', ' ')} yield
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums">
                  {getMemberKwh(member, timeframe).toFixed(2)}{' '}
                  <span className="text-xs font-normal opacity-75">kWh</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSharingMember(member)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg ${
                  idx === 0
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                }`}
              >
                <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Share</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Achievement Badge Guide */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Facility Achievement Badges</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {(Object.keys(BADGE_DEFINITIONS) as BadgeCode[]).map((code) => {
            const def = BADGE_DEFINITIONS[code];
            return (
              <div key={code} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="flex items-center gap-2 text-slate-900 font-semibold text-xs">
                  <BadgeGlyph code={code} className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>{def.name}</span>
                </div>
                <div className="mt-1 text-[11px] font-mono text-emerald-700">{def.criterion}</div>
                <p className="mt-1 text-[11px] text-slate-600">{def.description}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Full Rankings Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <th className="px-4 py-3 text-left font-medium">Rank</th>
                <th className="px-4 py-3 text-left font-medium">Member</th>
                <th className="px-4 py-3 text-right font-medium">Contribution</th>
                <th className="px-4 py-3 text-right font-medium">Avg Watts</th>
                <th className="px-4 py-3 text-right font-medium">Sessions</th>
                <th className="px-4 py-3 text-right font-medium">Streak</th>
                <th className="px-4 py-3 text-left font-medium">Earned Badges</th>
                <th className="px-4 py-3 text-right font-medium">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rankedMembers.map((member, idx) => (
                <tr key={member.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono tabular-nums text-slate-500">#{idx + 1}</td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{member.name}</div>
                    <div className="text-xs text-slate-500">Best: {member.personalBestWatts} W</div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-emerald-700">
                    {getMemberKwh(member, timeframe).toFixed(2)} kWh
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                    {member.avgWatts} W
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                    {member.sessionsCompleted}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                    {member.streakDays}d
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      {member.badges.length === 0 ? (
                        <span className="text-xs text-slate-400">In progress</span>
                      ) : (
                        member.badges.map((code) => (
                          <span
                            key={code}
                            title={`${BADGE_DEFINITIONS[code].name}: ${BADGE_DEFINITIONS[code].criterion}`}
                            className="inline-flex items-center justify-center w-6 h-6 rounded bg-slate-100 text-emerald-700"
                          >
                            <BadgeGlyph code={code} className="w-3.5 h-3.5" />
                          </span>
                        ))
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleCopyShare(member)}
                      aria-label={`Copy share summary for ${member.name}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded border border-slate-200"
                    >
                      {copiedId === member.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Share Modal */}
      {sharingMember && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share achievement card"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSharingMember(null);
          }}
        >
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Share {sharingMember.name}&apos;s Impact</h3>
            <div className="p-4 rounded-xl bg-slate-900 text-white space-y-2">
              <div className="text-xs font-mono text-emerald-400">KINETICFIT LEADERBOARD</div>
              <div className="text-xl font-bold">{sharingMember.name}</div>
              <div className="text-3xl font-bold font-mono tabular-nums text-emerald-400">
                {getMemberKwh(sharingMember, timeframe).toFixed(2)} kWh
              </div>
              <div className="text-xs text-slate-300">
                {sharingMember.avgWatts} W avg · {sharingMember.streakDays}-day streak · {sharingMember.badges.length} badges
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSharingMember(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => handleCopyShare(sharingMember)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copy Post Text</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadShareCard(sharingMember)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download PNG Card</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
