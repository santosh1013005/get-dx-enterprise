import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, DB_PATH } from './db.js';
import { readDevLake } from './devlake/source.js';
import { transform, windowWeeks } from './devlake/transform.js';
import { loadDevLake } from './devlake/load.js';

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const url = process.env.DEVLAKE_DB_URL;
if (!url) {
  console.error('Set DEVLAKE_DB_URL to the DevLake MySQL database, e.g. mysql://merico:merico@localhost:3306/lake');
  process.exit(1);
}

const weeks = Number(process.env.SYNC_WEEKS) || 52;
const projects = (process.env.DEVLAKE_PROJECTS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const teamsFile = process.env.DEVLAKE_TEAMS_FILE || path.join(serverDir, 'devlake-teams.json');

try {
  const teamConfig = fs.existsSync(teamsFile) ? JSON.parse(fs.readFileSync(teamsFile, 'utf8')) : {};
  const now = new Date();
  const weekList = windowWeeks(weeks, now);
  console.log(`Reading DevLake projects ${projects.length ? projects.join(', ') : '(all)'} since ${weekList[0]}...`);
  const raw = await readDevLake(url, { since: weekList[0], projects });
  const data = transform(raw, { weekList, now, teamConfig });
  for (const w of data.warnings) console.warn(`warning: ${w}`);
  if (!data.teams.length) {
    console.error('No DevLake projects found; the local database was not changed. Create a project in DevLake config-ui and collect data first.');
    process.exit(1);
  }

  const db = openDb();
  loadDevLake(db, data, { syncedAt: now.toISOString(), details: { projects: data.teams.map((t) => t.project_name), weeks } });
  db.close();

  const prs = data.weeklyMetrics.reduce((a, r) => a + r.prs_merged, 0);
  const deploys = data.weeklyMetrics.reduce((a, r) => a + r.deployments, 0);
  const resolved = data.jiraWeekly.reduce((a, r) => a + r.issues_resolved, 0);
  console.log(
    `Synced ${DB_PATH}: teams=${data.teams.length}, repositories=${data.repositories.length}, weeks=${weekList.length}, ` +
      `prs_merged=${prs}, deployments=${deploys}, issues_resolved=${resolved}, sprints=${data.sprints.length}`,
  );
  console.log('Restart the server to load the new data. Run `npm run seed` to return to sample data.');
} catch (err) {
  console.error(`DevLake sync failed: ${err.message}`);
  process.exit(1);
}
