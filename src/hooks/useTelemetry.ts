import { useCallback, useEffect, useRef, useState } from 'react';
import {
  calculatePerHourYield,
  type EnergyFlowSummary,
  type EquipmentType,
  type FacilitySettings,
  type GymMachine,
  type LeaderboardMember,
  type MachineIssue,
  type MachineStatus,
  type MonthlyKwhSummary,
  type WorkoutSessionLog,
} from '../shared/energy';

export interface MonthlyYieldBundle {
  monthlySeries: MonthlyKwhSummary[];
  currentMonthKwh: number;
  currentMonthLabel: string;
  projectedMonthKwh: number;
  monthlyByWorkoutType: Array<{ type: EquipmentType; monthlyKwh: number; sharePct: number }>;
}

export interface TelemetrySnapshot {
  settings: FacilitySettings;
  machines: GymMachine[];
  leaderboard: LeaderboardMember[];
  issues: MachineIssue[];
  workoutLogs: WorkoutSessionLog[];
  monthlyYield: MonthlyYieldBundle;
  todayKwh: number;
  todayPeakKw: number;
  todayPeakTime: string;
  totalCurrentKw: number;
  activeMachinesCount: number;
  totalMachinesCount: number;
  energyFlow: EnergyFlowSummary;
  todaySparklineKw: number[];
  monthlyTotalKwh: number;
}

interface TelemetryTickPayload {
  timestamp: string;
  todayKwh: number;
  todayPeakKw: number;
  todayPeakTime: string;
  totalCurrentKw: number;
  activeMachinesCount: number;
  totalMachinesCount: number;
  batterySocPct: number;
  energyFlow: EnergyFlowSummary;
  todaySparklineKw: number[];
  machines: Array<{
    id: string;
    watts: number;
    voltage: number;
    current: number;
    frequency: number;
    powerFactor: number;
    efficiencyPct: number;
    sessionDurationSec: number;
    sessionWh: number;
    status: MachineStatus;
    isActive: boolean;
    currentUser: string | null;
    history10s: number[];
  }>;
}

export function useTelemetry() {
  const [snapshot, setSnapshot] = useState<TelemetrySnapshot | null>(null);
  const [connectionState, setConnectionState] = useState<'connecting' | 'live' | 'reconnecting'>('connecting');
  const [error, setError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);

  const fetchSnapshot = useCallback(async () => {
    try {
      const res = await fetch('/api/snapshot');
      if (!res.ok) throw new Error('Unable to load facility telemetry');
      const data = (await res.json()) as TelemetrySnapshot;
      setSnapshot(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Telemetry unavailable');
    }
  }, []);

  useEffect(() => {
    let unmounted = false;
    void fetchSnapshot();

    const connect = () => {
      if (unmounted) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!unmounted) {
          setConnectionState('live');
          setError(null);
        }
      };

      ws.onmessage = (event) => {
        if (unmounted) return;
        try {
          const msg = JSON.parse(event.data as string) as
            | { type: 'telemetry:init'; payload: TelemetrySnapshot }
            | { type: 'telemetry:tick'; payload: TelemetryTickPayload };

          if (msg.type === 'telemetry:init') {
            setSnapshot(msg.payload);
          } else if (msg.type === 'telemetry:tick') {
            const tick = msg.payload;
            setSnapshot((prev) => {
              if (!prev) return prev;
              const tickMap = new Map(tick.machines.map((m) => [m.id, m]));
              const updatedMachines = prev.machines.map((m) => {
                const update = tickMap.get(m.id);
                if (!update) return m;
                return {
                  ...m,
                  watts: update.watts,
                  voltage: update.voltage,
                  current: update.current,
                  frequency: update.frequency,
                  powerFactor: update.powerFactor,
                  efficiencyPct: update.efficiencyPct,
                  sessionDurationSec: update.sessionDurationSec,
                  sessionWh: update.sessionWh,
                  status: update.status,
                  isActive: update.isActive,
                  currentUser: update.currentUser,
                  history10s: update.history10s,
                };
              });

              const updatedLogs = prev.workoutLogs.map((log) => {
                if (!log.isLive) return log;
                const liveMachine = tickMap.get(log.machineId);
                if (!liveMachine) return log;
                const energyWh = Number(liveMachine.sessionWh.toFixed(1));
                const { whPerHour, kwhPerHour } = calculatePerHourYield(
                  energyWh,
                  liveMachine.sessionDurationSec,
                );
                return {
                  ...log,
                  durationSec: liveMachine.sessionDurationSec,
                  energyWh,
                  energyKwh: Number((energyWh / 1000).toFixed(3)),
                  avgWatts: Math.round(whPerHour),
                  whPerHour,
                  kwhPerHour,
                };
              });

              return {
                ...prev,
                todayKwh: tick.todayKwh,
                todayPeakKw: tick.todayPeakKw,
                todayPeakTime: tick.todayPeakTime,
                totalCurrentKw: tick.totalCurrentKw,
                activeMachinesCount: tick.activeMachinesCount,
                totalMachinesCount: tick.totalMachinesCount,
                energyFlow: tick.energyFlow,
                todaySparklineKw: tick.todaySparklineKw,
                settings: {
                  ...prev.settings,
                  batterySocPct: tick.batterySocPct,
                },
                machines: updatedMachines,
                workoutLogs: updatedLogs,
              };
            });
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setConnectionState('reconnecting');
        reconnectTimerRef.current = window.setTimeout(connect, 2500);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      wsRef.current?.close();
    };
  }, [fetchSnapshot]);

  return {
    snapshot,
    connectionState,
    error,
    refreshSnapshot: fetchSnapshot,
  };
}
