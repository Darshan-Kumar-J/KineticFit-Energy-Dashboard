import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  buildAnalyticsCsv,
  type CurrencyCode,
  type EquipmentType,
  type FloorZone,
  type GridMode,
  type MachineStatus,
} from './src/shared/energy.ts';
import {
  hashPasscode,
  requireAdmin,
  signAdminToken,
  verifyAdminPasscode,
  verifyAdminToken,
} from './server/auth.ts';
import { kineticStore } from './server/store.ts';

const PORT = 3000;
const startedAtMs = Date.now();

async function bootstrap() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (reqUrl.pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'telemetry:init',
          payload: kineticStore.getPublicSnapshot(),
        }),
      );
    }
  });

  setInterval(() => {
    const tick = kineticStore.tickTelemetry();
    const message = JSON.stringify({ type: 'telemetry:tick', payload: tick });
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    }
  }, 1000);

  // Health & public API endpoints
  app.get('/api/health', (_req, res) => {
    const state = kineticStore.getState();
    res.json({
      status: 'ok',
      uptimeSec: Math.floor((Date.now() - startedAtMs) / 1000),
      wsClients: wss.clients.size,
      totalMachines: state.machines.length,
      activeMachines: state.machines.filter((m) => m.isActive && m.status === 'active').length,
      openIssues: state.issues.filter((i) => i.status === 'open').length,
      ingestionProtocol: 'MQTT-over-WS Telemetry Bridge',
      storeMode: 'Persistent JSON Time-Series Store',
    });
  });

  app.get('/api/snapshot', (_req, res) => {
    res.json(kineticStore.getPublicSnapshot());
  });

  app.get('/api/workouts', (req, res) => {
    const typeFilter = typeof req.query.type === 'string' ? req.query.type : 'all';
    const memberFilter = typeof req.query.member === 'string' ? req.query.member.trim().toLowerCase() : '';
    const logs = kineticStore.getWorkoutLogs().filter((log) => {
      if (typeFilter !== 'all' && log.workoutType !== typeFilter) return false;
      if (memberFilter && !log.memberName.toLowerCase().includes(memberFilter)) return false;
      return true;
    });
    res.json({ workouts: logs });
  });

  app.get('/api/analytics', (req, res) => {
    const range = typeof req.query.range === 'string' ? req.query.range : 'week';
    const start = typeof req.query.start === 'string' ? req.query.start : undefined;
    const end = typeof req.query.end === 'string' ? req.query.end : undefined;
    const allowed = ['today', 'week', 'month', 'year', 'custom'];
    const safeRange = allowed.includes(range) ? range : 'week';
    res.json(kineticStore.getAnalytics(safeRange, start, end));
  });

  app.get('/api/analytics/export', (req, res) => {
    const range = typeof req.query.range === 'string' ? req.query.range : 'month';
    const analytics = kineticStore.getAnalytics(range);
    const csv = buildAnalyticsCsv(analytics.trends, analytics.settings.currency);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="kineticfit-${range}-report.csv"`);
    res.send(csv);
  });

  app.get('/api/machines/:id', (req, res) => {
    const detail = kineticStore.getMachineById(req.params.id);
    if (!detail) {
      res.status(404).json({ error: 'Machine not found' });
      return;
    }
    res.json(detail);
  });

  app.post('/api/machines/:id/tips', (req, res) => {
    const { author, text } = req.body ?? {};
    if (typeof author !== 'string' || !author.trim() || typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Author name and tip text are required.' });
      return;
    }
    if (author.trim().length > 60 || text.trim().length > 400) {
      res.status(400).json({ error: 'Tip exceeds maximum allowed length.' });
      return;
    }
    const created = kineticStore.addMachineTip(req.params.id, author, text);
    if (!created) {
      res.status(404).json({ error: 'Machine not found' });
      return;
    }
    res.status(201).json(created);
  });

  app.post('/api/machines/:id/issues', (req, res) => {
    const { severity, description, reportedBy } = req.body ?? {};
    const validSeverity = severity === 'low' || severity === 'medium' || severity === 'critical';
    if (!validSeverity || typeof description !== 'string' || !description.trim() || typeof reportedBy !== 'string' || !reportedBy.trim()) {
      res.status(400).json({ error: 'Severity, reporter name, and description are required.' });
      return;
    }
    const created = kineticStore.reportMachineIssue(req.params.id, severity, description, reportedBy);
    if (!created) {
      res.status(404).json({ error: 'Machine not found' });
      return;
    }
    res.status(201).json(created);
  });

  // Authentication endpoints for /admin
  app.get('/api/auth/status', (req, res) => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verified = token ? verifyAdminToken(token) : null;
    res.json({
      hasAdminCredential: kineticStore.hasAdminCredential(),
      usingEnvPasscode: Boolean(process.env.ADMIN_PASSCODE?.trim()),
      authenticated: Boolean(verified),
    });
  });

  app.post('/api/auth/setup', (req, res) => {
    if (kineticStore.hasAdminCredential()) {
      res.status(409).json({ error: 'Facility admin passcode is already configured.' });
      return;
    }
    const { passcode } = req.body ?? {};
    if (typeof passcode !== 'string' || passcode.trim().length < 6) {
      res.status(400).json({ error: 'Passcode must be at least 6 characters.' });
      return;
    }
    const hashed = hashPasscode(passcode.trim());
    kineticStore.setAdminCredentialHash(hashed);
    const token = signAdminToken('facility-admin');
    res.status(201).json({ token, authenticated: true });
  });

  app.post('/api/auth/login', (req, res) => {
    const { passcode } = req.body ?? {};
    if (typeof passcode !== 'string' || !passcode) {
      res.status(400).json({ error: 'Passcode is required.' });
      return;
    }
    if (!kineticStore.hasAdminCredential()) {
      res.status(400).json({ error: 'No admin passcode configured yet. Complete initial setup first.' });
      return;
    }
    const valid = verifyAdminPasscode(passcode, kineticStore.getAdminCredentialHash());
    if (!valid) {
      res.status(401).json({ error: 'Invalid facility passcode.' });
      return;
    }
    const token = signAdminToken('facility-admin');
    res.json({ token, authenticated: true });
  });

  // Protected Admin routes
  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const state = kineticStore.getState();
    res.json({
      machines: state.machines,
      settings: state.settings,
      issues: state.issues,
      users: state.facilityUsers,
      health: {
        uptimeSec: Math.floor((Date.now() - startedAtMs) / 1000),
        wsClients: wss.clients.size,
        storeBytes: Buffer.byteLength(JSON.stringify(state), 'utf8'),
      },
    });
  });

  app.post('/api/admin/machines', requireAdmin, (req, res) => {
    const { name, type, floorZone, ratedMaxWatts, mqttTopic } = req.body ?? {};
    const validTypes: EquipmentType[] = [
      'treadmill',
      'elliptical',
      'bike',
      'rower',
      'cable',
      'stair_climber',
      'arm_ergometer',
    ];
    const validZones: FloorZone[] = ['cardio', 'endurance', 'strength'];
    if (
      typeof name !== 'string' ||
      !name.trim() ||
      !validTypes.includes(type) ||
      !validZones.includes(floorZone) ||
      typeof ratedMaxWatts !== 'number' ||
      ratedMaxWatts < 50 ||
      ratedMaxWatts > 2000 ||
      typeof mqttTopic !== 'string' ||
      !mqttTopic.trim()
    ) {
      res.status(400).json({ error: 'Valid machine name, type, floor zone, rated watts (50-2000), and MQTT topic are required.' });
      return;
    }
    const created = kineticStore.addMachine({ name, type, floorZone, ratedMaxWatts, mqttTopic });
    res.status(201).json(created);
  });

  app.patch('/api/admin/machines/:id', requireAdmin, (req, res) => {
    const body = req.body ?? {};
    const patch: Record<string, unknown> = {};
    if (typeof body.name === 'string' && body.name.trim()) patch.name = body.name;
    if (body.floorZone === 'cardio' || body.floorZone === 'endurance' || body.floorZone === 'strength') {
      patch.floorZone = body.floorZone;
    }
    if (typeof body.ratedMaxWatts === 'number' && body.ratedMaxWatts >= 50 && body.ratedMaxWatts <= 2000) {
      patch.ratedMaxWatts = body.ratedMaxWatts;
    }
    if (typeof body.isActive === 'boolean') patch.isActive = body.isActive;
    if (body.status === 'active' || body.status === 'idle' || body.status === 'maintenance') {
      patch.status = body.status as MachineStatus;
    }
    if (typeof body.calibrationFactor === 'number' && body.calibrationFactor >= 0.7 && body.calibrationFactor <= 1.3) {
      patch.calibrationFactor = body.calibrationFactor;
    }
    if (typeof body.lastMaintenance === 'string') patch.lastMaintenance = body.lastMaintenance;
    if (typeof body.nextMaintenance === 'string') patch.nextMaintenance = body.nextMaintenance;

    const updated = kineticStore.updateMachine(req.params.id, patch);
    if (!updated) {
      res.status(404).json({ error: 'Machine not found' });
      return;
    }
    res.json(updated);
  });

  app.delete('/api/admin/machines/:id', requireAdmin, (req, res) => {
    const deleted = kineticStore.deleteMachine(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Machine not found' });
      return;
    }
    res.json({ deleted: true });
  });

  app.patch('/api/admin/settings', requireAdmin, (req, res) => {
    const body = req.body ?? {};
    const patch: Record<string, unknown> = {};
    if (typeof body.facilityName === 'string' && body.facilityName.trim()) {
      patch.facilityName = body.facilityName;
    }
    if (typeof body.tariffRate === 'number' && body.tariffRate > 0 && body.tariffRate <= 100) {
      patch.tariffRate = body.tariffRate;
    }
    if (body.currency === 'USD' || body.currency === 'INR') {
      patch.currency = body.currency as CurrencyCode;
    }
    if (typeof body.emissionFactorKgPerKwh === 'number' && body.emissionFactorKgPerKwh > 0 && body.emissionFactorKgPerKwh <= 2) {
      patch.emissionFactorKgPerKwh = body.emissionFactorKgPerKwh;
    }
    if (typeof body.offlineThresholdHours === 'number' && body.offlineThresholdHours >= 1 && body.offlineThresholdHours <= 168) {
      patch.offlineThresholdHours = body.offlineThresholdHours;
    }
    if (typeof body.alertEmail === 'string' && body.alertEmail.includes('@')) {
      patch.alertEmail = body.alertEmail;
    }
    if (body.gridMode === 'auto' || body.gridMode === 'building' || body.gridMode === 'battery') {
      patch.gridMode = body.gridMode as GridMode;
    }
    const updated = kineticStore.updateSettings(patch);
    res.json(updated);
  });

  app.post('/api/admin/users', requireAdmin, (req, res) => {
    const { name, email, role } = req.body ?? {};
    if (
      typeof name !== 'string' ||
      !name.trim() ||
      typeof email !== 'string' ||
      !email.includes('@') ||
      (role !== 'member' && role !== 'trainer' && role !== 'staff')
    ) {
      res.status(400).json({ error: 'Valid name, email, and role are required.' });
      return;
    }
    const created = kineticStore.addFacilityUser({ name, email, role });
    res.status(201).json(created);
  });

  app.patch('/api/admin/users/:id', requireAdmin, (req, res) => {
    const { role, status } = req.body ?? {};
    const patch: Partial<{ role: 'member' | 'trainer' | 'staff'; status: 'active' | 'suspended' }> = {};
    if (role === 'member' || role === 'trainer' || role === 'staff') patch.role = role;
    if (status === 'active' || status === 'suspended') patch.status = status;
    const updated = kineticStore.updateFacilityUser(req.params.id, patch);
    if (!updated) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json(updated);
  });

  app.patch('/api/admin/issues/:id', requireAdmin, (req, res) => {
    const updated = kineticStore.resolveIssue(req.params.id);
    if (!updated) {
      res.status(404).json({ error: 'Issue not found' });
      return;
    }
    res.json(updated);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`KineticFit Energy Dashboard server listening on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
