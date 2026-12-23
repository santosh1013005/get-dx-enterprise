import { openDb, DB_PATH } from './db.js';
import { seed } from './seed.js';

const db = openDb();
seed(db);
const counts = ['teams', 'weekly_metrics', 'ai_usage', 'repositories', 'git_weekly', 'sonar_weekly', 'helix_weekly', 'helix_incidents', 'security_findings', 'jira_weekly', 'jira_sprints', 'snapshots', 'snapshot_scores', 'comments']
  .map((t) => `${t}=${db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n}`)
  .join(', ');
console.log(`Seeded ${DB_PATH}: ${counts}`);
db.close();
