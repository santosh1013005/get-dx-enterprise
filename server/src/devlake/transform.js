import { lastCompleteWeekStart } from '../seed.js';

/**
 * Pure mapping from Apache DevLake domain-layer rows (see source.js) to this app's tables.
 * Each DevLake project becomes one team; its repos, boards and CI/CD scopes provide the data.
 */

const DAY = 86_400_000;
const HOUR = 3_600_000;
export const LARGE_PR_LINES = 500;
const BLOCKED_RE = /block|imped|on hold/i;
const STD_STATUSES = new Set(['TODO', 'IN_PROGRESS', 'DONE', 'OTHER']);

const round1 = (v) => Math.round(v * 10) / 10;
const isoDate = (ms) => new Date(ms).toISOString().slice(0, 10);
const avg = (sum, n) => (n ? sum / n : 0);
const key = (a, b) => `${a}|${b}`;

/** Parses DevLake datetimes ('YYYY-MM-DD HH:MM:SS[.fff]', stored as UTC), ISO strings or Date objects to epoch ms. */
export function toMs(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.getTime();
  let s = String(v).trim().replace(' ', 'T');
  if (/^\d{4}-\d\d-\d\d$/.test(s)) s += 'T00:00:00';
  if (!/(Z|[+-]\d\d:?\d\d)$/.test(s)) s += 'Z';
  const ms = Date.parse(s);
  return Number.isNaN(ms) ? null : ms;
}

/** ISO date of the Monday (UTC) starting the week that contains `ms`. */
export function weekOf(ms) {
  const d = new Date(ms);
  const day = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return isoDate(day - ((d.getUTCDay() + 6) % 7) * DAY);
}

/** The `weeks` most recent complete Monday-start weeks before `now`, oldest first. */
export function windowWeeks(weeks = 52, now = new Date()) {
  const last = lastCompleteWeekStart(now).getTime();
  return Array.from({ length: weeks }, (_, i) => isoDate(last - (weeks - 1 - i) * 7 * DAY));
}

function normaliseStatus(std, original) {
  const s = String(std ?? '').toUpperCase();
  if (STD_STATUSES.has(s)) return s;
  const o = String(original ?? '');
  if (/done|closed|resolved|complete|released/i.test(o)) return 'DONE';
  if (/progress|review|test|develop|doing|qa|block/i.test(o)) return 'IN_PROGRESS';
  return 'TODO';
}

/** Maps DevLake's standard issue types to the Stories / Tasks / Bugs mix; incidents, epics and sub-tasks are excluded. */
function issueKind(type) {
  const t = String(type ?? '').toUpperCase();
  if (t === 'REQUIREMENT' || t === 'STORY') return 'story';
  if (t === 'BUG') return 'bug';
  if (['INCIDENT', 'EPIC', 'SUBTASK', 'SUB_TASK'].includes(t)) return null;
  return 'task';
}

/** Assigns each scope id to the first project (alphabetical) that maps it, so nothing is double-counted. */
function ownership(mapping, table, teamIndexByProject, warnings) {
  const owner = new Map();
  for (const m of mapping) {
    if (m.tbl !== table || !teamIndexByProject.has(m.projectName)) continue;
    const idx = teamIndexByProject.get(m.projectName);
    if (!owner.has(m.rowId)) owner.set(m.rowId, idx);
    else if (owner.get(m.rowId) !== idx) warnings.push(`${table} ${m.rowId} is mapped to several projects; counted once under the first.`);
  }
  return owner;
}

/**
 * @param raw  output of readDevLake()
 * @param opts { weekList: ISO Monday dates (oldest first), now: Date, teamConfig: { [projectName]: { name, group, manager, headcount, jiraProject } } }
 */
export function transform(raw, { weekList, now = new Date(), teamConfig = {} }) {
  const warnings = [...(raw.warnings ?? [])];
  const weekSet = new Set(weekList);
  const inWindow = (ms) => ms != null && weekSet.has(weekOf(ms));

  const projectNames = [...new Set(raw.projects.map((p) => p.name))].sort((a, b) => a.localeCompare(b));
  const teamIndexByProject = new Map(projectNames.map((n, i) => [n, i]));
  const repoOwner = ownership(raw.mapping, 'repos', teamIndexByProject, warnings);
  const boardOwner = ownership(raw.mapping, 'boards', teamIndexByProject, warnings);
  const scopeOwner = ownership(raw.mapping, 'cicd_scopes', teamIndexByProject, warnings);

  const teams = projectNames.map((projectName, i) => {
    const cfg = teamConfig[projectName] ?? {};
    return { id: i + 1, projectName, cfg, name: cfg.name ?? projectName, authors: new Set(), issueKeys: new Map(), boards: [] };
  });
  const usedNames = new Set();
  for (const t of teams) {
    if (usedNames.has(t.name)) t.name = `${t.name} (${t.projectName})`;
    usedNames.add(t.name);
  }
  const teamAt = (owner, id) => (owner.has(id) ? teams[owner.get(id)] : undefined);

  const repositories = [];
  const repoIdMap = new Map();
  const repoNames = new Set();
  for (const r of [...raw.repos].sort((a, b) => String(a.name).localeCompare(String(b.name)))) {
    const team = teamAt(repoOwner, r.id);
    if (!team) continue;
    let name = r.name || r.id;
    if (repoNames.has(name)) name = `${name} (${r.id})`;
    repoNames.add(name);
    const id = repositories.length + 1;
    repositories.push({ id, name, team_id: team.id, language: r.language || 'Unknown' });
    repoIdMap.set(r.id, id);
  }

  const gitAcc = new Map();
  const git = (repoId, week) => {
    const k = key(repoId, week);
    if (!gitAcc.has(k)) {
      gitAcc.set(k, { commits: 0, opened: 0, merged: 0, added: 0, deleted: 0, large: 0, unreviewed: 0, comments: 0, reviews: 0, coding: 0, pickup: 0, review: 0, deploy: 0 });
    }
    return gitAcc.get(k);
  };
  const teamWeekAcc = new Map();
  const tw = (teamId, week) => {
    const k = key(teamId, week);
    if (!teamWeekAcc.has(k)) {
      teamWeekAcc.set(k, { authors: new Set(), merged: 0, cycleSum: 0, cycleN: 0, deployments: 0, failed: 0, recoverySum: 0, recoveryN: 0 });
    }
    return teamWeekAcc.get(k);
  };

  for (const c of raw.commitWeeks) {
    const repoId = repoIdMap.get(c.repoId);
    const ms = toMs(c.week);
    if (repoId && inWindow(ms)) git(repoId, weekOf(ms)).commits += Number(c.commits) || 0;
  }

  // Git: PR activity and DevLake's PR stage times (minutes) from project_pr_metrics
  const metricsByProjectPr = new Map(raw.prMetrics.map((m) => [key(m.projectName, m.id), m]));
  const metricsByPr = new Map(raw.prMetrics.map((m) => [m.id, m]));
  const recentCutoff = weekList[Math.max(0, weekList.length - 12)];
  const hours = (minutes) => (minutes == null ? 0 : Math.max(0, Number(minutes)) / 60);

  for (const pr of raw.pullRequests) {
    const team = teamAt(repoOwner, pr.repoId);
    const repoId = repoIdMap.get(pr.repoId);
    if (!team || !repoId) continue;
    const author = pr.authorId || pr.authorName || null;
    const created = toMs(pr.createdDate);
    const merged = toMs(pr.mergedDate);

    if (inWindow(created)) {
      const week = weekOf(created);
      git(repoId, week).opened++;
      if (author) tw(team.id, week).authors.add(author);
    }
    if (!inWindow(merged)) continue;
    const week = weekOf(merged);
    const t = tw(team.id, week);
    if (author) {
      t.authors.add(author);
      if (week >= recentCutoff) team.authors.add(author);
    }
    const g = git(repoId, week);
    const additions = Number(pr.additions) || 0;
    const deletions = Number(pr.deletions) || 0;
    const comments = Number(pr.reviewComments) || 0;
    g.merged++;
    g.added += additions;
    g.deleted += deletions;
    if (additions + deletions > LARGE_PR_LINES) g.large++;
    if (comments === 0) g.unreviewed++;
    g.comments += comments;
    g.reviews += Number(pr.reviews) || 0;

    const m = metricsByProjectPr.get(key(team.projectName, pr.id)) ?? metricsByPr.get(pr.id);
    const stages = m ? [hours(m.coding), hours(m.pickup), hours(m.review), hours(m.deploy)] : [0, 0, 0, 0];
    g.coding += stages[0];
    g.pickup += stages[1];
    g.review += stages[2];
    g.deploy += stages[3];
    t.merged++;
    if (m) {
      t.cycleSum += m.cycle != null ? hours(m.cycle) : stages.reduce((a, b) => a + b, 0);
      t.cycleN++;
    }
  }

  // DORA: successful production deployments; failed = linked to an incident by DevLake
  const incidentsByDeployment = new Map();
  for (const l of raw.incidentLinks) {
    const k = key(l.projectName, l.deploymentId);
    if (!incidentsByDeployment.has(k)) incidentsByDeployment.set(k, []);
    incidentsByDeployment.get(k).push(l);
  }
  const seenDeployments = new Set();
  for (const d of raw.deployments) {
    const team = teamAt(scopeOwner, d.scopeId);
    const finished = toMs(d.finishedDate);
    if (!team || !inWindow(finished) || seenDeployments.has(d.id)) continue;
    seenDeployments.add(d.id);
    const t = tw(team.id, weekOf(finished));
    t.deployments++;
    const incidents = incidentsByDeployment.get(key(team.projectName, d.id));
    if (!incidents) continue;
    t.failed++;
    const resolved = incidents.map((i) => toMs(i.resolutionDate)).filter((ms) => ms != null);
    if (resolved.length) {
      t.recoverySum += Math.max(0, Math.max(...resolved) - finished) / HOUR;
      t.recoveryN++;
    }
  }

  // Jira: issues with status history, owned via boards
  const changelogs = new Map();
  for (const c of raw.changelogs) {
    const at = toMs(c.createdDate);
    if (at == null) continue;
    if (!changelogs.has(c.issueId)) changelogs.set(c.issueId, []);
    changelogs.get(c.issueId).push({ at, std: normaliseStatus(c.toValue, c.originalToValue), original: c.originalToValue ?? '' });
  }
  for (const list of changelogs.values()) list.sort((a, b) => a.at - b.at);

  const issuesByTeam = new Map(teams.map((t) => [t.id, new Map()]));
  for (const i of raw.issues) {
    const team = teamAt(boardOwner, i.boardId);
    const kind = issueKind(i.type);
    if (!team || !kind) continue;
    issuesByTeam.get(team.id).set(i.id, { ...i, kind, created: toMs(i.createdDate), resolved: toMs(i.resolutionDate), history: changelogs.get(i.id) ?? [] });
    const prefix = String(i.issueKey ?? '').split('-')[0];
    if (prefix && prefix !== i.issueKey) team.issueKeys.set(prefix, (team.issueKeys.get(prefix) ?? 0) + 1);
  }
  for (const b of raw.boards) {
    const team = teamAt(boardOwner, b.id);
    if (team) team.boards.push(b.name || b.id);
  }

  const statusAt = (issue, at) => {
    let state = null;
    for (const h of issue.history) {
      if (h.at > at) break;
      state = h;
    }
    if (state) return state;
    if (issue.history.length) return { std: 'TODO', original: '' };
    return { std: normaliseStatus(issue.status, issue.originalStatus), original: issue.originalStatus ?? '' };
  };
  const RESOLVED_COL = { story: 'stories_resolved', task: 'tasks_resolved', bug: 'bugs_resolved' };

  const jiraWeekly = [];
  for (const team of teams) {
    const issues = [...issuesByTeam.get(team.id).values()];
    for (const week of weekList) {
      const start = toMs(week);
      const end = start + 7 * DAY;
      const row = {
        team_id: team.id, week_start: week, issues_created: 0, issues_resolved: 0, stories_resolved: 0, tasks_resolved: 0,
        bugs_resolved: 0, bugs_created: 0, story_points_completed: 0, cycle_time_days: 0, lead_time_days: 0, wip: 0, blocked: 0,
      };
      let cycleSum = 0, leadSum = 0;
      for (const i of issues) {
        if (i.created != null && i.created >= start && i.created < end) {
          row.issues_created++;
          if (i.kind === 'bug') row.bugs_created++;
        }
        if (i.resolved != null && i.resolved >= start && i.resolved < end) {
          row.issues_resolved++;
          row[RESOLVED_COL[i.kind]]++;
          row.story_points_completed += Number(i.storyPoint) || 0;
          const firstInProgress = i.history.find((h) => h.std === 'IN_PROGRESS')?.at;
          const began = firstInProgress != null && firstInProgress <= i.resolved ? firstInProgress : i.created;
          if (began != null) cycleSum += Math.max(0, i.resolved - began) / DAY;
          if (i.created != null) leadSum += Math.max(0, i.resolved - i.created) / DAY;
        }
        if (i.created != null && i.created < end && (i.resolved == null || i.resolved >= end)) {
          const s = statusAt(i, end - 1);
          const blocked = BLOCKED_RE.test(s.original);
          if (s.std === 'IN_PROGRESS' || blocked) row.wip++;
          if (blocked) row.blocked++;
        }
      }
      row.story_points_completed = round1(row.story_points_completed);
      row.cycle_time_days = round1(avg(cycleSum, row.issues_resolved));
      row.lead_time_days = round1(avg(leadSum, row.issues_resolved));
      jiraWeekly.push(row);
    }
  }

  // Sprints: finished sprints that started inside the window
  const sprintIssues = new Map();
  for (const si of raw.sprintIssues) {
    if (!sprintIssues.has(si.sprintId)) sprintIssues.set(si.sprintId, []);
    sprintIssues.get(si.sprintId).push(si);
  }
  const sprints = [];
  const seenSprints = new Set();
  const firstWeek = weekList.length ? toMs(weekList[0]) : 0;
  for (const s of raw.sprints) {
    const team = teamAt(boardOwner, s.boardId);
    const start = toMs(s.startedDate);
    const end = toMs(s.completedDate) ?? toMs(s.endedDate);
    if (!team || start == null || end == null || end > now.getTime() || start < firstWeek || seenSprints.has(s.id)) continue;
    seenSprints.add(s.id);
    let committed = 0, added = 0, completed = 0;
    for (const i of sprintIssues.get(s.id) ?? []) {
      const pts = Number(i.storyPoint) || 0;
      const created = toMs(i.createdDate);
      const resolved = toMs(i.resolutionDate);
      if (created != null && created > start) added += pts;
      else committed += pts;
      if (resolved != null && resolved >= start && resolved <= end + DAY) completed += pts;
    }
    if (Number(s.committedStoryPoint) > 0) committed = Number(s.committedStoryPoint);
    if (Number(s.completedStoryPoint) > 0) completed = Number(s.completedStoryPoint);
    sprints.push({
      team_id: team.id,
      name: s.name || s.id,
      start_date: isoDate(start),
      end_date: isoDate(end),
      committed_points: round1(committed),
      added_points: round1(added),
      completed_points: round1(completed),
      carried_over_points: round1(Math.max(0, committed + added - completed)),
    });
  }
  sprints.sort((a, b) => a.start_date.localeCompare(b.start_date) || a.team_id - b.team_id);

  // One row per repo/team × week so weekly series have no gaps
  const gitWeekly = [];
  for (const r of repositories) {
    for (const week of weekList) {
      const g = git(r.id, week);
      gitWeekly.push({
        repo_id: r.id, team_id: r.team_id, week_start: week, commits: g.commits, prs_opened: g.opened, prs_merged: g.merged,
        lines_added: g.added, lines_deleted: g.deleted, large_prs: g.large, unreviewed_prs: g.unreviewed, review_comments: g.comments, reviews: g.reviews,
        coding_hours: round1(avg(g.coding, g.merged)), pickup_hours: round1(avg(g.pickup, g.merged)),
        review_hours: round1(avg(g.review, g.merged)), deploy_hours: round1(avg(g.deploy, g.merged)),
      });
    }
  }

  const jiraByTeamWeek = new Map(jiraWeekly.map((j) => [key(j.team_id, j.week_start), j]));
  const weeklyMetrics = [];
  for (const team of teams) {
    for (const week of weekList) {
      const t = tw(team.id, week);
      const j = jiraByTeamWeek.get(key(team.id, week));
      weeklyMetrics.push({
        team_id: team.id,
        week_start: week,
        engineers: t.authors.size,
        prs_merged: t.merged,
        deployments: t.deployments,
        failed_deployments: t.failed,
        lead_time_hours: round1(avg(t.cycleSum, t.cycleN)),
        recovery_time_hours: round1(avg(t.recoverySum, t.recoveryN)),
        new_capability_pct: round1(j.issues_resolved ? (j.stories_resolved / j.issues_resolved) * 100 : 0),
        ai_active_users: 0,
      });
    }
  }

  const topKey = (m) => [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const teamRows = teams.map((t) => ({
    id: t.id,
    name: t.name,
    group_name: t.cfg.group ?? 'DevLake',
    manager: t.cfg.manager ?? '—',
    headcount: Number(t.cfg.headcount) > 0 ? Number(t.cfg.headcount) : Math.max(1, t.authors.size),
    jira_project: t.cfg.jiraProject ?? topKey(t.issueKeys) ?? (t.boards.join(', ') || '—'),
    project_name: t.projectName,
  }));
  for (const t of teamRows) {
    if (!repositories.some((r) => r.team_id === t.id)) warnings.push(`Project "${t.project_name}" has no repositories mapped.`);
  }

  return { teams: teamRows, repositories, gitWeekly, jiraWeekly, sprints, weeklyMetrics, warnings: [...new Set(warnings)] };
}
