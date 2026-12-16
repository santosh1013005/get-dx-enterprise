import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { seed } from '../src/seed.js';
import { createApp } from '../src/index.js';

let server;
let base;

before(async () => {
  const db = openDb(':memory:');
  seed(db, { now: new Date('2026-12-15T00:00:00Z') });
  server = createApp(db, { authEnabled: false }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(() => server.close());

const get = async (p) => {
  const res = await fetch(base + p);
  return { status: res.status, body: await res.json() };
};

test('with authentication disabled, data is public and auth endpoints are absent', async () => {
  assert.deepEqual((await get('/auth/config')).body, { enabled: false });
  assert.equal((await get('/overview')).status, 200);
  assert.equal((await get('/teams/5')).status, 200);
  assert.equal((await get('/auth/me')).status, 404);
  assert.equal((await get('/users')).status, 404);
  const login = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(login.status, 404);
});

test('meta lists teams, snapshots and 52 weeks', async () => {
  const { body } = await get('/meta');
  assert.equal(body.teams.length, 10);
  assert.equal(body.snapshots.length, 4);
  assert.equal(body.weeks.count, 52);
  assert.equal(body.source.kind, 'sample');
});

test('overview returns Core 4 metrics with comparisons', async () => {
  const { body } = await get('/overview?weeks=12');
  assert.equal(body.period.weeks, 12);
  for (const key of ['prsPerEngineer', 'leadTimeHours', 'changeFailureRate', 'newCapabilityPct', 'dxi']) {
    assert.equal(typeof body.metrics[key].value, 'number', key);
    assert.equal(typeof body.metrics[key].previous, 'number', key);
  }
  assert.equal(body.metrics.prsPerEngineer.series.length, 12);
  assert.equal(body.opportunities.length, 5);
});

test('team filter scopes results and rejects unknown teams', async () => {
  const all = await get('/overview?weeks=4');
  const one = await get('/overview?weeks=4&team=1');
  assert.notEqual(all.body.metrics.prsPerEngineer.value, one.body.metrics.prsPerEngineer.value);
  assert.equal((await get('/overview?team=999')).status, 400);
});

test('dora assigns performance tiers', async () => {
  const { body } = await get('/dora?weeks=26');
  assert.ok(['Elite', 'High', 'Medium', 'Low'].includes(body.metrics.leadTimeHours.tier));
  assert.equal(body.teams.length, 10);
});

test('dxi report includes drivers, heatmap and comments', async () => {
  const { body } = await get('/dxi');
  assert.equal(body.drivers.length, 14);
  assert.equal(body.outcomes.length, 3);
  assert.equal(body.heatmap.length, 10);
  const comments = await get(`/snapshots/${body.snapshot.id}/comments`);
  assert.ok(comments.body.length > 0);
  assert.equal((await get('/dxi?snapshot=999')).status, 404);
});

test('ai and team detail endpoints respond', async () => {
  const aiRes = await get('/ai?weeks=12');
  assert.ok(aiRes.body.tools.includes('GitHub Copilot'));
  assert.equal(aiRes.body.usageByWeek.length, 12);
  const team = await get('/teams/2?weeks=12');
  assert.equal(team.body.team.id, 2);
  assert.equal((await get('/teams/999')).status, 404);
});

test('git endpoint returns PR cycle breakdown, repos and teams', async () => {
  const { body } = await get('/git?weeks=12');
  assert.equal(body.period.weeks, 12);
  const m = body.metrics;
  for (const key of ['cycleTimeHours', 'pickupHours', 'avgPrSize', 'prsPerWeek', 'commitsPerEngineer', 'unreviewedPct']) {
    assert.equal(typeof m[key].value, 'number', key);
    assert.equal(typeof m[key].previous, 'number', key);
  }
  const parts = m.codingHours.value + m.pickupHours.value + m.reviewHours.value + m.deployHours.value;
  assert.ok(Math.abs(parts - m.cycleTimeHours.value) < 1e-6);
  assert.equal(body.cycleBreakdown.length, 12);
  assert.equal(body.teams.length, 10);
  assert.ok(body.repos.length >= 20);

  const one = await get('/git?weeks=12&team=3');
  assert.equal(one.body.teams.length, 1);
  assert.ok(one.body.repos.every((r) => r.teamId === 3));
  assert.equal((await get('/git?team=999')).status, 400);
});

test('jira endpoint returns flow, sprint and issue metrics', async () => {
  const { body } = await get('/jira?weeks=12');
  for (const key of ['resolvedPerWeek', 'cycleTimeDays', 'storyPointsPerWeek', 'sayDo', 'scopeCreep', 'bugRatio']) {
    assert.equal(typeof body.metrics[key].value, 'number', key);
  }
  assert.ok(body.metrics.sayDo.value > 0 && body.metrics.sayDo.value <= 120);
  assert.equal(body.flow.length, 12);
  assert.deepEqual(body.issueMix.map((i) => i.type), ['Stories', 'Tasks', 'Bugs']);
  assert.ok(body.sprints.length >= 5);
  assert.equal(body.teams.length, 10);

  const one = await get('/jira?weeks=12&team=2');
  assert.equal(one.body.teams.length, 1);
  assert.ok(one.body.teams[0].jiraProject);
  const detail = await get('/teams/2?weeks=12');
  assert.equal(typeof detail.body.git.cycleTimeHours.value, 'number');
  assert.equal(typeof detail.body.jira.sayDo.value, 'number');
});
