import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, isSeeded } from './db.js';
import { seed } from './seed.js';
import { createService, DEFAULT_WEEKS, MAX_WEEKS } from './service.js';
import { createAuth, ensureBootstrapAdmin } from './auth.js';

const isIsoDate = (v) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = Date.parse(`${v}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
};

export const authEnabledFromEnv = (env = process.env) => env.AUTH_ENABLED === 'true';

// Used as req.user when authentication is disabled: read-only access to all teams, no user management.
const GUEST_USER = Object.freeze({ id: 0, email: null, name: 'Guest', role: 'org_viewer', teamId: null });

export function createApp(db, { authEnabled = authEnabledFromEnv(), ...authOptions } = {}) {
  const svc = createService(db);
  const auth = authEnabled ? createAuth(db, authOptions) : null;
  const app = express();
  app.disable('x-powered-by');
  if (process.env.TRUST_PROXY) {
    const hops = Number(process.env.TRUST_PROXY);
    app.set('trust proxy', Number.isInteger(hops) ? hops : process.env.TRUST_PROXY);
  }
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '10kb' }));
  if (auth) app.use('/api', auth.sameOrigin);

  /**
   * Resolves the time range: `from`/`to` ISO dates (inclusive) take precedence over `weeks`,
   * which counts trailing weeks of data (default 12).
   */
  const rangeOf = (req) => {
    const { from, to } = req.query;
    if (from != null || to != null) {
      if (!isIsoDate(from) || !isIsoDate(to) || from > to) return { status: 400, error: 'Invalid date range' };
      return { range: { from, to } };
    }
    const n = Number(req.query.weeks);
    return { range: Number.isInteger(n) && n >= 1 && n <= MAX_WEEKS ? n : DEFAULT_WEEKS };
  };
  const isTeamViewer = (req) => req.user.role === 'team_viewer';
  /**
   * Resolves the team scope for a request: `team` is a comma-separated list of ids (empty or "all" means every team).
   * team_viewer users are always pinned to their own team.
   */
  const teamOf = (req) => {
    const raw = req.query.team == null ? '' : String(req.query.team);
    const requested = raw === '' || raw === 'all' ? null : [...new Set(raw.split(',').map(Number))];
    if (isTeamViewer(req)) {
      const own = req.user.teamId;
      if (!svc.hasTeam(own) || (requested != null && requested.some((id) => id !== own))) return { status: 403, error: 'Forbidden' };
      return { ids: [own] };
    }
    if (requested == null) return { ids: null };
    return requested.every((id) => svc.hasTeam(id)) ? { ids: requested } : { status: 400, error: 'Unknown team' };
  };
  const withScope = (handler) => (req, res) => {
    const team = teamOf(req);
    if (team.error) return res.status(team.status).json({ error: team.error });
    const range = rangeOf(req);
    if (range.error) return res.status(range.status).json({ error: range.error });
    res.json(handler(range.range, team.ids));
  };

  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  app.get('/api/auth/config', (_req, res) => res.json({ enabled: authEnabled }));
  if (auth) {
    app.use('/api/auth', auth.authRouter);
    app.use('/api/users', auth.usersRouter);
    app.use('/api', auth.requireAuth);
  } else {
    app.use('/api', (req, _res, next) => {
      req.user = GUEST_USER;
      next();
    });
  }

  app.get('/api/meta', (req, res) => {
    const meta = svc.meta();
    if (!isTeamViewer(req)) return res.json(meta);
    const teams = meta.teams.filter((t) => t.id === req.user.teamId);
    res.json({ ...meta, teams, groups: [...new Set(teams.map((t) => t.group))] });
  });
  app.get('/api/overview', withScope((range, teams) => svc.overview(range, teams)));
  app.get('/api/dora', withScope((range, teams) => svc.dora(range, teams)));
  app.get('/api/ai', withScope((range, teams) => svc.ai(range, teams)));
  app.get('/api/git', withScope((range, teams) => svc.git(range, teams)));
  app.get('/api/jira', withScope((range, teams) => svc.jira(range, teams)));
  app.get('/api/sonar', withScope((range, teams) => svc.sonar(range, teams)));
  app.get('/api/helix', withScope((range, teams) => svc.helix(range, teams)));
  app.get('/api/security', withScope((range, teams) => svc.security(range, teams)));
  app.get('/api/teams', withScope((range, teams) => svc.teamComparison(range, teams)));

  app.get('/api/teams/:id', (req, res) => {
    const id = Number(req.params.id);
    if (isTeamViewer(req) && id !== req.user.teamId) return res.status(403).json({ error: 'Forbidden' });
    const range = rangeOf(req);
    if (range.error) return res.status(range.status).json({ error: range.error });
    const detail = svc.teamDetail(id, range.range);
    if (!detail) return res.status(404).json({ error: 'Team not found' });
    res.json(detail);
  });

  app.get('/api/dxi', (req, res) => {
    const team = teamOf(req);
    if (team.error) return res.status(team.status).json({ error: team.error });
    const snapshotId = req.query.snapshot ? Number(req.query.snapshot) : null;
    if (snapshotId != null && !svc.hasSnapshot(snapshotId)) return res.status(404).json({ error: 'Snapshot not found' });
    const report = svc.dxiReport(snapshotId, team.ids);
    if (!report) return res.status(404).json({ error: 'No snapshots available' });
    res.json(report);
  });

  app.get('/api/snapshots/:id/comments', (req, res) => {
    const id = Number(req.params.id);
    if (!svc.hasSnapshot(id)) return res.status(404).json({ error: 'Snapshot not found' });
    const team = teamOf(req);
    if (team.error) return res.status(team.status).json({ error: team.error });
    res.json(svc.comments(id, { driver: req.query.driver || null, teamId: team.ids }));
  });

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

  const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'client', 'dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.get('/{*splat}', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
      return res.status(err.status).json({ error: 'Invalid request body' });
    }
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const db = openDb();
  if (!isSeeded(db)) {
    console.log('Database empty, seeding sample data...');
    seed(db);
  }
  const authEnabled = authEnabledFromEnv();
  if (authEnabled) {
    const bootstrap = await ensureBootstrapAdmin(db);
    if (bootstrap) {
      console.log(`Created initial admin user ${bootstrap.user.email}.`);
      if (bootstrap.password) console.log(`Generated password (shown once, change it after signing in): ${bootstrap.password}`);
    }
  } else {
    console.log('Authentication is disabled (set AUTH_ENABLED=true to enable). All dashboards are publicly readable.');
  }
  const port = Number(process.env.PORT) || 4000;
  createApp(db, { authEnabled }).listen(port, () => console.log(`DX API listening on http://localhost:${port}`));
}
