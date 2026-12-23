import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { createApp } from '../src/index.js';
import { transform, windowWeeks, toMs, weekOf } from '../src/devlake/transform.js';
import { loadDevLake } from '../src/devlake/load.js';

const now = new Date('2026-12-15T00:00:00Z');
const weekList = windowWeeks(4, now);
const WEEK = '2026-12-07';

const raw = {
  projects: [{ name: 'Beta' }, { name: 'Alpha' }],
  mapping: [
    { projectName: 'Alpha', tbl: 'repos', rowId: 'r1' },
    { projectName: 'Alpha', tbl: 'boards', rowId: 'b1' },
    { projectName: 'Alpha', tbl: 'cicd_scopes', rowId: 's1' },
    { projectName: 'Beta', tbl: 'repos', rowId: 'r2' },
    { projectName: 'Beta', tbl: 'repos', rowId: 'r1' },
  ],
  repos: [{ id: 'r1', name: 'org/alpha-api', language: 'TypeScript' }, { id: 'r2', name: 'org/beta-web', language: null }],
  boards: [{ id: 'b1', name: 'Alpha board' }],
  pullRequests: [
    { id: 'p1', repoId: 'r1', authorId: 'u1', createdDate: '2026-12-07 09:00:00', mergedDate: '2026-12-08 09:00:00',     additions: 600, deletions: 10, reviewComments: 0, reviews: 0 },
        { id: 'p2', repoId: 'r1', authorId: 'u2', createdDate: '2026-12-08 09:00:00', mergedDate: '2026-12-09 09:00:00', additions: 10, deletions: 5, reviewComments: 3, reviews: 2 },
    { id: 'p3', repoId: 'r2', authorId: 'u3', createdDate: '2026-11-30 09:00:00', mergedDate: '2026-12-01 09:00:00', additions: 1, deletions: 1, reviewComments: 1 },
    { id: 'old', repoId: 'r1', authorId: 'u9', createdDate: '2025-01-01 09:00:00', mergedDate: '2025-01-02 09:00:00', additions: 1, deletions: 1, reviewComments: 1 },
  ],
  prMetrics: [
    { id: 'p1', projectName: 'Alpha', coding: 60, pickup: 120, review: 180, deploy: 240, cycle: 600 },
    { id: 'p2', projectName: 'Alpha', coding: 120, pickup: 0, review: 60, deploy: null, cycle: 180 },
  ],
  commitWeeks: [{ repoId: 'r1', week: WEEK, commits: 7 }],
  deployments: [
    { id: 'd1', scopeId: 's1', finishedDate: '2026-12-09 12:00:00' },
    { id: 'd2', scopeId: 's1', finishedDate: '2026-12-10 12:00:00' },
  ],
  incidentLinks: [{ projectName: 'Alpha', deploymentId: 'd2', createdDate: '2026-12-10 13:00:00', resolutionDate: '2026-12-10 18:00:00' }],
  issues: [
    { boardId: 'b1', id: 'i1', issueKey: 'ALPHA-1', type: 'REQUIREMENT', status: 'DONE', storyPoint: 5, createdDate: '2026-12-01 10:00:00', resolutionDate: '2026-12-09 10:00:00' },
    { boardId: 'b1', id: 'i2', issueKey: 'ALPHA-2', type: 'BUG', status: 'IN_PROGRESS', originalStatus: 'Blocked', createdDate: '2026-12-08 10:00:00', resolutionDate: null },
    { boardId: 'b1', id: 'i3', issueKey: 'ALPHA-3', type: 'INCIDENT', status: 'DONE', createdDate: '2026-12-08 10:00:00', resolutionDate: '2026-12-08 12:00:00' },
  ],
  changelogs: [{ issueId: 'i1', createdDate: '2026-12-07 10:00:00', toValue: 'IN_PROGRESS', originalToValue: 'In Progress' }],
  sprints: [
    { boardId: 'b1', id: 'sp1', name: 'Sprint 1', startedDate: '2026-11-23 00:00:00', endedDate: '2026-12-06 00:00:00', completedDate: '2026-12-06 00:00:00' },
    { boardId: 'b1', id: 'sp2', name: 'Sprint 2', startedDate: '2026-12-07 00:00:00', endedDate: '2026-12-20 00:00:00', completedDate: null },
  ],
  sprintIssues: [
    { sprintId: 'sp1', issueId: 'x1', storyPoint: 5, createdDate: '2026-11-20 00:00:00', resolutionDate: '2026-12-05 00:00:00' },
    { sprintId: 'sp1', issueId: 'x2', storyPoint: 3, createdDate: '2026-11-25 00:00:00', resolutionDate: null },
  ],
  warnings: [],
};

const data = transform(raw, { weekList, now, teamConfig: { Beta: { name: 'Beta Squad', headcount: 6 } } });
const alpha = data.teams.find((t) => t.project_name === 'Alpha');
const row = (rows, pred) => rows.find(pred);

test('date helpers treat DevLake datetimes as UTC and bucket by Monday', () => {
  assert.equal(toMs('2026-12-09 12:00:00'), Date.UTC(2026, 11, 9, 12));
  assert.equal(weekOf(toMs('2026-12-13 23:59:59')), WEEK);
  assert.deepEqual(weekList, ['2026-11-16', '2026-11-23', '2026-11-30', WEEK]);
});

test('projects become teams; scopes are owned once with a warning', () => {
  assert.deepEqual(data.teams.map((t) => t.name), ['Alpha', 'Beta Squad']);
  assert.equal(alpha.jira_project, 'ALPHA');
  assert.equal(alpha.headcount, 2);
  assert.equal(data.teams[1].headcount, 6);
  assert.equal(data.repositories.find((r) => r.name === 'org/alpha-api').team_id, alpha.id);
  assert.equal(data.repositories.find((r) => r.name === 'org/beta-web').language, 'Unknown');
  assert.ok(data.warnings.some((w) => w.includes('r1')));
  assert.equal(data.gitWeekly.length, 2 * 4);
  assert.equal(data.weeklyMetrics.length, 2 * 4);
});

test('git weekly metrics come from PRs and DevLake stage times', () => {
  const g = row(data.gitWeekly, (r) => r.team_id === alpha.id && r.week_start === WEEK);
  assert.deepEqual(
    { ...g, repo_id: undefined, team_id: undefined, week_start: undefined },
    { repo_id: undefined, team_id: undefined, week_start: undefined, commits: 7, prs_opened: 2, prs_merged: 2, lines_added: 610, lines_deleted: 15,
      large_prs: 1, unreviewed_prs: 1, review_comments: 3, reviews: 2, coding_hours: 1.5, pickup_hours: 1, review_hours: 2, deploy_hours: 2 },
  );
});

test('DORA weekly metrics come from PR cycle time, deployments and incidents', () => {
  const w = row(data.weeklyMetrics, (r) => r.team_id === alpha.id && r.week_start === WEEK);
  assert.equal(w.engineers, 2);
  assert.equal(w.prs_merged, 2);
  assert.equal(w.lead_time_hours, 6.5);
  assert.equal(w.deployments, 2);
  assert.equal(w.failed_deployments, 1);
  assert.equal(w.recovery_time_hours, 6);
  assert.equal(w.new_capability_pct, 100);
  assert.equal(w.ai_active_users, 0);
});

test('Jira weekly metrics use changelog history and skip incidents', () => {
  const j = row(data.jiraWeekly, (r) => r.team_id === alpha.id && r.week_start === WEEK);
  assert.equal(j.issues_created, 1);
  assert.equal(j.bugs_created, 1);
  assert.equal(j.issues_resolved, 1);
  assert.equal(j.stories_resolved, 1);
  assert.equal(j.story_points_completed, 5);
  assert.equal(j.cycle_time_days, 2);
  assert.equal(j.lead_time_days, 8);
  assert.equal(j.wip, 1);
  assert.equal(j.blocked, 1);
  const prev = row(data.jiraWeekly, (r) => r.team_id === alpha.id && r.week_start === '2026-11-30');
  assert.equal(prev.wip, 0);
});

test('only finished sprints are imported, with scope change', () => {
  assert.deepEqual(data.sprints, [{
    team_id: alpha.id, name: 'Sprint 1', start_date: '2026-11-23', end_date: '2026-12-06',
    committed_points: 5, added_points: 3, completed_points: 5, carried_over_points: 3,
  }]);
});

let server;
let base;
before(async () => {
  const db = openDb(':memory:');
  loadDevLake(db, data, { syncedAt: '2026-12-15T00:00:00.000Z' });
  server = createApp(db, { authEnabled: false }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server?.close());

const get = async (p) => {
  const res = await fetch(base + p);
  return { status: res.status, body: await res.json() };
};

test('API serves synced DevLake data', async () => {
  const meta = (await get('/meta')).body;
  assert.deepEqual(meta.source, { kind: 'devlake', syncedAt: '2026-12-15T00:00:00.000Z' });
  assert.equal(meta.teams.length, 2);
  assert.equal(meta.snapshots.length, 0);
  assert.equal(meta.weeks.count, 4);
  for (const p of ['/overview?weeks=4', '/dora?weeks=4', '/git?weeks=4', '/jira?weeks=4',   '/sonar?weeks=4',   '/helix?weeks=4', '/security?weeks=4', '/ai?weeks=4', `/teams/${alpha.id}`]) {
    assert.equal((await get(p)).status, 200, p);
  }
  assert.equal((await get('/sonar?weeks=4')).body.repos.length, 0);
    assert.equal((await get('/helix?weeks=4')).body.repos.length, 0);
    const helixEmpty = (await get('/helix?weeks=4')).body;
    assert.equal(helixEmpty.incidents.length, 0);
    assert.equal(helixEmpty.bySource.length, 0);
    assert.equal(helixEmpty.inflowMonths, null);
    assert.equal(helixEmpty.metrics.backlog.value, null);
    assert.equal((await get('/security?weeks=4')).body.repos.length, 0);
  assert.equal((await get('/dxi')).status, 404);
});
