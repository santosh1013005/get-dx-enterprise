import mysql from 'mysql2/promise';

/**
 * Reads the Apache DevLake domain layer (MySQL) for the given projects. Read-only.
 * Optional tables/columns are detected so older DevLake versions still sync (with warnings).
 */
export async function readDevLake(url, { since, projects: only = [] } = {}) {
  const conn = await mysql.createConnection({ uri: url, dateStrings: true, timezone: 'Z', supportBigNumbers: true });
  try {
    const q = async (sql, params = []) => (await conn.query(sql, params))[0];
    const ids = (xs) => (xs.length ? [...new Set(xs)] : [null]);
    const warnings = [];

    const schema = await q('SELECT table_name AS t, column_name AS c FROM information_schema.columns WHERE table_schema = DATABASE()');
    const columns = new Map();
    for (const { t, c } of schema) {
      if (!columns.has(t)) columns.set(t, new Set());
      columns.get(t).add(c);
    }
    const has = (table, column) => columns.has(table) && (!column || columns.get(table).has(column));
    for (const t of ['projects', 'project_mapping', 'repos', 'pull_requests']) {
      if (!has(t)) throw new Error(`Table "${t}" not found. Is DEVLAKE_DB_URL pointing at the DevLake database ("lake")?`);
    }
    const optional = (table, what) => {
      if (has(table)) return true;
      warnings.push(`DevLake table "${table}" not found; ${what} will be empty.`);
      return false;
    };
    const col = (table, column, alias) => (has(table, column) ? `${column} AS ${alias}` : `NULL AS ${alias}`);
    const sinceTs = `${since} 00:00:00`;

    let projects = (await q('SELECT name FROM projects ORDER BY name')).map((p) => ({ name: p.name }));
    if (only.length) {
      const missing = only.filter((n) => !projects.some((p) => p.name === n));
      if (missing.length) warnings.push(`Projects not found in DevLake: ${missing.join(', ')}`);
      projects = projects.filter((p) => only.includes(p.name));
    }
    const projectNames = ids(projects.map((p) => p.name));

    const mapping = await q('SELECT project_name AS projectName, `table` AS tbl, row_id AS rowId FROM project_mapping WHERE project_name IN (?)', [projectNames]);
    const scopeIds = (tbl) => ids(mapping.filter((m) => m.tbl === tbl).map((m) => m.rowId));
    const repoIds = scopeIds('repos');
    const boardIds = scopeIds('boards');
    const cicdIds = scopeIds('cicd_scopes');

    const repos = await q(`SELECT id, name, ${col('repos', 'language', 'language')} FROM repos WHERE id IN (?)`, [repoIds]);

    const comments = has('pull_request_comments')
      ? '(SELECT COUNT(*) FROM pull_request_comments c WHERE c.pull_request_id = pr.id AND (c.account_id IS NULL OR c.account_id <> pr.author_id))'
      : '0';
    const reviews = has('pull_request_comments', 'review_id')
      ? "(SELECT COUNT(DISTINCT c.review_id) FROM pull_request_comments c WHERE c.pull_request_id = pr.id AND c.review_id IS NOT NULL AND c.review_id <> '' AND (c.account_id IS NULL OR c.account_id <> pr.author_id))"
      : '0';
    if (has('pull_request_comments') && !has('pull_request_comments', 'review_id')) {
      warnings.push('DevLake column "pull_request_comments.review_id" not found; reviews per PR will be empty.');
    }
    const pullRequests = await q(
      `SELECT pr.id, pr.base_repo_id AS repoId, pr.author_id AS authorId, pr.author_name AS authorName,
         pr.created_date AS createdDate, pr.merged_date AS mergedDate,
         ${has('pull_requests', 'additions') ? 'pr.additions' : '0'} AS additions,
         ${has('pull_requests', 'deletions') ? 'pr.deletions' : '0'} AS deletions,
         ${comments} AS reviewComments,
         ${reviews} AS reviews
       FROM pull_requests pr
       WHERE pr.base_repo_id IN (?) AND (pr.created_date >= ? OR pr.merged_date >= ?)`,
      [repoIds, sinceTs, sinceTs],
    );

    const prMetrics = optional('project_pr_metrics', 'PR cycle-time stages and lead time')
      ? await q(
          `SELECT id, project_name AS projectName, pr_coding_time AS coding, pr_pickup_time AS pickup, pr_review_time AS review,
             pr_deploy_time AS deploy, pr_cycle_time AS cycle
           FROM project_pr_metrics WHERE project_name IN (?) AND (pr_merged_date IS NULL OR pr_merged_date >= ?)`,
          [projectNames, sinceTs],
        )
      : [];

    let commitWeeks = [];
    if (has('repo_commits') && has('commits')) {
      commitWeeks = await q(
        `SELECT rc.repo_id AS repoId,
           DATE_FORMAT(DATE_SUB(DATE(c.authored_date), INTERVAL WEEKDAY(c.authored_date) DAY), '%Y-%m-%d') AS week,
           COUNT(*) AS commits
         FROM repo_commits rc JOIN commits c ON c.sha = rc.commit_sha
         WHERE rc.repo_id IN (?) AND c.authored_date >= ?
         GROUP BY rc.repo_id, week`,
        [repoIds, sinceTs],
      );
    } else {
      warnings.push('DevLake tables "commits"/"repo_commits" not found; commit counts will be empty.');
    }

    const deployments = optional('cicd_deployments', 'DORA deployments')
      ? await q(
          `SELECT id, cicd_scope_id AS scopeId, finished_date AS finishedDate FROM cicd_deployments
           WHERE cicd_scope_id IN (?) AND result = 'SUCCESS' AND environment = 'PRODUCTION' AND finished_date >= ?`,
          [cicdIds, sinceTs],
        )
      : [];

    const incidentTable = has('incidents') ? 'incidents' : 'issues';
    const incidentLinks = optional('project_incident_deployment_relationships', 'change failure rate and recovery time')
      ? await q(
          `SELECT r.project_name AS projectName, r.deployment_id AS deploymentId, i.created_date AS createdDate, i.resolution_date AS resolutionDate
           FROM project_incident_deployment_relationships r LEFT JOIN ${incidentTable} i ON i.id = r.id
           WHERE r.project_name IN (?)`,
          [projectNames],
        )
      : [];

    let boards = [], issues = [], changelogs = [], sprints = [], sprintIssues = [];
    if (optional('issues', 'Jira metrics') && has('board_issues')) {
      boards = has('boards') ? await q('SELECT id, name FROM boards WHERE id IN (?)', [boardIds]) : [];
      issues = await q(
        `SELECT bi.board_id AS boardId, i.id, i.issue_key AS issueKey, i.type, i.status, i.original_status AS originalStatus,
           i.story_point AS storyPoint, i.created_date AS createdDate, i.resolution_date AS resolutionDate
         FROM board_issues bi JOIN issues i ON i.id = bi.issue_id
         WHERE bi.board_id IN (?) AND (i.resolution_date IS NULL OR i.resolution_date >= ?)`,
        [boardIds, sinceTs],
      );
      if (optional('issue_changelogs', 'issue cycle time, WIP and blocked counts (falls back to current status)')) {
        changelogs = await q(
          `SELECT DISTINCT ch.id, ch.issue_id AS issueId, ch.created_date AS createdDate, ch.to_value AS toValue, ch.original_to_value AS originalToValue
           FROM issue_changelogs ch
           JOIN board_issues bi ON bi.issue_id = ch.issue_id
           JOIN issues i ON i.id = ch.issue_id
           WHERE bi.board_id IN (?) AND LOWER(ch.field_name) = 'status' AND (i.resolution_date IS NULL OR i.resolution_date >= ?)`,
          [boardIds, sinceTs],
        );
      }
      if (optional('sprints', 'sprint metrics') && has('board_sprints')) {
        sprints = await q(
          `SELECT bs.board_id AS boardId, s.id, s.name, s.started_date AS startedDate, s.ended_date AS endedDate,
             s.completed_date AS completedDate, ${col('sprints', 'committed_story_point', 'committedStoryPoint')},
             ${col('sprints', 'completed_story_point', 'completedStoryPoint')}
           FROM board_sprints bs JOIN sprints s ON s.id = bs.sprint_id
           WHERE bs.board_id IN (?) AND s.started_date >= ?`,
          [boardIds, sinceTs],
        );
        if (has('sprint_issues')) {
          sprintIssues = await q(
            `SELECT si.sprint_id AS sprintId, i.id AS issueId, i.story_point AS storyPoint, i.created_date AS createdDate, i.resolution_date AS resolutionDate
             FROM sprint_issues si JOIN issues i ON i.id = si.issue_id WHERE si.sprint_id IN (?)`,
            [ids(sprints.map((s) => s.id))],
          );
        }
      }
    } else if (has('issues')) {
      warnings.push('DevLake table "board_issues" not found; Jira metrics will be empty.');
    }

    return { projects, mapping, repos, boards, pullRequests, prMetrics, commitWeeks, deployments, incidentLinks, issues, changelogs, sprints, sprintIssues, warnings };
  } finally {
    await conn.end();
  }
}
