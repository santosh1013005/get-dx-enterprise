// DX research: each 1-point DXI gain saves ~13 minutes per developer per week.
const DXI_MINUTES_PER_POINT = 13;
export const DEFAULT_WEEKS = 12;
export const MAX_WEEKS = 260;

/** Normalises a team scope: null means all teams, otherwise a list of team ids. */
const scope = (t) => (t == null ? null : Array.isArray(t) ? (t.length ? t : null) : [t]);
const inScope = (ids, id) => ids == null || ids.includes(id);

const mean = (xs) => {
  const v = xs.filter((x) => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

function doraTier(metric, value) {
  if (value == null) return null;
  switch (metric) {
    case 'deploymentFrequency':
      return value >= 1 ? 'Elite' : value >= 1 / 7 ? 'High' : value >= 1 / 30 ? 'Medium' : 'Low';
    case 'leadTimeHours':
      return value < 24 ? 'Elite' : value < 168 ? 'High' : value < 720 ? 'Medium' : 'Low';
    case 'changeFailureRate':
      return value <= 5 ? 'Elite' : value <= 10 ? 'High' : value <= 15 ? 'Medium' : 'Low';
    case 'recoveryHours':
      return value < 1 ? 'Elite' : value < 24 ? 'High' : value < 168 ? 'Medium' : 'Low';
    default:
      return null;
  }
}

function aggregate(rows, weekCount) {
  if (!rows.length || !weekCount) return null;
  let eng = 0, prs = 0, dep = 0, fail = 0, leadW = 0, recW = 0, capW = 0, ai = 0;
  for (const r of rows) {
    eng += r.engineers;
    prs += r.prs_merged;
    dep += r.deployments;
    fail += r.failed_deployments;
    leadW += r.lead_time_hours * r.prs_merged;
    recW += r.recovery_time_hours * r.failed_deployments;
    capW += r.new_capability_pct * r.engineers;
    ai += r.ai_active_users;
  }
  return {
    engineerWeeks: eng,
    engineers: eng / weekCount,
    prsMerged: prs,
    deployments: dep,
    prsPerEngineer: eng ? prs / eng : null,
    deploysPerWeek: dep / weekCount,
    leadTimeHours: prs ? leadW / prs : null,
    changeFailureRate: dep ? (fail / dep) * 100 : null,
    recoveryHours: fail ? recW / fail : null,
    newCapabilityPct: eng ? capW / eng : null,
    aiAdoption: eng ? (ai / eng) * 100 : null,
    aiActiveUsers: ai / weekCount,
  };
}

function weeklySeries(rows) {
  return groupByWeek(rows).map(([week, group]) => ({ week, ...aggregate(group, 1) }));
}

function groupByWeek(rows) {
  const byWeek = new Map();
  for (const r of rows) {
    if (!byWeek.has(r.week_start)) byWeek.set(r.week_start, []);
    byWeek.get(r.week_start).push(r);
  }
  return [...byWeek.entries()].sort(([a], [b]) => a.localeCompare(b));
}

function gitAggregate(rows, weekCount, engineerWeeks) {
  if (!rows.length || !weekCount) return null;
  let prs = 0, opened = 0, commits = 0, lines = 0, comments = 0, reviews = 0;
  let coding = 0, pickup = 0, review = 0, deploy = 0;
  for (const r of rows) {
    prs += r.prs_merged;
    opened += r.prs_opened;
    commits += r.commits;
    lines += r.lines_added + r.lines_deleted;
    comments += r.review_comments;
    reviews += r.reviews;
    coding += r.coding_hours * r.prs_merged;
    pickup += r.pickup_hours * r.prs_merged;
    review += r.review_hours * r.prs_merged;
    deploy += r.deploy_hours * r.prs_merged;
  }
  const perPr = (x) => (prs ? x / prs : null);
  return {
    prsMerged: prs,
    prsOpened: opened,
    commits,
    prsPerWeek: prs / weekCount,
    commitsPerWeek: commits / weekCount,
    // Merged PRs over the period divided by the average number of contributing engineers in it
    prThroughput: engineerWeeks ? prs / (engineerWeeks / weekCount) : null,
    avgPrSize: perPr(lines),
    reviewsPerPr: perPr(reviews),
    reviewCommentsPerPr: perPr(comments),
    codingHours: perPr(coding),
    pickupHours: perPr(pickup),
    reviewHours: perPr(review),
    deployHours: perPr(deploy),
    cycleTimeHours: perPr(coding + pickup + review + deploy),
  };
}

function jiraAggregate(rows, weekCount) {
  if (!rows.length || !weekCount) return null;
  let created = 0, resolved = 0, stories = 0, tasks = 0, bugs = 0, bugsCreated = 0, points = 0, cycle = 0, lead = 0, wip = 0, blocked = 0;
  for (const r of rows) {
    created += r.issues_created;
    resolved += r.issues_resolved;
    stories += r.stories_resolved;
    tasks += r.tasks_resolved;
    bugs += r.bugs_resolved;
    bugsCreated += r.bugs_created;
    points += r.story_points_completed;
    cycle += r.cycle_time_days * r.issues_resolved;
    lead += r.lead_time_days * r.issues_resolved;
    wip += r.wip;
    blocked += r.blocked;
  }
  return {
    issuesCreated: created,
    issuesResolved: resolved,
    stories,
    tasks,
    bugs,
    bugsCreated,
    createdPerWeek: created / weekCount,
    resolvedPerWeek: resolved / weekCount,
    storyPointsPerWeek: points / weekCount,
    cycleTimeDays: resolved ? cycle / resolved : null,
    leadTimeDays: resolved ? lead / resolved : null,
    wip: wip / weekCount,
    blockedPct: wip ? (blocked / wip) * 100 : null,
    bugRatio: resolved ? (bugs / resolved) * 100 : null,
    backlogGrowth: created - resolved,
  };
}

/** Aggregates one week's SonarQube snapshot rows (one per repository). Ratings are 1 (A) to 5 (E). */
function sonarAggregate(rows) {
  if (!rows.length) return null;
  let ncloc = 0, bugs = 0, vulns = 0, smells = 0, hotspots = 0, reviewed = 0, debt = 0, passed = 0;
  let coverage = 0, dup = 0, rel = 0, sec = 0, maint = 0;
  for (const r of rows) {
    ncloc += r.ncloc;
    bugs += r.bugs;
    vulns += r.vulnerabilities;
    smells += r.code_smells;
    hotspots += r.security_hotspots;
    reviewed += r.security_hotspots_reviewed;
    debt += r.sqale_index;
    passed += r.quality_gate_passed;
    coverage += r.coverage * r.ncloc;
    dup += r.duplicated_lines_density * r.ncloc;
    rel += r.reliability_rating * r.ncloc;
    sec += r.security_rating * r.ncloc;
    maint += r.maintainability_rating * r.ncloc;
  }
  const perLine = (x) => (ncloc ? x / ncloc : null);
  return {
    projects: rows.length,
    projectsPassing: passed,
    ncloc,
    qualityGatePassPct: (passed / rows.length) * 100,
    coverage: perLine(coverage),
    duplications: perLine(dup),
    bugs,
    vulnerabilities: vulns,
    codeSmells: smells,
    securityHotspots: hotspots - reviewed,
    hotspotsReviewedPct: hotspots ? (reviewed / hotspots) * 100 : null,
    techDebtDays: debt / 480,
    debtRatio: ncloc ? (debt / (ncloc * 30)) * 100 : null,
    reliabilityRating: perLine(rel),
    securityRating: perLine(sec),
    maintainabilityRating: perLine(maint),
  };
}

export const SONAR_KEYS = [
  'qualityGatePassPct', 'coverage', 'duplications', 'bugs', 'vulnerabilities', 'codeSmells', 'securityHotspots', 'hotspotsReviewedPct',
  'techDebtDays', 'debtRatio', 'reliabilityRating', 'securityRating', 'maintainabilityRating',
];

/** Aggregates BMC Helix incident rows. Severity 1 = critical ... 4 = low; MTTR is the mean hours to restore resolved incidents. */
function helixAggregate(rows) {
  if (!rows.length) return null;
  let user = 0, alert = 0, resUser = 0, resAlert = 0, change = 0;
  const inflow = [0, 0, 0, 0];
  const resolved = [0, 0, 0, 0];
  const hours = [0, 0, 0, 0];
  for (const r of rows) {
    user += r.inflow_user;
    alert += r.inflow_alert;
    resUser += r.resolved_user;
    resAlert += r.resolved_alert;
    change += r.change_caused;
    for (let s = 0; s < 4; s++) {
      inflow[s] += r[`inflow_sev${s + 1}`];
      resolved[s] += r[`resolved_sev${s + 1}`];
      hours[s] += r[`restore_hours_sev${s + 1}`];
    }
  }
  const total = user + alert;
  const totalResolved = resUser + resAlert;
  const mttr = (s) => (resolved[s] ? hours[s] / resolved[s] : null);
  return {
    inflowIncidents: total,
    inflowUser: user,
    inflowAlert: alert,
    resolvedIncidents: totalResolved,
    resolvedUser: resUser,
    resolvedAlert: resAlert,
    criticalSeverity: inflow[0],
    highSeverity: inflow[1],
    mediumSeverity: inflow[2],
    lowSeverity: inflow[3],
    resolutionRate: total ? (totalResolved / total) * 100 : null,
    changeCausedFailures: change,
    mttrSev1: mttr(0),
    mttrSev2: mttr(1),
    mttrSev3: mttr(2),
    mttrSev4: mttr(3),
    mttrHours: totalResolved ? hours.reduce((a, b) => a + b, 0) / totalResolved : null,
  };
}

export const HELIX_KEYS = [
  'inflowIncidents', 'inflowUser', 'inflowAlert', 'resolvedIncidents', 'resolvedUser', 'resolvedAlert', 'lowSeverity', 'mediumSeverity',
  'highSeverity', 'criticalSeverity', 'resolutionRate', 'changeCausedFailures', 'mttrSev1', 'mttrSev2', 'mttrSev3', 'mttrSev4', 'mttrHours',
  'techMttrHours', 'majorIncidents', 'backlog',
];

export const HELIX_SEVERITIES = ['Critical', 'High', 'Medium', 'Low'];

const meanOf = (values) => {
  const v = values.filter((x) => x !== null && x !== undefined);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

/** Incident-level Helix stats (helix_incidents rows): major incident count and mean supplier (tech) hours to restore. */
function incidentStats(rows) {
  if (!rows.length) return { majorIncidents: null, techMttrHours: null };
  return { majorIncidents: rows.reduce((a, r) => a + r.major, 0), techMttrHours: meanOf(rows.map((r) => r.tech_hours)) };
}

/** Groups incidents by keyOf and reports inflow, resolved, open, major and business/tech MTTR per group (largest inflow first). */
function incidentBreakdown(rows, keyOf) {
  const groups = new Map();
  for (const r of rows) {
    const k = keyOf(r);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  return [...groups]
    .map(([name, list]) => {
      const resolved = list.filter((r) => r.resolved_at !== null);
      return {
        name,
        inflow: list.length,
        resolved: resolved.length,
        open: list.length - resolved.length,
        major: list.reduce((a, r) => a + r.major, 0),
        mttrHours: meanOf(resolved.map((r) => r.business_hours)),
        techMttrHours: meanOf(resolved.map((r) => r.tech_hours)),
      };
    })
    .sort((a, b) => b.inflow - a.inflow || String(a.name).localeCompare(String(b.name)));
}

export const SECURITY_TOOLS = [
  { key: 'snyk', name: 'Snyk', description: 'Open-source dependency and container vulnerabilities (SCA)' },
  { key: 'semgrep', name: 'Semgrep', description: 'Static analysis of first-party code (SAST)' },
  { key: 'ghas', name: 'GHAS', description: 'GitHub Advanced Security: code scanning, secret scanning and Dependabot' },
];
/** Vulnerability SLA age buckets in days: [within target, warning]; anything older is a breach. */
const SLA_DAYS = { critical: [3, 7], high: [10, 15] };
const dayNum = (iso) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;

/**
 * Vulnerability SLA stats for findings, evaluated at `end`. Findings raised in [start, end] are bucketed by age
 * (days to fix, or days open so far); open findings raised before `start` are the previous-period backlog when
 * raised on/after `prevStart`, otherwise the older backlog. Returns null when there are no findings at all.
 */
function securityStats(rows, start, end, prevStart) {
  if (!rows.length) return null;
  const s = {
    openCritical: 0, openHigh: 0, criticalRaised: 0, critical0to3: 0, critical4to7: 0, criticalOver7: 0, criticalPrevBacklog: 0, criticalOldBacklog: 0,
    highRaised: 0, high0to10: 0, high11to15: 0, highOver15: 0, highPrevBacklog: 0, highOldBacklog: 0,
  };
  let fixed = 0, fixDays = 0;
  for (const r of rows) {
    if (r.opened_on > end) continue;
    const open = !r.fixed_on || r.fixed_on > end;
    const crit = r.severity === 'critical';
    if (open) s[crit ? 'openCritical' : 'openHigh']++;
    if (r.opened_on >= start) {
      const age = dayNum(open ? end : r.fixed_on) - dayNum(r.opened_on);
      const [target, warn] = SLA_DAYS[r.severity];
      const bucket = age <= target ? 0 : age <= warn ? 1 : 2;
      s[crit ? 'criticalRaised' : 'highRaised']++;
      s[(crit ? ['critical0to3', 'critical4to7', 'criticalOver7'] : ['high0to10', 'high11to15', 'highOver15'])[bucket]]++;
      if (!open) {
        fixed++;
        fixDays += age;
      }
    } else if (open) {
      s[`${crit ? 'critical' : 'high'}${r.opened_on >= prevStart ? 'Prev' : 'Old'}Backlog`]++;
    }
  }
  const raised = s.criticalRaised + s.highRaised;
  return {
    ...s,
    slaCompliance: raised ? ((s.critical0to3 + s.high0to10) / raised) * 100 : null,
    slaBreaches: s.criticalOver7 + s.highOver15,
    backlog: s.criticalPrevBacklog + s.criticalOldBacklog + s.highPrevBacklog + s.highOldBacklog,
    meanDaysToFix: fixed ? fixDays / fixed : null,
  };
}

export const SECURITY_KEYS = [
  'openCritical', 'openHigh', 'criticalRaised', 'critical0to3', 'critical4to7', 'criticalOver7', 'criticalPrevBacklog', 'criticalOldBacklog',
  'highRaised', 'high0to10', 'high11to15', 'highOver15', 'highPrevBacklog', 'highOldBacklog', 'slaCompliance', 'slaBreaches', 'backlog', 'meanDaysToFix',
];

function sprintAggregate(sprints) {
  if (!sprints.length) return null;
  let committed = 0, added = 0, completed = 0, carried = 0;
  for (const s of sprints) {
    committed += s.committed_points;
    added += s.added_points;
    completed += s.completed_points;
    carried += s.carried_over_points;
  }
  return {
    committed,
    added,
    completed,
    carriedOver: carried,
    sayDo: committed ? (completed / committed) * 100 : null,
    scopeCreep: committed ? (added / committed) * 100 : null,
    carryOverPct: committed + added ? (carried / (committed + added)) * 100 : null,
  };
}

export function createService(db) {
  const teams = db
    .prepare('SELECT id, name, group_name AS "group", manager, headcount, jira_project AS jiraProject FROM teams ORDER BY group_name, name')
    .all()
    .map((t) => ({ ...t }));
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const allWeeks = db.prepare('SELECT DISTINCT week_start AS w FROM weekly_metrics ORDER BY w').all().map((r) => r.w);
  const drivers = db
    .prepare('SELECT key, name, category, description, p50, p75, p90 FROM drivers ORDER BY sort_order')
    .all()
    .map((d) => ({ ...d }));
  const coreDrivers = drivers.filter((d) => d.category !== 'Outcome');
  const outcomeDrivers = drivers.filter((d) => d.category === 'Outcome');
  const snapshots = db
    .prepare('SELECT id, name, closed_at AS closedAt, participation_rate AS participationRate FROM snapshots ORDER BY closed_at')
    .all()
    .map((s) => ({ ...s }));
  const benchDxi = {
    p50: mean(coreDrivers.map((d) => d.p50)),
    p75: mean(coreDrivers.map((d) => d.p75)),
    p90: mean(coreDrivers.map((d) => d.p90)),
  };
  const sourceRow = db.prepare('SELECT kind, synced_at AS syncedAt FROM data_source WHERE id = 1').get();
  const source = { kind: sourceRow?.kind ?? 'sample', syncedAt: sourceRow?.syncedAt ?? null };

  const scoreStmt = db.prepare(`SELECT ss.team_id AS teamId, ss.driver_key AS driverKey, ss.score, t.headcount
    FROM snapshot_scores ss JOIN teams t ON t.id = ss.team_id WHERE ss.snapshot_id = ?`);
  const weeklyAll = db.prepare('SELECT * FROM weekly_metrics WHERE week_start BETWEEN ? AND ?');
  const TEAMS_IN = 'team_id IN (SELECT value FROM json_each(?))';
  const weeklyTeam = db.prepare(`SELECT * FROM weekly_metrics WHERE week_start BETWEEN ? AND ? AND ${TEAMS_IN}`);
  const aiSavedAll = db.prepare('SELECT COALESCE(SUM(time_saved_hours), 0) AS h FROM ai_usage WHERE week_start BETWEEN ? AND ?');
  const aiSavedTeam = db.prepare(`SELECT COALESCE(SUM(time_saved_hours), 0) AS h FROM ai_usage WHERE week_start BETWEEN ? AND ? AND ${TEAMS_IN}`);
  const aiByToolAll = db.prepare(`SELECT week_start AS week, tool, SUM(active_users) AS users, SUM(accepted_suggestions) AS accepted,
    SUM(time_saved_hours) AS saved FROM ai_usage WHERE week_start BETWEEN ? AND ? GROUP BY week_start, tool ORDER BY week_start`);
  const aiByToolTeam = db.prepare(`SELECT week_start AS week, tool, SUM(active_users) AS users, SUM(accepted_suggestions) AS accepted,
    SUM(time_saved_hours) AS saved FROM ai_usage WHERE week_start BETWEEN ? AND ? AND ${TEAMS_IN} GROUP BY week_start, tool ORDER BY week_start`);
  const commentStmt = db.prepare(`SELECT c.id, c.driver_key AS driverKey, c.sentiment, c.body, t.id AS teamId, t.name AS teamName
    FROM comments c JOIN teams t ON t.id = c.team_id WHERE c.snapshot_id = ? ORDER BY c.id`);

  /**
   * Resolves the current and comparison windows. `range` is either a number of trailing data weeks,
   * or { from, to } ISO dates selecting every week that starts within the range. The comparison window
   * is the same number of weeks immediately before the current one.
   */
  function windows(range) {
    if (typeof range === 'number') return { cur: allWeeks.slice(-range), prev: allWeeks.slice(-2 * range, -range) };
    const startIdx = allWeeks.findIndex((w) => w >= range.from);
    const cur = startIdx === -1 ? [] : allWeeks.slice(startIdx).filter((w) => w <= range.to);
    const prev = cur.length ? allWeeks.slice(Math.max(0, startIdx - cur.length), startIdx) : [];
    return { cur, prev };
  }

  const rangeQuery = (table) => ({
    all: db.prepare(`SELECT * FROM ${table} WHERE week_start BETWEEN ? AND ?`),
    team: db.prepare(`SELECT * FROM ${table} WHERE week_start BETWEEN ? AND ? AND ${TEAMS_IN}`),
  });
  const gitQ = rangeQuery('git_weekly');
  const jiraQ = rangeQuery('jira_weekly');
  const sonarQ = rangeQuery('sonar_weekly');
  const helixQ = rangeQuery('helix_weekly');
  const INCIDENT_SQL = 'SELECT * FROM helix_incidents WHERE submitted_at >= ? AND submitted_at < ?';
  const incidentQ = { all: db.prepare(INCIDENT_SQL), team: db.prepare(`${INCIDENT_SQL} AND ${TEAMS_IN}`) };
  // Incidents raised before `to` that were still open at `from` (or later): enough to evaluate the backlog at any point in [from, to].
  const OPEN_SQL = 'SELECT team_id, repo_id, submitted_at, resolved_at FROM helix_incidents WHERE submitted_at < ? AND (resolved_at IS NULL OR resolved_at >= ?)';
  const openQ = { all: db.prepare(OPEN_SQL), team: db.prepare(`${OPEN_SQL} AND ${TEAMS_IN}`) };
  const SECURITY_SQL = 'SELECT repo_id, team_id, tool, severity, opened_on, fixed_on FROM security_findings WHERE opened_on <= ? AND (fixed_on IS NULL OR fixed_on >= ?)';
  const securityAll = db.prepare(SECURITY_SQL);
  const securityTeam = db.prepare(`${SECURITY_SQL} AND ${TEAMS_IN}`);
  const sprintAll = db.prepare('SELECT * FROM jira_sprints WHERE start_date >= ? AND end_date <= ? ORDER BY start_date');
  const sprintTeam = db.prepare(`SELECT * FROM jira_sprints WHERE start_date >= ? AND end_date <= ? AND ${TEAMS_IN} ORDER BY start_date`);
  const repositories = db
    .prepare('SELECT r.id, r.name, r.language, r.team_id AS teamId, t.name AS teamName FROM repositories r JOIN teams t ON t.id = r.team_id')
    .all()
    .map((r) => ({ ...r }));

  const teamsJson = (teamIds) => {
    const ids = scope(teamIds);
    return ids && JSON.stringify(ids);
  };
  const teamsIn = (teamIds) => {
    const ids = scope(teamIds);
    return ids ? teams.filter((t) => ids.includes(t.id)) : teams;
  };

  function rangeRows(q, weeks, teamIds) {
    if (!weeks.length) return [];
    const ids = teamsJson(teamIds);
    return ids ? q.team.all(weeks[0], weeks.at(-1), ids) : q.all.all(weeks[0], weeks.at(-1));
  }

  const addDays = (iso, days) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

  function sprintRows(weeks, teamIds) {
    if (!weeks.length) return [];
    const end = addDays(weeks.at(-1), 6);
    const ids = teamsJson(teamIds);
    return ids ? sprintTeam.all(weeks[0], end, ids) : sprintAll.all(weeks[0], end);
  }

  const engineerWeeks = (weeks, teamId) => aggregate(weeklyRows(weeks, teamId), weeks.length)?.engineerWeeks ?? 0;
  const period = (cur) => ({ weeks: cur.length, start: cur[0] ?? null, end: cur.at(-1) ?? null });
  const metricSet = (keys, a, b, series) =>
    Object.fromEntries(
      keys.map((k) => [
        k,
        { value: a?.[k] ?? null, previous: b?.[k] ?? null, ...(series ? { series: series.map((s) => ({ week: s.week, value: s[k] ?? null })) } : {}) },
      ]),
    );

  function weeklyRows(weeks, teamIds) {
    if (!weeks.length) return [];
    const ids = teamsJson(teamIds);
    return ids ? weeklyTeam.all(weeks[0], weeks.at(-1), ids) : weeklyAll.all(weeks[0], weeks.at(-1));
  }

  function aiSaved(weeks, teamIds) {
    if (!weeks.length) return 0;
    const ids = teamsJson(teamIds);
    return (ids ? aiSavedTeam.get(weeks[0], weeks.at(-1), ids) : aiSavedAll.get(weeks[0], weeks.at(-1))).h;
  }

  function driverScores(snapshotId, teamIds) {
    if (snapshotId == null) return null;
    const ids = scope(teamIds);
    const rows = scoreStmt.all(snapshotId).filter((r) => inScope(ids, r.teamId));
    if (!rows.length) return null;
    const acc = {};
    for (const r of rows) {
      acc[r.driverKey] ??= { sum: 0, w: 0 };
      acc[r.driverKey].sum += r.score * r.headcount;
      acc[r.driverKey].w += r.headcount;
    }
    return Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, v.sum / v.w]));
  }

  const dxiOf = (scores) => (scores ? mean(coreDrivers.map((d) => scores[d.key])) : null);

  function snapshotPair(snapshotId) {
    const idx = snapshotId == null ? snapshots.length - 1 : snapshots.findIndex((s) => s.id === snapshotId);
    return { current: snapshots[idx] ?? null, previous: idx > 0 ? snapshots[idx - 1] : null };
  }

  const headcountOf = (teamIds) => teamsIn(teamIds).reduce((a, t) => a + t.headcount, 0);

  function meta() {
    return {
      teams,
      groups: [...new Set(teams.map((t) => t.group))],
      snapshots,
      drivers,
      weeks: { first: allWeeks[0] ?? null, last: allWeeks.at(-1) ?? null, count: allWeeks.length },
      source,
    };
  }

  function overview(weeks, teamId = null) {
    const { cur, prev } = windows(weeks);
    const curRows = weeklyRows(cur, teamId);
    const a = aggregate(curRows, cur.length) ?? {};
    const b = aggregate(weeklyRows(prev, teamId), prev.length) ?? {};
    const series = weeklySeries(curRows);
    const { current, previous } = snapshotPair();
    const s1 = driverScores(current?.id, teamId);
    const s0 = driverScores(previous?.id, teamId);

    const m = (key) => ({
      value: a[key] ?? null,
      previous: b[key] ?? null,
      series: series.map((r) => ({ week: r.week, value: r[key] })),
    });
    const survey = (key) => ({ value: s1?.[key] ?? null, previous: s0?.[key] ?? null });
    const aiCur = aiSaved(cur, teamId);
    const aiPrev = aiSaved(prev, teamId);

    return {
      period: { weeks: cur.length, start: cur[0] ?? null, end: cur.at(-1) ?? null },
      snapshot: current,
      metrics: {
        prsPerEngineer: m('prsPerEngineer'),
        leadTimeHours: m('leadTimeHours'),
        deploysPerWeek: m('deploysPerWeek'),
        changeFailureRate: m('changeFailureRate'),
        recoveryHours: m('recoveryHours'),
        newCapabilityPct: m('newCapabilityPct'),
        aiAdoption: m('aiAdoption'),
        aiHoursSavedPerDev: {
          value: a.engineerWeeks ? aiCur / a.engineerWeeks : null,
          previous: b.engineerWeeks ? aiPrev / b.engineerWeeks : null,
        },
        dxi: { value: dxiOf(s1), previous: dxiOf(s0) },
        easeOfDelivery: survey('ease_of_delivery'),
        perceivedRate: survey('perceived_rate'),
        perceivedQuality: survey('perceived_quality'),
        participation: {
          value: current ? current.participationRate * 100 : null,
          previous: previous ? previous.participationRate * 100 : null,
        },
      },
      throughput: series.map((r) => ({
        week: r.week,
        prsMerged: r.prsMerged,
        prsPerEngineer: r.prsPerEngineer,
        deployments: r.deployments,
      })),
      dxiTrend: snapshots.map((s) => ({
        snapshot: s.name,
        closedAt: s.closedAt,
        dxi: dxiOf(driverScores(s.id, teamId)),
        ...benchDxi,
      })),
      opportunities: s1
        ? coreDrivers
            .map((d) => ({ ...d, score: s1[d.key], previous: s0?.[d.key] ?? null, gap: s1[d.key] - d.p75 }))
            .sort((x, y) => x.gap - y.gap)
            .slice(0, 5)
        : [],
    };
  }

  const TEAM_METRICS = ['prsPerEngineer', 'leadTimeHours', 'deploysPerWeek', 'changeFailureRate', 'recoveryHours', 'newCapabilityPct', 'aiAdoption'];

  function teamComparison(weeks, teamIds = null) {
    const { cur, prev } = windows(weeks);
    const { current, previous } = snapshotPair();
    return teamsIn(teamIds).map((t) => {
      const a = aggregate(weeklyRows(cur, t.id), cur.length) ?? {};
      const b = aggregate(weeklyRows(prev, t.id), prev.length) ?? {};
      const metrics = Object.fromEntries(TEAM_METRICS.map((k) => [k, { value: a[k] ?? null, previous: b[k] ?? null }]));
      metrics.dxi = { value: dxiOf(driverScores(current?.id, t.id)), previous: dxiOf(driverScores(previous?.id, t.id)) };
      return { ...t, metrics };
    });
  }

  function dxiReport(snapshotId, teamId = null) {
    const { current, previous } = snapshotPair(snapshotId);
    if (!current) return null;
    const s1 = driverScores(current.id, teamId) ?? {};
    const s0 = driverScores(previous?.id, teamId);
    const dxi = dxiOf(s1);
    const engineers = headcountOf(teamId);
    const commentCounts = {};
    const ids = scope(teamId);
    for (const c of commentStmt.all(current.id)) {
      if (inScope(ids, c.teamId)) commentCounts[c.driverKey] = (commentCounts[c.driverKey] ?? 0) + 1;
    }
    const withScores = (d) => ({ ...d, score: s1[d.key] ?? null, previous: s0?.[d.key] ?? null, comments: commentCounts[d.key] ?? 0 });

    return {
      snapshot: current,
      previousSnapshot: previous,
      dxi: { value: dxi, previous: dxiOf(s0), ...benchDxi },
      participation: { value: current.participationRate * 100, previous: previous ? previous.participationRate * 100 : null },
      drivers: coreDrivers.map(withScores),
      outcomes: outcomeDrivers.map(withScores),
      heatmap: teamsIn(teamId).map((t) => {
        const s = driverScores(current.id, t.id) ?? {};
        return { id: t.id, name: t.name, group: t.group, dxi: dxiOf(s), scores: s };
      }),
      timeSavings: {
        engineers,
        minutesPerPoint: DXI_MINUTES_PER_POINT,
        hoursPerWeekPerPoint: (engineers * DXI_MINUTES_PER_POINT) / 60,
        targetDxi: benchDxi.p75,
        hoursPerWeekAtTarget: dxi == null ? null : (Math.max(0, benchDxi.p75 - dxi) * engineers * DXI_MINUTES_PER_POINT) / 60,
      },
    };
  }

  function comments(snapshotId, { driver, teamId } = {}) {
    const ids = scope(teamId);
    return commentStmt
      .all(snapshotId)
      .filter((c) => (!driver || c.driverKey === driver) && inScope(ids, c.teamId))
      .map((c) => ({ ...c }));
  }

  function dora(weeks, teamId = null) {
    const { cur, prev } = windows(weeks);
    const nTeams = teamsIn(teamId).length;
    const curRows = weeklyRows(cur, teamId);
    const a = aggregate(curRows, cur.length) ?? {};
    const b = aggregate(weeklyRows(prev, teamId), prev.length) ?? {};
    const series = weeklySeries(curRows);
    const perDay = (agg) => (agg.deploysPerWeek == null ? null : agg.deploysPerWeek / nTeams / 7);

    const metric = (key, value, previous, seriesFn) => ({
      value,
      previous,
      tier: doraTier(key, value),
      series: series.map((r) => ({ week: r.week, value: seriesFn(r) })),
    });

    return {
      period: { weeks: cur.length, start: cur[0] ?? null, end: cur.at(-1) ?? null },
      metrics: {
        deploymentFrequency: metric('deploymentFrequency', perDay(a), perDay(b), (r) => r.deployments / nTeams / 7),
        leadTimeHours: metric('leadTimeHours', a.leadTimeHours ?? null, b.leadTimeHours ?? null, (r) => r.leadTimeHours),
        changeFailureRate: metric('changeFailureRate', a.changeFailureRate ?? null, b.changeFailureRate ?? null, (r) => r.changeFailureRate),
        recoveryHours: metric('recoveryHours', a.recoveryHours ?? null, b.recoveryHours ?? null, (r) => r.recoveryHours),
      },
      teams: teamsIn(teamId).map((t) => {
        const ta = aggregate(weeklyRows(cur, t.id), cur.length) ?? {};
        const values = {
          deploymentFrequency: ta.deploysPerWeek == null ? null : ta.deploysPerWeek / 7,
          leadTimeHours: ta.leadTimeHours ?? null,
          changeFailureRate: ta.changeFailureRate ?? null,
          recoveryHours: ta.recoveryHours ?? null,
        };
        const tiers = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, doraTier(k, v)]));
        return { id: t.id, name: t.name, group: t.group, values, tiers };
      }),
    };
  }

  function ai(weeks, teamId = null) {
    const { cur, prev } = windows(weeks);
    const a = aggregate(weeklyRows(cur, teamId), cur.length) ?? {};
    const b = aggregate(weeklyRows(prev, teamId), prev.length) ?? {};
    const ids = teamsJson(teamId);
    const rows = cur.length ? (ids ? aiByToolTeam.all(cur[0], cur.at(-1), ids) : aiByToolAll.all(cur[0], cur.at(-1))) : [];

    const toolNames = [...new Set(rows.map((r) => r.tool))];
    const byWeek = new Map(cur.map((w) => [w, { week: w }]));
    const toolTotals = new Map();
    for (const r of rows) {
      byWeek.get(r.week)[r.tool] = r.users;
      const t = toolTotals.get(r.tool) ?? { tool: r.tool, userWeeks: 0, accepted: 0, saved: 0 };
      t.userWeeks += r.users;
      t.accepted += r.accepted;
      t.saved += r.saved;
      toolTotals.set(r.tool, t);
    }
    const savedCur = aiSaved(cur, teamId);
    const savedPrev = aiSaved(prev, teamId);
    const userWeeksCur = a.aiActiveUsers != null ? a.aiActiveUsers * cur.length : 0;
    const userWeeksPrev = b.aiActiveUsers != null ? b.aiActiveUsers * prev.length : 0;

    return {
      period: { weeks: cur.length, start: cur[0] ?? null, end: cur.at(-1) ?? null },
      tools: toolNames,
      metrics: {
        adoption: { value: a.aiAdoption ?? null, previous: b.aiAdoption ?? null },
        weeklyActiveUsers: { value: a.aiActiveUsers ?? null, previous: b.aiActiveUsers ?? null },
        timeSavedHours: { value: savedCur, previous: prev.length ? savedPrev : null },
        hoursPerUserPerWeek: {
          value: userWeeksCur ? savedCur / userWeeksCur : null,
          previous: userWeeksPrev ? savedPrev / userWeeksPrev : null,
        },
      },
      usageByWeek: [...byWeek.values()],
      toolSummary: [...toolTotals.values()]
        .map((t) => ({
          tool: t.tool,
          weeklyActiveUsers: t.userWeeks / cur.length,
          acceptedSuggestions: t.accepted,
          timeSavedHours: t.saved,
          hoursPerUserPerWeek: t.userWeeks ? t.saved / t.userWeeks : 0,
        }))
        .sort((x, y) => y.weeklyActiveUsers - x.weeklyActiveUsers),
      teams: teamsIn(teamId).map((t) => {
        const ta = aggregate(weeklyRows(cur, t.id), cur.length) ?? {};
        const saved = aiSaved(cur, t.id);
        return {
          id: t.id,
          name: t.name,
          group: t.group,
          adoption: ta.aiAdoption ?? null,
          weeklyActiveUsers: ta.aiActiveUsers ?? null,
          prsPerEngineer: ta.prsPerEngineer ?? null,
          hoursSavedPerDev: ta.engineerWeeks ? saved / ta.engineerWeeks : null,
        };
      }),
    };
  }

  function git(weeks, teamId = null) {
    const { cur, prev } = windows(weeks);
    const curRows = rangeRows(gitQ, cur, teamId);
    const a = gitAggregate(curRows, cur.length, engineerWeeks(cur, teamId));
    const b = gitAggregate(rangeRows(gitQ, prev, teamId), prev.length, engineerWeeks(prev, teamId));
    const engByWeek = new Map();
    for (const r of weeklyRows(cur, teamId)) engByWeek.set(r.week_start, (engByWeek.get(r.week_start) ?? 0) + r.engineers);
    const series = groupByWeek(curRows).map(([week, rows]) => ({ week, ...gitAggregate(rows, 1, engByWeek.get(week)) }));

    const byRepo = new Map();
    for (const r of curRows) {
      if (!byRepo.has(r.repo_id)) byRepo.set(r.repo_id, []);
      byRepo.get(r.repo_id).push(r);
    }

    return {
      period: period(cur),
      metrics: metricSet(
        ['cycleTimeHours', 'codingHours', 'pickupHours', 'reviewHours', 'deployHours', 'avgPrSize', 'prsPerWeek', 'commitsPerWeek', 'prThroughput', 'reviewsPerPr', 'reviewCommentsPerPr'],
        a,
        b,
        series,
      ),
      cycleBreakdown: series.map((s) => ({ week: s.week, coding: s.codingHours, pickup: s.pickupHours, review: s.reviewHours, deploy: s.deployHours })),
      activity: series.map((s) => ({ week: s.week, commits: s.commits, prsOpened: s.prsOpened, prsMerged: s.prsMerged })),
      repos: repositories
        .filter((r) => byRepo.has(r.id))
        .map((r) => ({ ...r, ...gitAggregate(byRepo.get(r.id), cur.length, 0) }))
        .sort((x, y) => y.prsMerged - x.prsMerged),
      teams: teamsIn(teamId).map((t) => ({
        id: t.id,
        name: t.name,
        group: t.group,
        ...gitAggregate(curRows.filter((r) => r.team_id === t.id), cur.length, engineerWeeks(cur, t.id)),
      })),
    };
  }

  function jira(weeks, teamId = null) {
    const { cur, prev } = windows(weeks);
    const curRows = rangeRows(jiraQ, cur, teamId);
    const curSprints = sprintRows(cur, teamId);
    const a = { ...jiraAggregate(curRows, cur.length), ...sprintAggregate(curSprints) };
    const b = { ...jiraAggregate(rangeRows(jiraQ, prev, teamId), prev.length), ...sprintAggregate(sprintRows(prev, teamId)) };
    const series = groupByWeek(curRows).map(([week, rows]) => ({ week, ...jiraAggregate(rows, 1) }));

    const sprintGroups = new Map();
    for (const s of curSprints) {
      if (!sprintGroups.has(s.start_date)) sprintGroups.set(s.start_date, []);
      sprintGroups.get(s.start_date).push(s);
    }

    const sprints = [...sprintGroups.entries()].map(([start, group]) => ({
      name: group.length === 1 ? group[0].name : `Sprint ending ${group[0].end_date}`,
      start,
      end: group[0].end_date,
      ...sprintAggregate(group),
    }));
    const metrics = metricSet(
      ['resolvedPerWeek', 'cycleTimeDays', 'leadTimeDays', 'storyPointsPerWeek', 'wip', 'blockedPct', 'bugRatio', 'sayDo', 'scopeCreep', 'carryOverPct'],
      a,
      b,
      series,
    );
    for (const k of ['sayDo', 'scopeCreep', 'carryOverPct']) metrics[k].series = sprints.map((s) => ({ week: s.start, value: s[k] }));

    return {
      period: period(cur),
      metrics,
      flow: series.map((s) => ({ week: s.week, created: s.issuesCreated, resolved: s.issuesResolved, bugsCreated: s.bugsCreated })),
      issueMix: [
        { type: 'Stories', count: a.stories ?? 0 },
        { type: 'Tasks', count: a.tasks ?? 0 },
        { type: 'Bugs', count: a.bugs ?? 0 },
      ],
      backlogGrowth: a.backlogGrowth ?? null,
      sprints,
      teams: teamsIn(teamId).map((t) => ({
        id: t.id,
        name: t.name,
        group: t.group,
        jiraProject: t.jiraProject,
        ...jiraAggregate(curRows.filter((r) => r.team_id === t.id), cur.length),
        ...sprintAggregate(curSprints.filter((s) => s.team_id === t.id)),
      })),
    };
  }

  /**
   * SonarQube metrics are point-in-time: the value is the state at the last week of the window,
   * compared with the state at the last week of the previous window.
   */
  function sonar(weeks, teamId = null) {
    const { cur, prev } = windows(weeks);
    const curRows = rangeRows(sonarQ, cur, teamId);
    const last = (rows) => {
      const latest = rows.reduce((m, r) => (r.week_start > m ? r.week_start : m), '');
      return rows.filter((r) => r.week_start === latest);
    };
    const curLatest = last(curRows);
    const prevLatest = last(rangeRows(sonarQ, prev, teamId));
    const series = groupByWeek(curRows).map(([week, rows]) => ({ week, ...sonarAggregate(rows) }));
    const prevByRepo = new Map(prevLatest.map((r) => [r.repo_id, r]));
    const repoById = new Map(repositories.map((r) => [r.id, r]));

    return {
      period: period(cur),
      asOf: curLatest[0]?.week_start ?? null,
      metrics: metricSet(SONAR_KEYS, sonarAggregate(curLatest), sonarAggregate(prevLatest), series),
      issues: series.map((s) => ({ week: s.week, bugs: s.bugs, vulnerabilities: s.vulnerabilities, codeSmells: s.codeSmells, securityHotspots: s.securityHotspots })),
      coverage: series.map((s) => ({ week: s.week, coverage: s.coverage, duplications: s.duplications })),
      repos: curLatest
        .filter((r) => repoById.has(r.repo_id))
        .map((r) => {
          const a = sonarAggregate([r]);
          const p = prevByRepo.get(r.repo_id);
          return { ...repoById.get(r.repo_id), ...a, qualityGate: r.quality_gate_passed ? 'passed' : 'failed', previousCoverage: p?.coverage ?? null };
        })
        .sort((x, y) => Number(x.qualityGate === 'passed') - Number(y.qualityGate === 'passed') || x.coverage - y.coverage),
      teams: teamsIn(teamId).map((t) => ({
        id: t.id,
        name: t.name,
        group: t.group,
        ...sonarAggregate(curLatest.filter((r) => r.team_id === t.id)),
      })),
    };
  }

  /**
   * BMC Helix incident metrics are flow totals over the window (compared with the previous window),
   * with weekly series, a per-team calendar-month breakdown, and per-service (repository) totals.
   * Incident-level data (helix_incidents) adds tech MTTR, major incidents, the open backlog at each week end,
   * breakdowns by reported source, severity, assigned group, supplier, business unit and category, a current vs last
   * calendar-month inflow comparison and the most recent incidents (the Incident History report).
   */
  function helix(weeks, teamId = null) {
    const { cur, prev } = windows(weeks);
    const curRows = rangeRows(helixQ, cur, teamId);
    const ids = teamsJson(teamId);
    const ts = (day) => `${day}T00:00:00Z`;
    const run = (q, ...args) => (ids ? q.team.all(...args, ids) : q.all.all(...args));
    const start = cur[0];
    const endDay = cur.length ? addDays(cur.at(-1), 7) : null;
    const curInc = cur.length ? run(incidentQ, ts(start), ts(endDay)) : [];
    const prevInc = prev.length ? run(incidentQ, ts(prev[0]), ts(start)) : [];
    const openRows = cur.length ? run(openQ, ts(endDay), ts(start)) : [];
    const hasIncidents = curInc.length > 0 || openRows.length > 0;
    const openAt = (iso, rows = openRows) => rows.filter((r) => r.submitted_at < iso && (r.resolved_at === null || r.resolved_at >= iso));
    const backlogAt = (iso, rows) => (hasIncidents ? openAt(iso, rows).length : null);
    const incByWeek = new Map();
    for (const r of curInc) {
      if (!incByWeek.has(r.week_start)) incByWeek.set(r.week_start, []);
      incByWeek.get(r.week_start).push(r);
    }

    const series = groupByWeek(curRows).map(([week, rows]) => ({
      week,
      ...helixAggregate(rows),
      ...incidentStats(incByWeek.get(week) ?? []),
      backlog: backlogAt(ts(addDays(week, 7))),
    }));
    const months = [...new Set(cur.map((w) => w.slice(0, 7)))];
    const byRepo = new Map();
    for (const r of curRows) {
      if (!byRepo.has(r.repo_id)) byRepo.set(r.repo_id, []);
      byRepo.get(r.repo_id).push(r);
    }
    const endOpen = cur.length ? openAt(ts(endDay)) : [];
    const repoById = new Map(repositories.map((r) => [r.id, r]));

    // Calendar-month inflow: the month containing the window end (to the window end) vs the whole previous month.
    let inflowMonths = null;
    if (hasIncidents) {
      const cm = addDays(cur.at(-1), 6).slice(0, 7);
      const shift = (ym, by) => {
        const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + by, 1));
        return d.toISOString().slice(0, 7);
      };
      const lm = shift(cm, -1);
      const cmEnd = [ts(endDay), ts(`${shift(cm, 1)}-01`)].sort()[0];
      const current = run(incidentQ, ts(`${cm}-01`), cmEnd).length;
      const last = run(incidentQ, ts(`${lm}-01`), ts(`${cm}-01`)).length;
      inflowMonths = { current: { month: cm, inflow: current }, last: { month: lm, inflow: last }, changePct: last ? ((current - last) / last) * 100 : null };
    }

    return {
      period: period(cur),
      metrics: metricSet(
        HELIX_KEYS,
        curRows.length ? { ...helixAggregate(curRows), ...incidentStats(curInc), backlog: backlogAt(ts(endDay)) } : null,
        prev.length ? { ...helixAggregate(rangeRows(helixQ, prev, teamId)), ...incidentStats(prevInc), backlog: backlogAt(ts(start)) } : null,
        series,
      ),
      flow: series.map((s) => ({ week: s.week, inflowUser: s.inflowUser, inflowAlert: s.inflowAlert, resolved: s.resolvedIncidents, backlog: s.backlog })),
      severity: series.map((s) => ({ week: s.week, critical: s.criticalSeverity, high: s.highSeverity, medium: s.mediumSeverity, low: s.lowSeverity })),
      months,
      inflowMonths,
      bySource: incidentBreakdown(curInc, (r) => r.reported_source).map((g) => ({
        ...g,
        kind: curInc.find((r) => r.reported_source === g.name).user_alert,
      })),
      bySeverity: incidentBreakdown(curInc, (r) => r.severity)
        .map((g) => ({ ...g, severity: g.name, name: HELIX_SEVERITIES[g.name - 1] }))
        .sort((a, b) => a.severity - b.severity),
      byGroup: incidentBreakdown(curInc, (r) => r.assigned_group),
      bySupplier: incidentBreakdown(curInc, (r) => r.supplier),
      byBusinessUnit: incidentBreakdown(curInc, (r) => r.business_unit),
      byCategory: incidentBreakdown(curInc, (r) => r.category),
      incidents: curInc
        .slice()
        .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at) || b.id - a.id)
        .slice(0, 200)
        .map((r) => ({
          number: r.incident_number,
          product: repoById.get(r.repo_id)?.name ?? null,
          teamName: repoById.get(r.repo_id)?.teamName ?? null,
          assignedGroup: r.assigned_group,
          supplier: r.supplier,
          severity: r.severity,
          status: r.status,
          userAlert: r.user_alert,
          source: r.reported_source,
          category: r.category,
          businessUnit: r.business_unit,
          major: r.major === 1,
          changeCaused: r.change_caused === 1,
          submittedAt: r.submitted_at,
          resolvedAt: r.resolved_at,
          businessHours: r.business_hours,
          techHours: r.tech_hours,
        })),
      repos: repositories
        .filter((r) => byRepo.has(r.id))
        .map((r) => ({
          ...r,
          ...helixAggregate(byRepo.get(r.id)),
          ...incidentStats(curInc.filter((i) => i.repo_id === r.id)),
          backlog: hasIncidents ? endOpen.filter((i) => i.repo_id === r.id).length : null,
        }))
        .sort((x, y) => y.inflowIncidents - x.inflowIncidents),
      teams: teamsIn(teamId).map((t) => {
        const rows = curRows.filter((r) => r.team_id === t.id);
        return {
          id: t.id,
          name: t.name,
          group: t.group,
          ...helixAggregate(rows),
          ...(rows.length ? incidentStats(curInc.filter((i) => i.team_id === t.id)) : {}),
          ...(rows.length && hasIncidents ? { backlog: endOpen.filter((i) => i.team_id === t.id).length } : {}),
          monthly: Object.fromEntries(months.map((m) => [m, helixAggregate(rows.filter((r) => r.week_start.startsWith(m)))])),
        };
      }),
    };
  }

  /**
   * Vulnerability SLA for Snyk, Semgrep and GHAS findings, evaluated at the end of the window (compared with the end of
   * the previous window). The backlog boundary is the start of the previous window, so a quarter-long period matches the
   * "Qn backlog / old backlog" columns of the Engineering Office report.
   */
  function security(weeks, teamId = null) {
    const { cur, prev } = windows(weeks);
    if (!cur.length) return { period: period(cur), asOf: null, tools: SECURITY_TOOLS, metrics: metricSet(SECURITY_KEYS, null, null, []), trend: [], repos: [], teams: [] };
    const start = cur[0];
    const end = addDays(cur.at(-1), 6);
    const prevStart = prev[0] ?? start;
    const ppStart = prev.length ? addDays(prev[0], -7 * prev.length) : prevStart;
    const ids = teamsJson(teamId);
    const rows = ids ? securityTeam.all(end, ppStart, ids) : securityAll.all(end, ppStart);

    const current = (list) => securityStats(list, start, end, prevStart);
    const previous = (list) => (prev.length ? securityStats(list, prevStart, addDays(start, -1), ppStart) : null);
    const byTool = (list) => Object.fromEntries(SECURITY_TOOLS.map((t) => [t.key, current(list.filter((r) => r.tool === t.key))]));
    const series = cur.map((w) => ({ week: w, ...securityStats(rows, w, addDays(w, 6), addDays(w, -7)) }));
    const repoIds = new Set(rows.map((r) => r.repo_id));

    return {
      period: period(cur),
      asOf: end,
      tools: SECURITY_TOOLS.map((t) => {
        const list = rows.filter((r) => r.tool === t.key);
        return { ...t, current: current(list), previous: previous(list) };
      }),
      metrics: metricSet(SECURITY_KEYS, current(rows), previous(rows), series),
      trend: cur.map((w) => {
        const weekEnd = addDays(w, 6);
        const open = (r) => r.opened_on <= weekEnd && (!r.fixed_on || r.fixed_on > weekEnd);
        return {
          week: w,
          ...Object.fromEntries(SECURITY_TOOLS.map((t) => [t.key, rows.filter((r) => r.tool === t.key && open(r)).length])),
          critical: rows.filter((r) => r.severity === 'critical' && open(r)).length,
        };
      }),
      repos: repositories
        .filter((r) => repoIds.has(r.id))
        .map((r) => {
          const list = rows.filter((f) => f.repo_id === r.id);
          return { ...r, ...current(list), tools: byTool(list) };
        })
        .sort((x, y) => y.openCritical - x.openCritical || y.openHigh - x.openHigh),
      teams: teamsIn(teamId).map((t) => {
        const list = rows.filter((r) => r.team_id === t.id);
        return { id: t.id, name: t.name, group: t.group, ...current(list), tools: byTool(list) };
      }),
    };
  }

  function teamDetail(teamId, weeks) {
    const team = teamById.get(teamId);
    if (!team) return null;
    return {
      team,
      overview: overview(weeks, teamId),
      dxi: dxiReport(null, teamId),
      git: git(weeks, teamId).metrics,
      jira: jira(weeks, teamId).metrics,
      sonar: sonar(weeks, teamId).metrics,
      helix: helix(weeks, teamId).metrics,
      security: security(weeks, teamId).metrics,
    };
  }

  return {
    hasTeam: (id) => teamById.has(id),
    hasSnapshot: (id) => snapshots.some((s) => s.id === id),
    meta,
    overview,
    teamComparison,
    teamDetail,
    dxiReport,
    comments,
    dora,
    ai,
    git,
    jira,
    sonar,
    helix,
    security,
  };
}
