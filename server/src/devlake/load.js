import { resetSchema } from '../db.js';
import { insertDrivers } from '../seed.js';

const insertAll = (db, table, columns, rows) => {
  const stmt = db.prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`);
  for (const r of rows) stmt.run(...columns.map((c) => r[c]));
};

/**
 * Replaces all data tables with transformed DevLake data in a single transaction.
 * Survey (snapshots, scores, comments) and AI usage tables are left empty because DevLake has no such data.
 */
export function loadDevLake(db, data, { syncedAt = new Date().toISOString(), details = {} } = {}) {
  db.exec('BEGIN');
  try {
    resetSchema(db);
    db.prepare("INSERT INTO data_source (id, kind, synced_at, details) VALUES (1, 'devlake', ?, ?)").run(syncedAt, JSON.stringify(details));
    insertDrivers(db);
    insertAll(db, 'teams', ['id', 'name', 'group_name', 'manager', 'headcount', 'jira_project'], data.teams);
    insertAll(db, 'repositories', ['id', 'name', 'team_id', 'language'], data.repositories);
    insertAll(db, 'weekly_metrics', ['team_id', 'week_start', 'engineers', 'prs_merged', 'deployments', 'failed_deployments', 'lead_time_hours', 'recovery_time_hours', 'new_capability_pct', 'ai_active_users'], data.weeklyMetrics);
    insertAll(db, 'git_weekly', ['repo_id', 'team_id', 'week_start', 'commits', 'prs_opened', 'prs_merged', 'lines_added', 'lines_deleted', 'large_prs', 'unreviewed_prs', 'review_comments', 'reviews', 'coding_hours', 'pickup_hours', 'review_hours', 'deploy_hours'], data.gitWeekly);
    insertAll(db, 'jira_weekly', ['team_id', 'week_start', 'issues_created', 'issues_resolved', 'stories_resolved', 'tasks_resolved', 'bugs_resolved', 'bugs_created', 'story_points_completed', 'cycle_time_days', 'lead_time_days', 'wip', 'blocked'], data.jiraWeekly);
    insertAll(db, 'jira_sprints', ['team_id', 'name', 'start_date', 'end_date', 'committed_points', 'added_points', 'completed_points', 'carried_over_points'], data.sprints);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
