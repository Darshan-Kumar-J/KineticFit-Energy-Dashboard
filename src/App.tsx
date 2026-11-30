import { useCallback, useEffect, useState } from 'react';
import { TopNav } from './components/TopNav';
import { useTelemetry } from './hooks/useTelemetry';
import { AdminPage } from './pages/AdminPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { DashboardPage } from './pages/DashboardPage';
import { ImpactPage } from './pages/ImpactPage';
import { LandingPage } from './pages/LandingPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { MachineDetailPage } from './pages/MachineDetailPage';

function resolveInitialPath(): string {
  if (typeof window === 'undefined') return '/';
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1' && window.location.pathname === '/') {
    return '/dashboard';
  }
  return window.location.pathname || '/';
}

export default function App() {
  const [currentPath, setCurrentPath] = useState<string>(resolveInitialPath);
  const { snapshot, connectionState, error, refreshSnapshot } = useTelemetry();

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(window.location.pathname || '/');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((targetPath: string) => {
    if (targetPath === currentPath) return;
    window.history.pushState({}, '', targetPath);
    setCurrentPath(targetPath);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [currentPath]);

  const machineMatch = currentPath.match(/^\/machine\/([^/]+)$/);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopNav currentPath={currentPath} onNavigate={navigate} />

      <main className="flex-1">
        {currentPath === '/' && (
          <LandingPage snapshot={snapshot} onNavigate={navigate} />
        )}
        {currentPath === '/dashboard' && (
          <DashboardPage
            snapshot={snapshot}
            connectionState={connectionState}
            error={error}
            onNavigate={navigate}
          />
        )}
        {currentPath === '/analytics' && (
          <AnalyticsPage onNavigate={navigate} />
        )}
        {machineMatch && (
          <MachineDetailPage
            machineId={decodeURIComponent(machineMatch[1])}
            snapshot={snapshot}
            onNavigate={navigate}
            onRefreshSnapshot={refreshSnapshot}
          />
        )}
        {currentPath === '/leaderboard' && (
          <LeaderboardPage snapshot={snapshot} />
        )}
        {currentPath === '/impact' && (
          <ImpactPage snapshot={snapshot} />
        )}
        {currentPath === '/admin' && (
          <AdminPage onRefreshSnapshot={refreshSnapshot} />
        )}
        {currentPath !== '/' &&
          currentPath !== '/dashboard' &&
          currentPath !== '/analytics' &&
          !machineMatch &&
          currentPath !== '/leaderboard' &&
          currentPath !== '/impact' &&
          currentPath !== '/admin' && (
            <LandingPage snapshot={snapshot} onNavigate={navigate} />
          )}
      </main>
    </div>
  );
}
