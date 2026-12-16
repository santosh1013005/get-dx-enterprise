import crypto from 'node:crypto';
import { promisify } from 'node:util';
import express from 'express';
import { ensureAuthSchema } from './db.js';

const scrypt = promisify(crypto.scrypt);

export const ROLES = ['admin', 'org_viewer', 'team_viewer'];
export const SESSION_COOKIE = 'dx_session';
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
export const PASSWORD_MIN = 12;
const PASSWORD_MAX = 256;
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 };
const KEY_LEN = 64;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES_PER_ACCOUNT = 5;
const MAX_FAILURES_PER_IP = 50;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, KEY_LEN, SCRYPT_PARAMS);
  const { N, r, p } = SCRYPT_PARAMS;
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password, stored) {
  const [alg, N, r, p, salt, hash] = String(stored).split('$');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64');
  const key = await scrypt(password, Buffer.from(salt, 'base64'), expected.length, { N: Number(N), r: Number(r), p: Number(p) });
  return crypto.timingSafeEqual(key, expected);
}

export function passwordError(password) {
  if (typeof password !== 'string') return 'Password is required';
  if (password.length < PASSWORD_MIN) return `Password must be at least ${PASSWORD_MIN} characters`;
  if (password.length > PASSWORD_MAX) return `Password must be at most ${PASSWORD_MAX} characters`;
  return null;
}

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

export const publicUser = (row) => ({
  id: row.id,
  email: row.email,
  name: row.name,
  role: row.role,
  teamId: row.team_id ?? null,
  disabled: Boolean(row.disabled),
  createdAt: row.created_at,
  lastLoginAt: row.last_login_at ?? null,
});

const teamExists = (db, id) => Boolean(db.prepare('SELECT 1 FROM teams WHERE id = ?').get(id));

/** Validates role/team combination; returns { teamId } or { error }. */
function resolveRoleTeam(db, role, teamId) {
  if (!ROLES.includes(role)) return { error: `Role must be one of: ${ROLES.join(', ')}` };
  if (role !== 'team_viewer') return { teamId: null };
  const id = Number(teamId);
  if (!Number.isInteger(id) || !teamExists(db, id)) return { error: 'team_viewer requires a valid teamId' };
  return { teamId: id };
}

export async function createUser(db, { email, name, password, role, teamId = null }) {
  ensureAuthSchema(db);
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!EMAIL_RE.test(cleanEmail)) throw Object.assign(new Error('A valid email is required'), { status: 400 });
  const cleanName = typeof name === 'string' && name.trim() ? name.trim().slice(0, 100) : cleanEmail;
  const pwErr = passwordError(password);
  if (pwErr) throw Object.assign(new Error(pwErr), { status: 400 });
  const rt = resolveRoleTeam(db, role, teamId);
  if (rt.error) throw Object.assign(new Error(rt.error), { status: 400 });
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(cleanEmail)) {
    throw Object.assign(new Error('A user with that email already exists'), { status: 409 });
  }
  const hash = await hashPassword(password);
  const { lastInsertRowid } = db
    .prepare('INSERT INTO users (email, name, password_hash, role, team_id, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(cleanEmail, cleanName, hash, role, rt.teamId, new Date().toISOString());
  return publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(Number(lastInsertRowid)));
}

/** Creates the first admin when the users table is empty. Returns the generated password, if any. */
export async function ensureBootstrapAdmin(db, env = process.env) {
  ensureAuthSchema(db);
  if (db.prepare('SELECT COUNT(*) AS n FROM users').get().n > 0) return null;
  const email = env.ADMIN_EMAIL || 'admin@dx.local';
  const generated = !env.ADMIN_PASSWORD;
  const password = env.ADMIN_PASSWORD || crypto.randomBytes(18).toString('base64url');
  const user = await createUser(db, { email, name: 'Administrator', password, role: 'admin' });
  return { user, password: generated ? password : null };
}

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function createLimiter(now) {
  const entries = new Map();
  const fresh = (key) => {
    const e = entries.get(key);
    if (e && now() - e.first < LOGIN_WINDOW_MS) return e;
    entries.delete(key);
    return null;
  };
  return {
    retryAfter(keys) {
      for (const [key, max] of keys) {
        const e = fresh(key);
        if (e && e.count >= max) return Math.ceil((e.first + LOGIN_WINDOW_MS - now()) / 1000);
      }
      return 0;
    },
    fail(keys) {
      if (entries.size > 10_000) for (const k of entries.keys()) fresh(k);
      for (const [key] of keys) {
        const e = fresh(key) ?? { count: 0, first: now() };
        e.count++;
        entries.set(key, e);
      }
    },
    reset(key) {
      entries.delete(key);
    },
  };
}

export function createAuth(db, { secureCookies = process.env.NODE_ENV === 'production', now = () => Date.now() } = {}) {
  ensureAuthSchema(db);
  const limiter = createLimiter(now);
  let dummyHash;
  const getDummyHash = async () => (dummyHash ??= await hashPassword(crypto.randomBytes(16).toString('hex')));

  const userByEmail = db.prepare('SELECT * FROM users WHERE email = ?');
  const userById = db.prepare('SELECT * FROM users WHERE id = ?');
  const sessionUser = db.prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ? AND u.disabled = 0`);
  const insertSession = db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)');
  const deleteSession = db.prepare('DELETE FROM sessions WHERE token_hash = ?');
  const deleteUserSessions = db.prepare('DELETE FROM sessions WHERE user_id = ?');
  const deleteOtherSessions = db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?');
  const purgeExpired = db.prepare('DELETE FROM sessions WHERE expires_at <= ?');

  const cookie = (value, maxAgeSec) =>
    `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSec}${secureCookies ? '; Secure' : ''}`;
  const tokenOf = (req) => parseCookies(req.headers.cookie)[SESSION_COOKIE] || null;

  function startSession(res, userId) {
    const token = crypto.randomBytes(32).toString('base64url');
    const t = now();
    purgeExpired.run(t);
    insertSession.run(hashToken(token), userId, t, t + SESSION_TTL_MS);
    res.setHeader('Set-Cookie', cookie(token, SESSION_TTL_MS / 1000));
  }

  /** Rejects cross-site state-changing requests (defence in depth on top of SameSite=Strict). */
  function sameOrigin(req, res, next) {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    if (req.headers['sec-fetch-site'] === 'cross-site') return res.status(403).json({ error: 'Cross-site request blocked' });
    const origin = req.headers.origin;
    if (origin) {
      let host;
      try {
        host = new URL(origin).host;
      } catch {
        host = null;
      }
      if (host !== req.headers.host) return res.status(403).json({ error: 'Cross-site request blocked' });
    }
    next();
  }

  function requireAuth(req, res, next) {
    const token = tokenOf(req);
    const row = token ? sessionUser.get(hashToken(token), now()) : null;
    if (!row) return res.status(401).json({ error: 'Authentication required' });
    req.user = publicUser(row);
    req.sessionTokenHash = hashToken(token);
    next();
  }

  const requireRole = (...roles) => (req, res, next) =>
    roles.includes(req.user?.role) ? next() : res.status(403).json({ error: 'Forbidden' });

  const authRouter = express.Router();

  authRouter.post('/login', async (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string' || password.length > PASSWORD_MAX) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    const cleanEmail = email.trim().toLowerCase();
    const keys = [
      [`acct:${cleanEmail}`, MAX_FAILURES_PER_ACCOUNT],
      [`ip:${req.ip}`, MAX_FAILURES_PER_IP],
    ];
    const wait = limiter.retryAfter(keys);
    if (wait > 0) {
      res.setHeader('Retry-After', String(wait));
      return res.status(429).json({ error: 'Too many failed sign-in attempts. Try again later.' });
    }
    const row = userByEmail.get(cleanEmail);
    const ok = row ? await verifyPassword(password, row.password_hash) : (await verifyPassword(password, await getDummyHash()), false);
    if (!ok || row.disabled) {
      limiter.fail(keys);
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    limiter.reset(keys[0][0]);
    db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(new Date(now()).toISOString(), row.id);
    startSession(res, row.id);
    res.json({ user: publicUser(userById.get(row.id)) });
  });

  authRouter.post('/logout', (req, res) => {
    const token = tokenOf(req);
    if (token) deleteSession.run(hashToken(token));
    res.setHeader('Set-Cookie', cookie('', 0));
    res.status(204).end();
  });

  authRouter.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));

  authRouter.post('/password', requireAuth, async (req, res) => {
    const { currentPassword, newPassword } = req.body ?? {};
    const row = userById.get(req.user.id);
    if (typeof currentPassword !== 'string' || currentPassword.length > PASSWORD_MAX || !(await verifyPassword(currentPassword, row.password_hash))) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }
    const err = passwordError(newPassword);
    if (err) return res.status(400).json({ error: err });
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(await hashPassword(newPassword), row.id);
    deleteOtherSessions.run(row.id, req.sessionTokenHash);
    res.status(204).end();
  });

  const usersRouter = express.Router();
  usersRouter.use(requireAuth, requireRole('admin'));

  const sendError = (res, err) => {
    if (!err.status) throw err;
    res.status(err.status).json({ error: err.message });
  };

  usersRouter.get('/', (_req, res) => {
    res.json(db.prepare('SELECT * FROM users ORDER BY email').all().map(publicUser));
  });

  usersRouter.post('/', async (req, res) => {
    try {
      res.status(201).json(await createUser(db, req.body ?? {}));
    } catch (err) {
      sendError(res, err);
    }
  });

  usersRouter.patch('/:id', async (req, res) => {
    const id = Number(req.params.id);
    const row = Number.isInteger(id) ? userById.get(id) : null;
    if (!row) return res.status(404).json({ error: 'User not found' });
    const body = req.body ?? {};
    const self = id === req.user.id;

    const role = body.role ?? row.role;
    if (self && role !== row.role) return res.status(400).json({ error: 'You cannot change your own role' });
    if (self && body.disabled === true) return res.status(400).json({ error: 'You cannot disable your own account' });
    const rt = resolveRoleTeam(db, role, 'teamId' in body ? body.teamId : row.team_id);
    if (rt.error) return res.status(400).json({ error: rt.error });

    const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 100) : row.name;
    const disabled = typeof body.disabled === 'boolean' ? Number(body.disabled) : row.disabled;
    let hash = row.password_hash;
    if (body.password != null) {
      const err = passwordError(body.password);
      if (err) return res.status(400).json({ error: err });
      hash = await hashPassword(body.password);
    }

    db.prepare('UPDATE users SET name = ?, role = ?, team_id = ?, disabled = ?, password_hash = ? WHERE id = ?').run(name, role, rt.teamId, disabled, hash, id);
    const accessChanged = role !== row.role || rt.teamId !== (row.team_id ?? null) || disabled !== row.disabled || hash !== row.password_hash;
    if (accessChanged) {
      if (self) deleteOtherSessions.run(id, req.sessionTokenHash);
      else deleteUserSessions.run(id);
    }
    res.json(publicUser(userById.get(id)));
  });

  usersRouter.delete('/:id', (req, res) => {
    const id = Number(req.params.id);
    if (id === req.user.id) return res.status(400).json({ error: 'You cannot delete your own account' });
    const { changes } = db.prepare('DELETE FROM users WHERE id = ?').run(id);
    if (!changes) return res.status(404).json({ error: 'User not found' });
    res.status(204).end();
  });

  return { authRouter, usersRouter, requireAuth, requireRole, sameOrigin };
}
