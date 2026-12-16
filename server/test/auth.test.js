import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { seed } from '../src/seed.js';
import { createApp } from '../src/index.js';
import { createUser, ensureBootstrapAdmin, hashPassword, verifyPassword } from '../src/auth.js';

const PW = 'correct-horse-battery';
let db;
let server;
let base;

before(async () => {
  db = openDb(':memory:');
  seed(db, { now: new Date('2026-12-15T00:00:00Z') });
  await createUser(db, { email: 'admin@test.local', name: 'Admin', password: PW, role: 'admin' });
  await createUser(db, { email: 'org@test.local', name: 'Org', password: PW, role: 'org_viewer' });
  await createUser(db, { email: 'team@test.local', name: 'Team', password: PW, role: 'team_viewer', teamId: 2 });
  server = createApp(db, { authEnabled: true }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(() => server.close());

async function call(method, path, { cookie, body, headers = {} } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
}

async function login(email, password = PW) {
  const res = await call('POST', '/auth/login', { body: { email, password } });
  assert.equal(res.status, 200, `login ${email}`);
  return res.headers.get('set-cookie').split(';')[0];
}

test('passwords are hashed with scrypt and verified', async () => {
  const hash = await hashPassword(PW);
  assert.match(hash, /^scrypt\$/);
  assert.ok(!hash.includes(PW));
  assert.equal(await verifyPassword(PW, hash), true);
  assert.equal(await verifyPassword('wrong-password-xx', hash), false);
});

test('data endpoints require authentication; health and auth config are public', async () => {
  assert.equal((await call('GET', '/health')).status, 200);
  assert.deepEqual((await call('GET', '/auth/config')).body, { enabled: true });
  for (const p of ['/meta', '/overview', '/dora', '/ai', '/git', '/jira', '/dxi', '/teams', '/teams/1', '/users', '/auth/me']) {
    assert.equal((await call('GET', p)).status, 401, p);
  }
  assert.equal((await call('GET', '/overview', { cookie: 'dx_session=forged-token' })).status, 401);
});

test('login sets a hardened session cookie and me/logout work', async () => {
  const res = await call('POST', '/auth/login', { body: { email: 'ORG@test.local', password: PW } });
  assert.equal(res.status, 200);
  assert.equal(res.body.user.role, 'org_viewer');
  assert.equal(res.body.user.password_hash, undefined);
  const setCookie = res.headers.get('set-cookie');
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /SameSite=Strict/);
  const cookie = setCookie.split(';')[0];

  const me = await call('GET', '/auth/me', { cookie });
  assert.equal(me.body.user.email, 'org@test.local');
  assert.equal((await call('POST', '/auth/logout', { cookie })).status, 204);
  assert.equal((await call('GET', '/auth/me', { cookie })).status, 401);
});

test('invalid credentials are rejected with a generic message', async () => {
  const wrong = await call('POST', '/auth/login', { body: { email: 'admin@test.local', password: 'nope-nope-nope' } });
  const unknown = await call('POST', '/auth/login', { body: { email: 'ghost@test.local', password: 'nope-nope-nope' } });
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.equal(wrong.body.error, unknown.body.error);
  assert.equal((await call('POST', '/auth/login', { body: {} })).status, 400);
});

test('repeated failed logins are rate limited', async () => {
  await createUser(db, { email: 'locked@test.local', password: PW, role: 'org_viewer' });
  for (let i = 0; i < 5; i++) {
    assert.equal((await call('POST', '/auth/login', { body: { email: 'locked@test.local', password: 'bad-password-xx' } })).status, 401);
  }
  const blocked = await call('POST', '/auth/login', { body: { email: 'locked@test.local', password: PW } });
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);
});

test('cross-site state-changing requests are blocked', async () => {
  const res = await call('POST', '/auth/login', { body: { email: 'admin@test.local', password: PW }, headers: { origin: 'https://evil.example' } });
  assert.equal(res.status, 403);
});

test('org_viewer sees all teams but cannot manage users', async () => {
  const cookie = await login('org@test.local');
  assert.equal((await call('GET', '/meta', { cookie })).body.teams.length, 10);
  assert.equal((await call('GET', '/overview?team=5', { cookie })).status, 200);
  assert.equal((await call('GET', '/teams/5', { cookie })).status, 200);
  assert.equal((await call('GET', '/users', { cookie })).status, 403);
  assert.equal((await call('POST', '/users', { cookie, body: { email: 'x@test.local', password: PW, role: 'admin' } })).status, 403);
});

test('team_viewer is scoped to their own team', async () => {
  const cookie = await login('team@test.local');
  const meta = await call('GET', '/meta', { cookie });
  assert.deepEqual(meta.body.teams.map((t) => t.id), [2]);

  const scoped = await call('GET', '/overview?weeks=4', { cookie });
  const explicit = await call('GET', '/overview?weeks=4&team=2', { cookie });
  assert.equal(scoped.status, 200);
  assert.deepEqual(scoped.body.metrics, explicit.body.metrics);

  for (const p of ['/dora', '/ai', '/git', '/jira']) {
    const res = await call('GET', `${p}?weeks=12`, { cookie });
    assert.deepEqual(res.body.teams.map((t) => t.id), [2], p);
  }
  const dxi = await call('GET', '/dxi', { cookie });
  assert.deepEqual(dxi.body.heatmap.map((t) => t.id), [2]);
  const comments = await call('GET', `/snapshots/${dxi.body.snapshot.id}/comments`, { cookie });
  assert.ok(comments.body.every((c) => c.teamId === 2));

  assert.deepEqual((await call('GET', '/teams', { cookie })).body.map((t) => t.id), [2]);
  assert.equal((await call('GET', '/teams/2', { cookie })).status, 200);
  assert.equal((await call('GET', '/teams/3', { cookie })).status, 403);
  assert.equal((await call('GET', '/overview?team=3', { cookie })).status, 403);
  assert.equal((await call('GET', '/git?team=999', { cookie })).status, 403);
  assert.equal((await call('GET', '/users', { cookie })).status, 403);
});

test('admin manages users and changes revoke sessions', async () => {
  const admin = await login('admin@test.local');
  const list = await call('GET', '/users', { cookie: admin });
  assert.equal(list.status, 200);
  assert.ok(list.body.every((u) => u.password_hash === undefined && u.passwordHash === undefined));

  assert.equal((await call('POST', '/users', { cookie: admin, body: { email: 'bad', password: PW, role: 'org_viewer' } })).status, 400);
  assert.equal((await call('POST', '/users', { cookie: admin, body: { email: 'short@test.local', password: 'short', role: 'org_viewer' } })).status, 400);
  assert.equal((await call('POST', '/users', { cookie: admin, body: { email: 'tv@test.local', password: PW, role: 'team_viewer' } })).status, 400);
  assert.equal((await call('POST', '/users', { cookie: admin, body: { email: 'x@test.local', password: PW, role: 'superuser' } })).status, 400);
  assert.equal((await call('POST', '/users', { cookie: admin, body: { email: 'org@test.local', password: PW, role: 'org_viewer' } })).status, 409);

  const created = await call('POST', '/users', { cookie: admin, body: { email: 'new@test.local', name: 'New', password: PW, role: 'team_viewer', teamId: 4 } });
  assert.equal(created.status, 201);
  assert.equal(created.body.teamId, 4);

  const userCookie = await login('new@test.local');
  const promoted = await call('PATCH', `/users/${created.body.id}`, { cookie: admin, body: { role: 'org_viewer' } });
  assert.equal(promoted.body.role, 'org_viewer');
  assert.equal(promoted.body.teamId, null);
  assert.equal((await call('GET', '/auth/me', { cookie: userCookie })).status, 401, 'session revoked after role change');

  await call('PATCH', `/users/${created.body.id}`, { cookie: admin, body: { disabled: true } });
  assert.equal((await call('POST', '/auth/login', { body: { email: 'new@test.local', password: PW } })).status, 401);

  const meId = (await call('GET', '/auth/me', { cookie: admin })).body.user.id;
  assert.equal((await call('PATCH', `/users/${meId}`, { cookie: admin, body: { role: 'org_viewer' } })).status, 400);
  assert.equal((await call('PATCH', `/users/${meId}`, { cookie: admin, body: { disabled: true } })).status, 400);
  assert.equal((await call('DELETE', `/users/${meId}`, { cookie: admin })).status, 400);

  assert.equal((await call('DELETE', `/users/${created.body.id}`, { cookie: admin })).status, 204);
  assert.equal((await call('DELETE', `/users/${created.body.id}`, { cookie: admin })).status, 404);
});

test('users can change their own password', async () => {
  await createUser(db, { email: 'pw@test.local', password: PW, role: 'org_viewer' });
  const cookie = await login('pw@test.local');
  const other = await login('pw@test.local');
  assert.equal((await call('POST', '/auth/password', { cookie, body: { currentPassword: 'wrong-password-x', newPassword: 'another-long-password' } })).status, 400);
  assert.equal((await call('POST', '/auth/password', { cookie, body: { currentPassword: PW, newPassword: 'short' } })).status, 400);
  assert.equal((await call('POST', '/auth/password', { cookie, body: { currentPassword: PW, newPassword: 'another-long-password' } })).status, 204);
  assert.equal((await call('GET', '/auth/me', { cookie })).status, 200, 'current session kept');
  assert.equal((await call('GET', '/auth/me', { cookie: other })).status, 401, 'other sessions revoked');
  await login('pw@test.local', 'another-long-password');
});

test('bootstrap admin is created only when no users exist', async () => {
  const fresh = openDb(':memory:');
  const first = await ensureBootstrapAdmin(fresh, {});
  assert.equal(first.user.role, 'admin');
  assert.ok(first.password.length >= 20);
  assert.equal(await ensureBootstrapAdmin(fresh, {}), null);

  const configured = openDb(':memory:');
  const res = await ensureBootstrapAdmin(configured, { ADMIN_EMAIL: 'boss@test.local', ADMIN_PASSWORD: PW });
  assert.equal(res.user.email, 'boss@test.local');
  assert.equal(res.password, null);
});
