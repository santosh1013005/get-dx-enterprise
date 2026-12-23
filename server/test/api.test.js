import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, isSeeded } from '../src/db.js';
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
  for (const key of ['cycleTimeHours', 'pickupHours', 'avgPrSize',   'prsPerWeek', 'prThroughput', 'reviewsPerPr']) {
    assert.equal(typeof m[key].value, 'number', key);
    assert.equal(typeof m[key].previous, 'number', key);
  }
    for (const key of ['commitsPerEngineer', 'unreviewedPct', 'largePrPct']) assert.equal(m[key], undefined, key);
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
  assert.equal(typeof detail.body.sonar.coverage.value, 'number');
  assert.equal(typeof detail.body.helix.inflowIncidents.value, 'number');
});

test('helix endpoint returns incident flow, severity, MTTR, monthly team breakdown and services', async () => {
  const { body } = await get('/helix?weeks=12');
  assert.equal(body.period.weeks, 12);
  for (const key of ['inflowIncidents', 'inflowUser', 'inflowAlert', 'resolvedIncidents', 'criticalSeverity', 'highSeverity', 'mediumSeverity', 'lowSeverity', 'resolutionRate', 'changeCausedFailures', 'mttrSev2', 'mttrSev3', 'mttrSev4']) {
    assert.equal(typeof body.metrics[key].value, 'number', key);
    assert.equal(body.metrics[key].series.length, 12, key);
  }
  const m = Object.fromEntries(Object.entries(body.metrics).map(([k, v]) => [k, v.value]));
  assert.equal(m.inflowUser + m.inflowAlert, m.inflowIncidents);
  assert.equal(m.resolvedUser + m.resolvedAlert, m.resolvedIncidents);
  assert.equal(m.criticalSeverity + m.highSeverity + m.mediumSeverity + m.lowSeverity, m.inflowIncidents);
  assert.ok(m.resolvedIncidents <= m.inflowIncidents);
  assert.ok(Math.abs(m.resolutionRate - (m.resolvedIncidents / m.inflowIncidents) * 100) < 1e-9);
  assert.ok(m.changeCausedFailures <= m.inflowIncidents);
  assert.ok(m.mttrSev2 < m.mttrSev4);
  assert.equal(body.repos.reduce((a, r) => a + r.inflowIncidents, 0), m.inflowIncidents);
  assert.equal(body.teams.reduce((a, t) => a + t.inflowIncidents, 0), m.inflowIncidents);
  assert.equal(body.flow.length, 12);
  assert.equal(body.severity.length, 12);
  assert.ok(body.months.length >= 3);
  for (const t of body.teams) {
    const monthly = body.months.reduce((a, mo) => a + (t.monthly[mo]?.inflowIncidents ?? 0), 0);
    assert.equal(monthly, t.inflowIncidents, t.name);
  }
  assert.equal(body.teams.length, 10);

  const one = await get('/helix?weeks=12&team=3');
  assert.equal(one.body.teams.length, 1);
  assert.ok(one.body.repos.length > 0 && one.body.repos.every((r) => r.teamId === 3));
  assert.equal((await get('/helix?team=999')).status, 400);
});

test('helix endpoint returns Incident History breakdowns, backlog, tech MTTR and an incident list', async () => {
  const { body } = await get('/helix?weeks=12');
  const m = Object.fromEntries(Object.entries(body.metrics).map(([k, v]) => [k, v.value]));
  for (const key of ['techMttrHours', 'majorIncidents', 'backlog']) {
    assert.equal(typeof m[key], 'number', key);
    assert.equal(typeof body.metrics[key].previous, 'number', key);
    assert.equal(body.metrics[key].series.length, 12, key);
  }
  assert.ok(m.backlog >= 0 && m.majorIncidents <= m.criticalSeverity + m.highSeverity);
  assert.ok(m.techMttrHours < m.mttrHours);
  const sum = (list, k) => list.reduce((a, g) => a + g[k], 0);
  for (const key of ['bySource', 'bySeverity', 'byGroup', 'bySupplier', 'byBusinessUnit', 'byCategory']) {
    assert.equal(sum(body[key], 'inflow'), m.inflowIncidents, key);
    assert.equal(sum(body[key], 'resolved'), m.resolvedIncidents, key);
  }
  assert.equal(sum(body.bySource.filter((s) => s.kind === 'Alert'), 'inflow'), m.inflowAlert);
  assert.ok(body.bySource.some((s) => s.name === 'Pagerduty') && body.bySource.some((s) => s.name === 'Email'));
  assert.deepEqual(body.bySeverity.map((s) => s.name), ['Critical', 'High', 'Medium', 'Low']);
  assert.equal(body.bySeverity[0].inflow, m.criticalSeverity);
  assert.equal(body.flow.at(-1).backlog, m.backlog);
  assert.equal(body.teams.reduce((a, t) => a + t.backlog, 0), m.backlog);
  assert.equal(body.inflowMonths.current.month, '2026-12');
  assert.equal(body.inflowMonths.last.month, '2026-11');
  assert.ok(body.inflowMonths.last.inflow > 0);
  assert.equal(body.incidents.length, 200);
  const [first] = body.incidents;
  assert.match(first.number, /^INC\d{12}$/);
  for (const k of ['product', 'assignedGroup', 'supplier', 'status', 'userAlert', 'source', 'submittedAt']) assert.ok(first[k], k);
  assert.ok(body.incidents.every((i, n) => n === 0 || body.incidents[n - 1].submittedAt >= i.submittedAt));

  const one = (await get('/helix?weeks=12&team=3')).body;
  assert.ok(one.incidents.length > 0 && one.incidents.every((i) => i.teamName === one.teams[0].name));
  assert.equal(sum(one.bySource, 'inflow'), one.metrics.inflowIncidents.value);
});

test('helix incidents cover every existing repository; sample data without them is re-seeded', async () => {
  const db = openDb(':memory:');
  seed(db, { weeks: 8, now: new Date('2026-12-15T00:00:00Z') });
  const missing = db.prepare(`SELECT r.id FROM repositories r
    WHERE NOT EXISTS (SELECT 1 FROM helix_weekly h WHERE h.repo_id = r.id AND h.team_id = r.team_id)`).all();
  assert.equal(missing.length, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM helix_weekly WHERE resolved_user > inflow_user OR resolved_alert > inflow_alert').get().n, 0);
  const totals = db.prepare(`SELECT (SELECT SUM(inflow_user + inflow_alert) FROM helix_weekly) AS weekly,
    (SELECT SUM(resolved_user + resolved_alert) FROM helix_weekly) AS weeklyResolved,
    (SELECT COUNT(*) FROM helix_incidents) AS incidents,
    (SELECT COUNT(*) FROM helix_incidents WHERE resolved_at IS NOT NULL) AS resolved,
    (SELECT MAX(resolved_at) FROM helix_incidents) AS lastResolved,
    (SELECT COUNT(*) FROM helix_incidents WHERE resolved_at < submitted_at OR tech_hours > business_hours) AS bad`).get();
  assert.equal(totals.incidents, totals.weekly);
  assert.equal(totals.resolved, totals.weeklyResolved);
  assert.ok(totals.lastResolved < '2026-12-14');
  assert.equal(totals.bad, 0);
  assert.equal(isSeeded(db), true);
  db.exec('DELETE FROM helix_incidents');
  assert.equal(isSeeded(db), false);
  seed(db, { weeks: 8, now: new Date('2026-12-15T00:00:00Z') });
  db.exec('DELETE FROM helix_weekly');
  assert.equal(isSeeded(db), false);
});

test('security endpoint returns vulnerability SLA buckets and backlogs per tool, team and repository', async () => {
  const { body } = await get('/security?weeks=13');
  assert.equal(body.period.weeks, 13);
  assert.deepEqual(body.tools.map((t) => t.key), ['snyk', 'semgrep', 'ghas']);
  for (const key of ['openCritical', 'openHigh', 'criticalRaised', 'highRaised', 'slaCompliance', 'slaBreaches', 'backlog', 'meanDaysToFix']) {
    assert.equal(typeof body.metrics[key].value, 'number', key);
    assert.equal(typeof body.metrics[key].previous, 'number', key);
    assert.equal(body.metrics[key].series.length, 13, key);
  }
  const m = Object.fromEntries(Object.entries(body.metrics).map(([k, v]) => [k, v.value]));
  assert.equal(m.critical0to3 + m.critical4to7 + m.criticalOver7, m.criticalRaised);
  assert.equal(m.high0to10 + m.high11to15 + m.highOver15, m.highRaised);
  assert.equal(m.slaBreaches, m.criticalOver7 + m.highOver15);
  assert.equal(m.backlog, m.criticalPrevBacklog + m.criticalOldBacklog + m.highPrevBacklog + m.highOldBacklog);
  assert.ok(m.openCritical >= m.criticalPrevBacklog + m.criticalOldBacklog);
  assert.ok(m.slaCompliance >= 0 && m.slaCompliance <= 100);
  for (const key of ['openCritical', 'openHigh', 'criticalRaised', 'highOver15', 'highOldBacklog']) {
    assert.equal(body.tools.reduce((a, t) => a + t.current[key], 0), m[key], key);
    assert.equal(body.teams.reduce((a, t) => a + (t[key] ?? 0), 0), m[key], key);
    assert.equal(body.repos.reduce((a, r) => a + r[key], 0), m[key], key);
  }
  const snyk = body.tools.find((t) => t.key === 'snyk').current;
  assert.equal(body.teams.reduce((a, t) => a + (t.tools?.snyk?.openHigh ?? 0), 0), snyk.openHigh);
  assert.equal(body.trend.length, 13);
  const last = body.trend.at(-1);
  assert.equal(last.snyk + last.semgrep + last.ghas, m.openCritical + m.openHigh);
  assert.equal(last.critical, m.openCritical);
  assert.equal(body.metrics.openHigh.series.at(-1).value, m.openHigh);
  assert.equal(body.teams.length, 10);

  const one = await get('/security?weeks=13&team=3');
  assert.equal(one.body.teams.length, 1);
  assert.ok(one.body.repos.length > 0 && one.body.repos.every((r) => r.teamId === 3));
  assert.equal((await get('/security?team=999')).status, 400);
  assert.equal(typeof (await get('/teams/3?weeks=13')).body.security.openCritical.value, 'number');
});

test('security findings cover every existing repository; sample data without them is re-seeded', async () => {
  const db = openDb(':memory:');
  seed(db, { weeks: 8, now: new Date('2026-12-15T00:00:00Z') });
  const missing = db.prepare(`SELECT r.id FROM repositories r
    WHERE NOT EXISTS (SELECT 1 FROM security_findings f WHERE f.repo_id = r.id AND f.team_id = r.team_id)`).all();
  assert.equal(missing.length, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM security_findings WHERE fixed_on > ?').get('2026-12-13').n, 0);
  assert.equal(isSeeded(db), true);
  db.exec('DELETE FROM security_findings');
  assert.equal(isSeeded(db), false);
});

test('sonar endpoint returns latest-state quality metrics, trends, repos and teams', async () => {
  const { body } = await get('/sonar?weeks=12');
  assert.equal(body.period.weeks, 12);
  assert.equal(body.asOf, body.period.end);
  for (const key of ['qualityGatePassPct', 'coverage', 'duplications', 'bugs', 'vulnerabilities', 'codeSmells', 'securityHotspots', 'techDebtDays', 'reliabilityRating', 'securityRating', 'maintainabilityRating']) {
    assert.equal(typeof body.metrics[key].value, 'number', key);
    assert.equal(typeof body.metrics[key].previous, 'number', key);
    assert.equal(body.metrics[key].series.length, 12, key);
  }
  const m = body.metrics;
  assert.ok(m.coverage.value >= 0 && m.coverage.value <= 100);
  assert.ok(m.qualityGatePassPct.value >= 0 && m.qualityGatePassPct.value <= 100);
  for (const k of ['reliabilityRating', 'securityRating', 'maintainabilityRating']) assert.ok(m[k].value >= 1 && m[k].value <= 5, k);
  assert.equal(body.metrics.bugs.series.at(-1).value, m.bugs.value);
  assert.equal(body.repos.reduce((a, r) => a + r.bugs, 0), m.bugs.value);
  assert.equal(body.repos.filter((r) => r.qualityGate === 'passed').length / body.repos.length * 100, m.qualityGatePassPct.value);
  assert.ok(body.repos.length >= 20);
  assert.equal(body.teams.length, 10);
  assert.equal(body.issues.length, 12);
  assert.equal(body.coverage.length, 12);

  const one = await get('/sonar?weeks=12&team=3');
  assert.equal(one.body.teams.length, 1);
  assert.ok(one.body.repos.every((r) => r.teamId === 3));
  assert.equal((await get('/sonar?team=999')).status, 400);
});

test('sonar analysis covers every existing repository and team; sample data without it is re-seeded', async () => {
  const db = openDb(':memory:');
  seed(db, { weeks: 4, now: new Date('2026-12-15T00:00:00Z') });
  const missing = db.prepare(`SELECT r.id FROM repositories r
    WHERE NOT EXISTS (SELECT 1 FROM sonar_weekly s WHERE s.repo_id = r.id AND s.team_id = r.team_id)`).all();
  assert.equal(missing.length, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sonar_weekly s LEFT JOIN repositories r ON r.id = s.repo_id WHERE r.id IS NULL').get().n, 0);
  assert.equal(isSeeded(db), true);
  db.exec('DELETE FROM sonar_weekly');
  assert.equal(isSeeded(db), false);
  db.exec("UPDATE data_source SET kind = 'devlake'");
  assert.equal(isSeeded(db), true);
});

test('custom date range selects weeks starting within it and compares with the preceding window', async () => {
  const meta = (await get('/meta')).body;
  const last = meta.weeks.last;
  const addDays = (iso, d) => new Date(Date.parse(`${iso}T00:00:00Z`) + d * 86_400_000).toISOString().slice(0, 10);
  const from = addDays(last, -7 * 4 - 2);
  const to = addDays(last, 3);
  const { status, body } = await get(`/overview?from=${from}&to=${to}`);
  assert.equal(status, 200);
  assert.equal(body.period.weeks, 5);
  assert.equal(body.period.end, last);
  assert.equal(typeof body.metrics.prsPerEngineer.previous, 'number');
  const weeks = await get('/git?weeks=5');
  const ranged = await get(`/git?from=${from}&to=${to}`);
  assert.deepEqual(ranged.body.metrics, weeks.body.metrics);
  assert.equal((await get('/overview?from=2026-02-30&to=2026-03-01')).status, 400);
  assert.equal((await get('/overview?from=2026-05-01&to=2026-04-01')).status, 400);
  assert.equal((await get('/overview?from=2026-05-01')).status, 400);
  const empty = await get('/overview?from=2010-01-01&to=2010-02-01');
  assert.equal(empty.body.period.weeks, 0);
});

test('weeks accepts any whole number of weeks', async () => {
  assert.equal((await get('/overview?weeks=2')).body.period.weeks, 2);
  assert.equal((await get('/overview?weeks=abc')).body.period.weeks, 12);
});

test('team filter accepts multiple teams', async () => {
  const two = await get('/git?weeks=12&team=2,3');
  assert.deepEqual(two.body.teams.map((t) => t.id).sort(), [2, 3]);
  assert.ok(two.body.repos.every((r) => [2, 3].includes(r.teamId)));
  const dora = await get('/dora?weeks=12&team=1,4,5');
  assert.equal(dora.body.teams.length, 3);
  const teams = await get('/teams?weeks=12&team=1,2');
  assert.deepEqual(teams.body.map((t) => t.id).sort(), [1, 2]);
  const dxi = await get('/dxi?team=1,2');
  assert.equal(dxi.body.heatmap.length, 2);
  assert.equal((await get('/overview?team=1,999')).status, 400);
  const one = await get('/overview?weeks=4&team=1');
  const pair = await get('/overview?weeks=4&team=1,2');
  assert.notEqual(one.body.metrics.prsPerEngineer.value, pair.body.metrics.prsPerEngineer.value);
});
