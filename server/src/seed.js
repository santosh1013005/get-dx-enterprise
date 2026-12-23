import { resetSchema } from './db.js';

// skill shapes a team's baseline performance; trend shapes how fast it improves over the year.
const TEAMS = [
  { name: 'Checkout', group: 'Commerce', manager: 'Aisha Patel', headcount: 14, skill: 1.15, trend: 1.0, jira: 'CHK', repos: [['checkout-web', 'TypeScript'], ['checkout-api', 'Java'], ['basket-service', 'Kotlin']] },
  { name: 'Payments', group: 'Commerce', manager: 'Daniel Okafor', headcount: 11, skill: 1.05, trend: 0.6, jira: 'PAY', repos: [['payments-gateway', 'Java'], ['fraud-engine', 'Python']] },
  { name: 'Search & Discovery', group: 'Commerce', manager: 'Mei Lin', headcount: 9, skill: 0.95, trend: 1.2, jira: 'SRCH', repos: [['search-api', 'Go'], ['product-indexer', 'Python']] },
  { name: 'Mobile App', group: 'Digital Experience', manager: 'Tom Hughes', headcount: 16, skill: 0.85, trend: 0.8, jira: 'MOB', repos: [['mobile-ios', 'Swift'], ['mobile-android', 'Kotlin'], ['mobile-bff', 'TypeScript']] },
  { name: 'Web Platform', group: 'Digital Experience', manager: 'Sofia Rossi', headcount: 12, skill: 1.1, trend: 0.9, jira: 'WEB', repos: [['web-storefront', 'TypeScript'], ['design-system', 'TypeScript']] },
  { name: 'Developer Platform', group: 'Platform', manager: 'Arjun Mehta', headcount: 10, skill: 1.25, trend: 1.1, jira: 'DEVP', repos: [['platform-ci', 'Go'], ['dev-portal', 'TypeScript'], ['terraform-modules', 'HCL']] },
  { name: 'Cloud Infrastructure', group: 'Platform', manager: 'Grace Kim', headcount: 8, skill: 1.0, trend: 0.5, jira: 'CLD', repos: [['k8s-platform', 'Go'], ['observability-stack', 'HCL']] },
  { name: 'Data Engineering', group: 'Data', manager: 'Lucas Martin', headcount: 13, skill: 0.8, trend: 1.3, jira: 'DATA', repos: [['data-pipelines', 'Python'], ['dbt-models', 'SQL'], ['ingestion-service', 'Scala']] },
  { name: 'ML & Personalisation', group: 'Data', manager: 'Hannah Clarke', headcount: 7, skill: 0.9, trend: 0.7, jira: 'ML', repos: [['recommendations-svc', 'Python'], ['feature-store', 'Python']] },
  { name: 'Supply Chain Systems', group: 'Operations', manager: 'Ravi Singh', headcount: 15, skill: 0.7, trend: 0.4, jira: 'SCS', repos: [['warehouse-mgmt', 'Java'], ['inventory-sync', 'C#'], ['legacy-erp-adapter', 'Java']] },
];

export const DRIVERS = [
  ['deep_work', 'Deep work', 'Flow state', 'Ability to get uninterrupted time for focused work.', 60, 70, 77],
  ['requirements_quality', 'Requirements quality', 'Flow state', 'Clarity and stability of requirements before work starts.', 50, 60, 68],
  ['planning', 'Planning', 'Flow state', 'Effectiveness of planning and prioritisation processes.', 55, 64, 71],
  ['cross_team_collaboration', 'Cross-team collaboration', 'Flow state', 'Ease of working with other teams to get things done.', 52, 61, 69],
  ['local_iteration', 'Local iteration speed', 'Feedback loops', 'How quickly developers can validate changes locally.', 58, 68, 76],
  ['build_test', 'Build & test processes', 'Feedback loops', 'Speed and reliability of CI builds and automated tests.', 55, 66, 74],
  ['code_review', 'Code review', 'Feedback loops', 'Turnaround time and quality of code reviews.', 64, 73, 80],
  ['ease_of_release', 'Ease of release', 'Feedback loops', 'How easy and safe it is to ship changes to production.', 61, 72, 80],
  ['incident_response', 'Incident response', 'Feedback loops', 'Effectiveness of on-call and incident processes.', 63, 72, 79],
  ['codebase_experience', 'Codebase experience', 'Cognitive load', 'Ease of understanding and modifying the codebase.', 52, 62, 70],
  ['documentation', 'Documentation', 'Cognitive load', 'Availability and quality of internal documentation.', 42, 53, 62],
  ['change_confidence', 'Change confidence', 'Cognitive load', 'Confidence that changes will not break production.', 59, 69, 77],
  ['production_debugging', 'Production debugging', 'Cognitive load', 'Ease of diagnosing issues in production.', 54, 64, 72],
  ['learning_culture', 'Learning culture', 'Cognitive load', 'Opportunities to learn and share knowledge.', 62, 71, 78],
  ['ease_of_delivery', 'Ease of delivery', 'Outcome', 'Overall ease of delivering software.', 66, 74, 80],
  ['perceived_rate', 'Perceived rate of delivery', 'Outcome', 'How developers rate their team’s speed of delivery.', 62, 71, 78],
  ['perceived_quality', 'Perceived software quality', 'Outcome', 'How developers rate the quality of their software.', 60, 69, 76],
];

const COMMENTS = {
  deep_work: [
    ['negative', 'Too many recurring meetings fragment the day; I rarely get more than an hour of focus time.'],
    ['negative', 'Slack interruptions and ad-hoc requests make it hard to stay in flow.'],
    ['positive', 'No-meeting Wednesdays have made a real difference to my focus.'],
  ],
  requirements_quality: [
    ['negative', 'Requirements often change mid-sprint, which leads to rework.'],
    ['negative', 'Tickets lack acceptance criteria so we spend days clarifying scope.'],
    ['positive', 'Product and engineering refine stories together now, much clearer.'],
  ],
  planning: [
    ['negative', 'Priorities shift every week and it is hard to know what matters most.'],
    ['negative', 'Quarterly planning feels disconnected from what we actually deliver.'],
    ['positive', 'Our roadmap is well understood and realistic.'],
  ],
  cross_team_collaboration: [
    ['negative', 'Waiting on other teams for API changes blocks us for weeks.'],
    ['negative', 'Ownership of shared services is unclear, so issues bounce between teams.'],
    ['positive', 'The platform team is very responsive to our requests.'],
  ],
  local_iteration: [
    ['negative', 'Local environment setup takes days and breaks frequently.'],
    ['negative', 'Hot reload is slow, so every small change takes minutes to verify.'],
    ['positive', 'Dev containers made onboarding and local testing much easier.'],
  ],
  build_test: [
    ['negative', 'CI pipelines take over 40 minutes and flaky tests require constant reruns.'],
    ['negative', 'Integration tests fail randomly which erodes trust in the suite.'],
    ['positive', 'Build caching cut our pipeline time in half.'],
  ],
  code_review: [
    ['negative', 'PRs sit for days waiting for review from a small set of approvers.'],
    ['negative', 'Large PRs get rubber-stamped rather than properly reviewed.'],
    ['positive', 'Reviews are quick and constructive on our team.'],
  ],
  ease_of_release: [
    ['negative', 'Releases need manual approvals and change tickets, which slows everything down.'],
    ['negative', 'Deploying requires coordinating with multiple teams.'],
    ['positive', 'Feature flags let us ship safely multiple times a day.'],
  ],
  incident_response: [
    ['negative', 'On-call is noisy with alerts that are not actionable.'],
    ['negative', 'Runbooks are outdated so incidents take longer to resolve.'],
    ['positive', 'Post-incident reviews are blameless and lead to real improvements.'],
  ],
  codebase_experience: [
    ['negative', 'The legacy monolith is hard to navigate and change safely.'],
    ['negative', 'Inconsistent patterns across services increase cognitive load.'],
    ['positive', 'Recent refactoring made the core modules much easier to work with.'],
  ],
  documentation: [
    ['negative', 'Docs are scattered across Confluence, READMEs and Slack threads.'],
    ['negative', 'Most architecture docs are out of date.'],
    ['positive', 'The new developer portal makes it easy to find service docs.'],
  ],
  change_confidence: [
    ['negative', 'Low test coverage means every deploy feels risky.'],
    ['negative', 'We lack good staging environments that mirror production.'],
    ['positive', 'Canary releases give us confidence our changes are safe.'],
  ],
  production_debugging: [
    ['negative', 'Logs and traces are hard to correlate across services.'],
    ['negative', 'Limited production access makes debugging slow.'],
    ['positive', 'Distributed tracing has made root-cause analysis much faster.'],
  ],
  learning_culture: [
    ['negative', 'There is no time set aside for learning or tech talks.'],
    ['negative', 'Knowledge is siloed in a few senior engineers.'],
    ['positive', 'Guild sessions and lunch-and-learns are great for knowledge sharing.'],
  ],
};

const AI_TOOLS = [
  { name: 'GitHub Copilot', share: () => 0.85, hoursPerUser: 2.4, acceptedPerUser: 140 },
  { name: 'Cursor', share: (p) => Math.max(0, p - 0.35) * 0.6, hoursPerUser: 3.1, acceptedPerUser: 180 },
  { name: 'ChatGPT Enterprise', share: () => 0.45, hoursPerUser: 1.2, acceptedPerUser: 0 },
  { name: 'Claude Code', share: (p) => Math.max(0, p - 0.65) * 1.2, hoursPerUser: 3.8, acceptedPerUser: 220 },
];

function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round1 = (v) => Math.round(v * 10) / 10;
const isoDate = (d) => d.toISOString().slice(0, 10);
const DAY = 86_400_000;

/**
 * Git and Jira activity derived from each team-week's delivery record so that
 * PR counts and lead-time breakdowns reconcile with weekly_metrics.
 */
function seedGitAndJira(db, teams, records, rand) {
  const noise = (amp) => 1 + (rand() * 2 - 1) * amp;
  const jitter = (amp) => (rand() * 2 - 1) * amp;

  const insRepo = db.prepare('INSERT INTO repositories (name, team_id, language) VALUES (?, ?, ?)');
  const insGit = db.prepare(`INSERT INTO git_weekly
    (repo_id, team_id, week_start, commits, prs_opened, prs_merged, lines_added, lines_deleted, large_prs, unreviewed_prs,
     review_comments, reviews, coding_hours, pickup_hours, review_hours, deploy_hours)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const insJira = db.prepare(`INSERT INTO jira_weekly
    (team_id, week_start, issues_created, issues_resolved, stories_resolved, tasks_resolved, bugs_resolved, bugs_created,
     story_points_completed, cycle_time_days, lead_time_days, wip, blocked)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const insSprint = db.prepare(`INSERT INTO jira_sprints
    (team_id, name, start_date, end_date, committed_points, added_points, completed_points, carried_over_points)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);

  const repos = new Map();
  for (const team of teams) {
    const list = team.repos.map(([name, language]) => ({
      id: Number(insRepo.run(name, team.id, language).lastInsertRowid),
      weight: 0.5 + rand(),
    }));
    const total = list.reduce((a, r) => a + r.weight, 0);
    list.forEach((r) => (r.weight /= total));
    repos.set(team.id, list);
  }

  const pointsByTeam = new Map();
  for (const rec of records) {
    const { team, week, p, prs, lead, engineers } = rec;
    const s = team.skill;

    let remaining = prs;
    repos.get(team.id).forEach((repo, ri, list) => {
      const merged = ri === list.length - 1 ? remaining : Math.min(remaining, Math.round(prs * repo.weight * noise(0.15)));
      remaining -= merged;
      const opened = Math.round(merged * (1 + rand() * 0.15));
      const commits = Math.round(merged * (3 + rand() * 2.5)) + (merged === 0 ? Math.round(rand() * 3) : 0);
      const size = clamp((170 / s ** 1.6) * noise(0.3), 30, 1200);
      const lines = merged * size;
      const large = Math.round(merged * clamp((size - 120) / 700 + jitter(0.04), 0.01, 0.7));
      const unreviewed = Math.round(merged * clamp(0.13 - 0.09 * s + jitter(0.03), 0, 0.35));
      const comments = Math.round(merged * (1.5 + 1.8 * s) * noise(0.25));
      const reviews = Math.round((merged - unreviewed) * (1.1 + 0.6 * s) * noise(0.2));
      const parts = [0.38 * noise(0.1), (0.18 + 0.25 * (1.2 - s)) * noise(0.15), (0.22 + 0.1 * (1.2 - s)) * noise(0.15), 0.12 * noise(0.2)];
      const sum = parts.reduce((a, b) => a + b, 0);
      const repoLead = lead * noise(0.15);
      const [coding, pickup, review, deploy] = parts.map((x) => (merged ? round1((repoLead * x) / sum) : 0));
      insGit.run(repo.id, team.id, week, commits, opened, merged, Math.round(lines * 0.68), Math.round(lines * 0.32), large, unreviewed, comments, reviews, coding, pickup, review, deploy);
    });

    const stories = Math.round(prs * 0.32 * noise(0.15));
    const tasks = Math.round(prs * 0.14 * noise(0.2));
    const bugs = Math.round(prs * (0.06 + 0.12 * (1.2 - s)) * noise(0.25));
    const resolved = stories + tasks + bugs;
    const created = Math.round(resolved * (1 + (0.04 - 0.05 * team.trend) + jitter(0.12)));
    const bugsCreated = Math.round(bugs * noise(0.3));
    const points = round1(stories * 3.2 * noise(0.15) + tasks * 1.5 + bugs);
    const cycle = clamp((4.5 / s ** 1.5) * (1 - 0.15 * p * team.trend) * noise(0.2), 0.8, 20);
    const issueLead = cycle * (2.2 + rand() * 0.8);
    const wip = Math.round(engineers * (1.3 + (1 - s) * 1.5) * noise(0.15));
    const blocked = Math.round(wip * clamp(0.08 + (1 - s) * 0.2 + jitter(0.03), 0, 0.5));
    insJira.run(team.id, week, created, resolved, stories, tasks, bugs, bugsCreated, points, round1(cycle), round1(issueLead), wip, blocked);

    if (!pointsByTeam.has(team.id)) pointsByTeam.set(team.id, []);
    pointsByTeam.get(team.id).push({ week, points });
  }

  for (const team of teams) {
    const weeks = pointsByTeam.get(team.id);
    for (let i = 0, n = 1; i + 1 < weeks.length; i += 2, n++) {
      const completed = round1(weeks[i].points + weeks[i + 1].points);
      const sayDo = clamp(0.55 + 0.32 * team.skill + jitter(0.06), 0.55, 1.02);
      const committed = round1(completed / sayDo);
      const added = round1(committed * clamp(0.05 + (1.1 - team.skill) * 0.25 + jitter(0.04), 0, 0.45));
      const carried = round1(Math.max(0, committed + added - completed));
      const end = new Date(Date.parse(`${weeks[i + 1].week}T00:00:00Z`) + 6 * DAY);
      insSprint.run(team.id, `${team.jira} Sprint ${n}`, weeks[i].week, isoDate(end), committed, added, completed, carried);
    }
  }
}

/** SonarQube ratings (1 = A ... 5 = E) from issue density per 1k lines and the technical debt ratio. */
const densityRating = (count, kloc, [b, c, d]) => (count === 0 ? 1 : count / kloc < b ? 2 : count / kloc < c ? 3 : count / kloc < d ? 4 : 5);
const debtRating = (ratio) => (ratio <= 0.05 ? 1 : ratio <= 0.1 ? 2 : ratio <= 0.2 ? 3 : ratio <= 0.5 ? 4 : 5);

/** Weekly SonarQube state per repository; quality follows team skill and improves with team trend. */
function seedSonar(db, teams, weekList, rand) {
  const noise = (amp) => 1 + (rand() * 2 - 1) * amp;
  const jitter = (amp) => (rand() * 2 - 1) * amp;
  const insSonar = db.prepare(`INSERT INTO sonar_weekly
    (repo_id, team_id, week_start, ncloc, bugs, vulnerabilities, code_smells, security_hotspots, security_hotspots_reviewed,
     coverage, duplicated_lines_density, sqale_index, reliability_rating, security_rating, maintainability_rating, quality_gate_passed)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const repoRows = db.prepare('SELECT id, team_id AS teamId FROM repositories ORDER BY id').all();
  const teamById = new Map(teams.map((t) => [t.id, t]));

  for (const repo of repoRows) {
    const team = teamById.get(repo.teamId);
    let ncloc = Math.round(8000 + rand() * 90000);
    const bias = { coverage: jitter(8), dup: jitter(1.5), issues: noise(0.3) };
    weekList.forEach((week, i) => {
      const p = i / Math.max(1, weekList.length - 1);
      const q = team.skill + 0.1 * p * team.trend;
      ncloc = Math.round(ncloc * (1 + 0.002 * noise(1)));
      const kloc = ncloc / 1000;
      const bugs = Math.max(0, Math.round(kloc * clamp(0.25 * (1.35 - q), 0.005, 0.5) * bias.issues * noise(0.08)));
      const vulnerabilities = Math.max(0, Math.round(kloc * clamp(0.08 * (1.35 - q), 0.001, 0.2) * bias.issues * noise(0.1)));
      const codeSmells = Math.round(kloc * clamp(30 * (1.45 - q), 3, 30) * bias.issues * noise(0.05));
      const hotspots = Math.round(kloc * clamp(0.12 * (1.45 - q), 0.01, 0.2) * noise(0.1));
      const reviewed = Math.round(hotspots * clamp(0.25 + 0.55 * (q - 0.6) + jitter(0.05), 0, 1));
      const coverage = round1(clamp(30 + 75 * (q - 0.7) + bias.coverage + jitter(1), 5, 95));
      const duplication = round1(clamp(9 - 10 * (q - 0.7) + bias.dup + jitter(0.3), 0.3, 25));
      const sqale = Math.round(codeSmells * clamp(15 + 45 * (1.3 - q), 8, 60) * noise(0.1) + bugs * 30);
      const reliability = densityRating(bugs, kloc, [0.03, 0.1, 0.25]);
      const security = densityRating(vulnerabilities, kloc, [0.01, 0.03, 0.08]);
      const maintainability = debtRating(sqale / (ncloc * 30));
      const passed = coverage >= 55 && duplication <= 6 && reliability <= 3 && security <= 3 ? 1 : 0;
      insSonar.run(repo.id, repo.teamId, week, ncloc, bugs, vulnerabilities, codeSmells, hotspots, reviewed, coverage, duplication, sqale, reliability, security, maintainability, passed);
    });
  }
}

// Helix severities: index 0 = sev1 (critical) ... 3 = sev4 (low). Base hours to restore for a team of skill 1.
const HELIX_RESTORE_HOURS = [3, 20, 70, 150];
const HELIX_OPEN_SHARE = [0, 0.02, 0.05, 0.12];
// Base hours for the support supplier to restore service (tech MTTR) at team skill 1, per severity.
const HELIX_TECH_HOURS = [4, 0.8, 2.5, 6.5];
// Reported sources (Incident History report) with relative weights, split by alert vs user-raised origin.
const HELIX_ALERT_SOURCES = [['Pagerduty', 266873], ['Netcool', 192750], ['Ignio', 542]];
const HELIX_USER_SOURCES = [['Email', 146188], ['Web', 132984], ['Phone', 105918], ['Self Service', 95627], ['Direct Input', 23521], ['Walk In', 8432], ['Chat Bot', 254]];
const HELIX_SUPPLIERS = [['Tata Consultancy Services', 62], ['EOH', 12], ['Cognizant', 10], ['M&S In-house', 16]];
const HELIX_CATEGORIES = [['App', 76], ['Hardware', 9], ['Others', 15]];
const HELIX_SHARED_GROUPS = ['Platform Operations', 'Network Management', 'Cloud9 Operations', 'Service Desk'];
const HELIX_STORE_GROUPS = ['Stores Hardware Support', 'Store Devices Software'];
// Each team's own Helix support group and the business units its services mostly affect.
const HELIX_TEAM_SUPPORT = {
  Checkout: ['Checkout Support', [['Digital & Online', 6], ['Food', 2], ['Clothing & Home', 2]]],
  Payments: ['Payments Support', [['Digital & Online', 5], ['Retail Stores', 3], ['Corporate', 2]]],
  'Search & Discovery': ['Search Support', [['Digital & Online', 7], ['Clothing & Home', 3]]],
  'Mobile App': ['Mobile App Support', [['Digital & Online', 8], ['Clothing & Home', 2]]],
  'Web Platform': ['Web Platform Support', [['Digital & Online', 8], ['Food', 1], ['Clothing & Home', 1]]],
  'Developer Platform': ['Platform Operations', [['Corporate', 7], ['Digital & Online', 3]]],
  'Cloud Infrastructure': ['Cloud9 Operations', [['Corporate', 5], ['Digital & Online', 3], ['Retail Stores', 2]]],
  'Data Engineering': ['Data Platform Support', [['Corporate', 5], ['Food', 3], ['Clothing & Home', 2]]],
  'ML & Personalisation': ['Data Platform Support', [['Digital & Online', 6], ['Corporate', 4]]],
  'Supply Chain Systems': ['WMS Support', [['Food', 4], ['Retail Stores', 4], ['Clothing & Home', 2]]],
};

/**
 * Weekly BMC Helix incidents per existing repository (service). Incident volume falls with team skill and trend;
 * each failed deployment in weekly_metrics raises one change-caused incident on one of the team's repositories.
 * Resolved counts are cohort-based (incidents raised that week that are now resolved), so resolved <= inflow.
 * Every counted incident is also written to helix_incidents; its extra attributes come from `detail`, a separate random
 * stream, so the weekly aggregates are unaffected. resolved_at is capped at asOfMs (the end of the last seeded week).
 */
function seedHelix(db, teams, records, totalWeeks, rand, detail, asOfMs) {
  const noise = (amp) => 1 + (rand() * 2 - 1) * amp;
  const pick = (list) => {
    let r = detail() * list.reduce((sum, [, w]) => sum + w, 0);
    for (const [v, w] of list) if ((r -= w) < 0) return v;
    return list.at(-1)[0];
  };
  const isoTime = (ms) => new Date(ms).toISOString().slice(0, 19) + 'Z';
  const incidents = [];
  const insHelix = db.prepare(`INSERT INTO helix_weekly
    (repo_id, team_id, week_start, inflow_user, inflow_alert, inflow_sev1, inflow_sev2, inflow_sev3, inflow_sev4,
     resolved_user, resolved_alert, resolved_sev1, resolved_sev2, resolved_sev3, resolved_sev4,
     restore_hours_sev1, restore_hours_sev2, restore_hours_sev3, restore_hours_sev4, change_caused)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const repoRows = db.prepare('SELECT id, team_id AS teamId, language FROM repositories ORDER BY id').all();
  const profiles = new Map();
  for (const team of teams) {
    const list = repoRows
      .filter((r) => r.teamId === team.id)
      .map((r) => ({
        id: r.id,
        rate: (1.5 + rand() * 7) * clamp(1.45 - 0.5 * team.skill, 0.6, 1.2),
        alertShare: clamp((['Go', 'HCL', 'Scala', 'SQL'].includes(r.language) ? 0.55 : 0.25) + (rand() * 2 - 1) * 0.2, 0.05, 0.9),
      }));
    profiles.set(team.id, list);
  }
  const poisson = (lambda) => {
    const l = Math.exp(-lambda);
    let k = 0;
    for (let prod = rand(); prod > l; prod *= rand()) k++;
    return k;
  };

  const weekIndex = new Map();
  for (const rec of records) {
    const { team, week, p, h, failed } = rec;
    const s = team.skill;
    const idx = weekIndex.get(team.id) ?? 0;
    weekIndex.set(team.id, idx + 1);
    const age = totalWeeks - 1 - idx;
    const repos = profiles.get(team.id);
    const changeCaused = new Array(repos.length).fill(0);
    for (let f = 0; f < failed; f++) changeCaused[Math.floor(rand() * repos.length)]++;
    const sevWeights = [clamp(0.012 * (1.4 - s), 0.002, 0.03), clamp(0.12 * (1.4 - s), 0.03, 0.25), 0.62, 0];
    sevWeights[3] = 1 - sevWeights[0] - sevWeights[1] - sevWeights[2];

    repos.forEach((repo, ri) => {
      const base = poisson(repo.rate * (1 - 0.25 * p * team.trend) * (0.7 + 0.3 * h));
      const total = base + changeCaused[ri];
      const inflow = [0, 0, 0, 0];
      const resolved = [0, 0, 0, 0];
      const hours = [0, 0, 0, 0];
      let user = 0, alert = 0, resolvedUser = 0, resolvedAlert = 0;
      for (let n = 0; n < total; n++) {
        const isChange = n >= base;
        let r = rand();
        let sev = 0;
        while (sev < 3 && r >= sevWeights[sev]) r -= sevWeights[sev++];
        if (isChange && sev === 3) sev = 2;
        const isAlert = rand() < repo.alertShare;
        inflow[sev]++;
        if (isAlert) alert++;
        else user++;
        // Recent incidents are more likely to still be open.
        const openChance = HELIX_OPEN_SHARE[sev] * (1.3 - 0.3 * s) + (age < 3 ? [0, 0.1, 0.25, 0.4][sev] * (1 - age / 3) : 0);
        let restore = null;
        if (rand() >= openChance) {
          resolved[sev]++;
          if (isAlert) resolvedAlert++;
          else resolvedUser++;
          restore = clamp((HELIX_RESTORE_HOURS[sev] / s ** 2) * (1 - 0.2 * p * team.trend) * noise(0.6), 0.2, 2000);
          hours[sev] += restore;
        }
        incidents.push(helixIncident({ team, repo, week, sev, isAlert, isChange, restore }));
      }
      insHelix.run(repo.id, team.id, week, user, alert, ...inflow, resolvedUser, resolvedAlert, ...resolved, ...hours.map(round1), changeCaused[ri]);
    });
  }

  function helixIncident({ team, repo, week, sev, isAlert, isChange, restore }) {
    const [ownGroup, units] = HELIX_TEAM_SUPPORT[team.name] ?? [`${team.name} Support`, [['Corporate', 1]]];
    const category = pick(HELIX_CATEGORIES);
    const g = detail();
    const group = category === 'Hardware' ? HELIX_STORE_GROUPS[Math.floor(g * HELIX_STORE_GROUPS.length)]
      : g < 0.72 ? ownGroup : HELIX_SHARED_GROUPS[Math.min(HELIX_SHARED_GROUPS.length - 1, Math.floor(((g - 0.72) / 0.28) * HELIX_SHARED_GROUPS.length))];
    const submittedMs = Date.parse(`${week}T00:00:00Z`) + Math.floor(detail() * 7 * 24 * 60) * 60_000;
    const resolvedMs = restore === null ? null : Math.min(submittedMs + restore * 3_600_000, asOfMs);
    const tech = restore === null ? null : Math.min(restore, (HELIX_TECH_HOURS[sev] / team.skill) * (0.4 + detail() * 1.2));
    const status = resolvedMs === null ? pick([['Assigned', 35], ['In Progress', 45], ['Pending', 20]])
      : asOfMs - resolvedMs > 5 * DAY ? 'Closed' : 'Resolved';
    return {
      repoId: repo.id, teamId: team.id, week, severity: sev + 1,
      userAlert: isAlert ? 'Alert' : 'User',
      source: pick(isAlert ? HELIX_ALERT_SOURCES : HELIX_USER_SOURCES),
      group, supplier: pick(HELIX_SUPPLIERS), category, businessUnit: pick(units),
      major: detail() < [0.35, 0.03, 0, 0][sev] ? 1 : 0,
      changeCaused: isChange ? 1 : 0, status,
      submittedAt: isoTime(submittedMs),
      resolvedAt: resolvedMs === null ? null : isoTime(resolvedMs),
      businessHours: restore === null ? null : Math.round(restore * 100) / 100,
      techHours: tech === null ? null : Math.round(tech * 100) / 100,
    };
  }

  const insIncident = db.prepare(`INSERT INTO helix_incidents
    (incident_number, repo_id, team_id, week_start, severity, user_alert, reported_source, assigned_group, supplier, category,
     business_unit, major, change_caused, status, submitted_at, resolved_at, business_hours, tech_hours)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  incidents.sort((a, b) => a.submittedAt.localeCompare(b.submittedAt) || a.repoId - b.repoId);
  incidents.forEach((i, n) => {
    insIncident.run(`INC${String(1_000_000 + n).padStart(12, '0')}`, i.repoId, i.teamId, i.week, i.severity, i.userAlert, i.source, i.group,
      i.supplier, i.category, i.businessUnit, i.major, i.changeCaused, i.status, i.submittedAt, i.resolvedAt, i.businessHours, i.techHours);
  });
}

/**
 * Security tool profiles: weekly [critical, high] finding rates for an average repository, mean days to fix at team skill 1,
 * a multiplier on the chance a finding is never fixed, the share of repositories the tool is enabled on, and language factors.
 */
const SECURITY_TOOL_PROFILES = {
  snyk: { rate: [0.18, 0.9], fixDays: [4, 12], neverFix: 1.4, coverage: 1, langs: { TypeScript: 1.3, Java: 1.3, Kotlin: 1.1, Python: 1.2, Go: 0.7, Swift: 0.5, SQL: 0.15, HCL: 0.2 } },
  semgrep: { rate: [0.03, 0.3], fixDays: [3, 9], neverFix: 1, coverage: 1, langs: { HCL: 0.8, SQL: 0.4 } },
  ghas: { rate: [0.01, 0.12], fixDays: [2, 7], neverFix: 0.6, coverage: 0.7, langs: { HCL: 0.3, SQL: 0.2 } },
};
const SECURITY_HISTORY_WEEKS = 26;

/**
 * Critical/high findings from Snyk, Semgrep and GitHub Advanced Security per existing repository. Volume falls with team
 * skill and trend; time to fix grows as skill falls and some findings are never fixed, building older backlogs. History
 * starts SECURITY_HISTORY_WEEKS before the first week; findings fixed after the last complete week are still open.
 */
function seedSecurity(db, teams, weekList, rand) {
  const ins = db.prepare('INSERT INTO security_findings (repo_id, team_id, tool, severity, opened_on, fixed_on) VALUES (?, ?, ?, ?, ?, ?)');
  const repoRows = db.prepare('SELECT id, team_id AS teamId, language FROM repositories ORDER BY id').all();
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const first = Date.parse(`${weekList[0]}T00:00:00Z`);
  const asOf = Date.parse(`${weekList.at(-1)}T00:00:00Z`) + 6 * DAY;
  const poisson = (lambda) => {
    const l = Math.exp(-lambda);
    let k = 0;
    for (let prod = rand(); prod > l; prod *= rand()) k++;
    return k;
  };

  for (const repo of repoRows) {
    const team = teamById.get(repo.teamId);
    const s = team.skill;
    for (const [tool, prof] of Object.entries(SECURITY_TOOL_PROFILES)) {
      if (rand() > prof.coverage) continue;
      const repoFactor = (0.3 + rand() * 1.4) * (prof.langs[repo.language] ?? 1) * clamp(1.6 - s, 0.35, 1);
      for (let i = -SECURITY_HISTORY_WEEKS; i < weekList.length; i++) {
        const p = Math.max(0, i) / Math.max(1, weekList.length - 1);
        const weekStart = first + i * 7 * DAY;
        ['critical', 'high'].forEach((severity, si) => {
          const n = poisson(prof.rate[si] * repoFactor * (1 - 0.3 * p * team.trend));
          for (let k = 0; k < n; k++) {
            const opened = weekStart + Math.floor(rand() * 7) * DAY;
            if (opened > asOf) continue;
            const neverChance = clamp((si ? 0.32 : 0.12) * (1.5 - s) * prof.neverFix, 0.01, 0.5);
            let fixed = null;
            if (rand() >= neverChance) {
              const days = Math.round((prof.fixDays[si] / s ** 2) * (1 - 0.25 * p * team.trend) * -Math.log(1 - rand() * 0.98));
              if (opened + days * DAY <= asOf) fixed = isoDate(new Date(opened + days * DAY));
            }
            ins.run(repo.id, repo.teamId, tool, severity, isoDate(new Date(opened)), fixed);
          }
        });
      }
    }
  }
}

export function insertDrivers(db) {
  const insDriver = db.prepare('INSERT INTO drivers (key, name, category, description, p50, p75, p90, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  DRIVERS.forEach((d, i) => insDriver.run(...d, i));
}

export function lastCompleteWeekStart(now) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const daysSinceMonday = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - (daysSinceMonday + 7) * DAY);
}

function holidayFactor(date) {
  const m = date.getUTCMonth();
  const day = date.getUTCDate();
  if ((m === 11 && day >= 22) || (m === 0 && day <= 3)) return 0.55;
  if (m === 7) return 0.9;
  return 1;
}

export function seed(db, { weeks = 52, now = new Date(), seedValue = 20261215 } = {}) {
  const rand = mulberry32(seedValue);
  const noise = (amp) => 1 + (rand() * 2 - 1) * amp;
  const jitter = (amp) => (rand() * 2 - 1) * amp;

  resetSchema(db);

  db.exec('BEGIN');
  try {
    db.prepare("INSERT INTO data_source (id, kind) VALUES (1, 'sample')").run();
    const insTeam = db.prepare('INSERT INTO teams (name, group_name, manager, headcount, jira_project) VALUES (?, ?, ?, ?, ?)');
    const teams = TEAMS.map((t) => ({ ...t, id: Number(insTeam.run(t.name, t.group, t.manager, t.headcount, t.jira).lastInsertRowid) }));

    insertDrivers(db);

    const last = lastCompleteWeekStart(now);
    const weekDates = Array.from({ length: weeks }, (_, i) => new Date(last.getTime() - (weeks - 1 - i) * 7 * DAY));

    const insWeek = db.prepare(`INSERT INTO weekly_metrics
      (team_id, week_start, engineers, prs_merged, deployments, failed_deployments, lead_time_hours, recovery_time_hours, new_capability_pct, ai_active_users)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const insAi = db.prepare('INSERT INTO ai_usage (team_id, week_start, tool, active_users, accepted_suggestions, time_saved_hours) VALUES (?, ?, ?, ?, ?, ?)');
    const records = [];

    for (const team of teams) {
      const deployRatio = clamp(0.04 + 0.5 * (team.skill - 0.75), 0.03, 0.4);
      weekDates.forEach((date, i) => {
        const p = i / (weeks - 1);
        const h = holidayFactor(date);
        const ramp = i < weeks * 0.3 ? Math.round(team.headcount * 0.15) : 0;
        const engineers = Math.max(3, team.headcount - ramp - (rand() < 0.1 ? 1 : 0));
        const aiAdopt = clamp(0.3 + 0.55 * p + (team.skill - 1) * 0.3 + jitter(0.04), 0.05, 0.97);
        const aiUsers = Math.round(engineers * aiAdopt);
        const prsPerEng = (1.6 + 1.6 * team.skill) * (1 + 0.18 * p * team.trend) * (1 + 0.12 * aiAdopt) * noise(0.12) * h;
        const prs = Math.max(0, Math.round(engineers * prsPerEng));
        const deployments = Math.max(0, Math.round(prs * deployRatio * noise(0.2) + 0.4));
        const cfr = clamp(0.2 - 0.1 * team.skill - 0.03 * p * team.trend + jitter(0.03), 0.01, 0.4);
        let failed = 0;
        for (let d = 0; d < deployments; d++) if (rand() < cfr) failed++;
        const lead = clamp((30 * Math.pow(1 / team.skill, 5) * (1 - 0.25 * p * team.trend) * noise(0.18)) / Math.max(h, 0.6), 4, 500);
        const recovery = failed ? clamp((9 / team.skill ** 2) * noise(0.4), 0.3, 96) : 0;
        const newCap = clamp(46 + (team.skill - 1) * 25 + 6 * p * team.trend + jitter(4), 20, 80);
        const week = isoDate(date);

        insWeek.run(team.id, week, engineers, prs, deployments, failed, round1(lead), round1(recovery), round1(newCap), aiUsers);
        records.push({ team, week, p, h, engineers, prs, lead, failed });

        for (const tool of AI_TOOLS) {
          const users = Math.min(aiUsers, Math.round(aiUsers * tool.share(p) * noise(0.1)));
          if (users <= 0) continue;
          insAi.run(
            team.id,
            week,
            tool.name,
            users,
            Math.round(users * tool.acceptedPerUser * noise(0.2) * h),
            round1(users * tool.hoursPerUser * noise(0.2) * h),
          );
        }
      });
    }

    const insSnap = db.prepare('INSERT INTO snapshots (name, closed_at, participation_rate) VALUES (?, ?, ?)');
    const insScore = db.prepare('INSERT INTO snapshot_scores (snapshot_id, team_id, driver_key, score) VALUES (?, ?, ?, ?)');
    const insComment = db.prepare('INSERT INTO comments (snapshot_id, team_id, driver_key, sentiment, body) VALUES (?, ?, ?, ?, ?)');

    const bias = new Map();
    for (const team of teams) for (const d of DRIVERS) bias.set(`${team.id}:${d[0]}`, jitter(6));

    const snapshotCount = 4;
    for (let s = 0; s < snapshotCount; s++) {
      const closed = new Date(now.getTime() - (7 + (snapshotCount - 1 - s) * 91) * DAY);
      const quarter = Math.floor(closed.getUTCMonth() / 3) + 1;
      const snapId = Number(insSnap.run(`Q${quarter} ${closed.getUTCFullYear()} Snapshot`, isoDate(closed), Math.round((0.86 + s * 0.02 + jitter(0.01)) * 1000) / 1000).lastInsertRowid);

      for (const team of teams) {
        const scores = [];
        for (const [key, , , , p50] of DRIVERS) {
          const score = clamp(p50 + (team.skill - 1) * 30 + s * 1.6 * team.trend + bias.get(`${team.id}:${key}`) + jitter(3), 15, 95);
          scores.push([key, score]);
          insScore.run(snapId, team.id, key, round1(score));
        }
        const ranked = scores.filter(([k]) => COMMENTS[k]).sort((a, b) => a[1] - b[1]);
        const picks = [...ranked.slice(0, 3), ranked[ranked.length - 1]];
        for (const [key] of picks) {
          const isTop = key === ranked[ranked.length - 1][0];
          const options = COMMENTS[key].filter(([sent]) => (isTop ? sent === 'positive' : sent === 'negative'));
          const [sentiment, body] = options[Math.floor(rand() * options.length)];
          insComment.run(snapId, team.id, key, sentiment, body);
        }
      }
    }

    seedGitAndJira(db, teams, records, mulberry32(seedValue + 1));
    seedSonar(db, teams, weekDates.map(isoDate), mulberry32(seedValue + 2));
    seedHelix(db, teams, records, weeks, mulberry32(seedValue + 3), mulberry32(seedValue + 5), last.getTime() + 7 * DAY - 60_000);
    seedSecurity(db, teams, weekDates.map(isoDate), mulberry32(seedValue + 4));

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
