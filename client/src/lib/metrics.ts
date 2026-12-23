import type { Kind } from './format';
import { fmt } from './format';

export interface MetricDef {
  label: string;
  kind: Kind;
  better: 'up' | 'down';
  suffix?: string;
  help: string;
}

export const METRICS: Record<string, MetricDef> = {
  prsPerEngineer: { label: 'Diffs per engineer', kind: 'decimal', better: 'up', suffix: ' / wk', help: 'Merged pull requests per engineer per week.' },
  leadTimeHours: { label: 'Lead time for changes', kind: 'hours', better: 'down', help: 'Time from first commit to running in production.' },
  deploysPerWeek: { label: 'Deployments', kind: 'decimal', better: 'up', suffix: ' / wk', help: 'Production deployments per week.' },
  perceivedRate: { label: 'Perceived rate of delivery', kind: 'score', better: 'up', help: '% of developers who rate their team’s delivery speed favourably.' },
  dxi: { label: 'Developer Experience Index', kind: 'score', better: 'up', help: 'Composite of 14 developer experience drivers (0-100).' },
  easeOfDelivery: { label: 'Ease of delivery', kind: 'score', better: 'up', help: '% of developers who find it easy to deliver software.' },
  participation: { label: 'Survey participation', kind: 'percent', better: 'up', help: 'Response rate for the latest snapshot.' },
  changeFailureRate: { label: 'Change failure rate', kind: 'percent', better: 'down', help: '% of deployments that cause a failure in production.' },
  recoveryHours: { label: 'Failed deployment recovery time', kind: 'hours', better: 'down', help: 'Mean time to restore service after a failed deployment.' },
  perceivedQuality: { label: 'Perceived software quality', kind: 'score', better: 'up', help: '% of developers who rate software quality favourably.' },
  newCapabilityPct: { label: 'Time on new capabilities', kind: 'percent', better: 'up', help: '% of engineering time spent building new features vs. KTLO.' },
  aiAdoption: { label: 'AI tool adoption', kind: 'percent', better: 'up', help: '% of engineers actively using AI coding tools each week.' },
  aiHoursSavedPerDev: { label: 'AI time saved per dev', kind: 'decimal', better: 'up', suffix: ' hrs / wk', help: 'Self-reported hours saved by AI tools per engineer per week.' },
};

export const fmtDef = (def: MetricDef, v: number | null | undefined) => {
  const text = fmt(v, def.kind);
  return text === '—' || !def.suffix ? text : text + def.suffix;
};

export const fmtMetric = (key: string, v: number | null | undefined) => fmtDef(METRICS[key], v);

export const GIT_METRICS: Record<string, MetricDef & { color: string }> = {
  cycleTimeHours: { label: 'PR cycle time', kind: 'hours', better: 'down', color: '#6366f1', help: 'First commit to deploy for merged pull requests (coding + pickup + review + deploy).' },
  pickupHours: { label: 'Time to first review', kind: 'hours', better: 'down', color: '#f59e0b', help: 'Time from PR opened until the first review.' },
  avgPrSize: { label: 'Average PR size', kind: 'int', better: 'down', color: '#a855f7', suffix: ' lines', help: 'Lines added + deleted per merged pull request.' },
  prsPerWeek: { label: 'PRs merged', kind: 'int', better: 'up', color: '#4f46e5', suffix: ' / wk', help: 'Pull requests merged per week.' },
  prThroughput: { label: 'PR throughput', kind: 'decimal', better: 'up', color: '#0f172a', suffix: ' / engineer', help: 'PR throughput measures the number of merged pull requests by the number of contributing engineers over a specific period.' },
  reviewsPerPr: { label: 'Reviews per PR', kind: 'decimal', better: 'up', color: '#f43f5e', help: 'Reviews per PR is the average number of submitted pull request reviews per pull request. Use this metric to understand the volume of code reviews per change.' },
  reviewCommentsPerPr: { label: 'Review depth', kind: 'decimal', better: 'up', color: '#06b6d4', suffix: ' comments', help: 'Review comments per merged PR.' },
  codingHours: { label: 'Coding time', kind: 'hours', better: 'down', color: '#8b5cf6', help: 'First commit until PR opened.' },
  deployHours: { label: 'Deploy time', kind: 'hours', better: 'down', color: '#10b981', help: 'Merge until running in production.' },
};

export const JIRA_METRICS: Record<string, MetricDef & { color: string }> = {
  resolvedPerWeek: { label: 'Issues resolved', kind: 'int', better: 'up', suffix: ' / wk', color: '#10b981', help: 'Jira issues moved to Done per week.' },
  cycleTimeDays: { label: 'Issue cycle time', kind: 'days', better: 'down', color: '#6366f1', help: 'In Progress to Done, weighted by resolved issues.' },
  leadTimeDays: { label: 'Issue lead time', kind: 'days', better: 'down', color: '#8b5cf6', help: 'Created to Done, weighted by resolved issues.' },
  storyPointsPerWeek: { label: 'Velocity', kind: 'int', better: 'up', suffix: ' pts / wk', color: '#0ea5e9', help: 'Story points completed per week.' },
  sayDo: { label: 'Sprint say/do ratio', kind: 'percent', better: 'up', color: '#14b8a6', help: 'Completed points as a % of points committed at sprint start.' },
  scopeCreep: { label: 'Sprint volatility', kind: 'percent', better: 'down', color: '#f97316', help: 'Points added after sprint start as a % of committed points.' },
  wip: { label: 'Work in progress', kind: 'int', better: 'down', suffix: ' issues', color: '#64748b', help: 'Average issues in progress at week end.' },
  blockedPct: { label: 'Blocked work', kind: 'percent', better: 'down', color: '#f43f5e', help: '% of in-progress issues flagged as blocked.' },
  bugRatio: { label: 'Bug ratio', kind: 'percent', better: 'down', color: '#e11d48', help: 'Bugs as a % of all resolved issues.' },
  carryOverPct: { label: 'Carry-over', kind: 'percent', better: 'down', color: '#a855f7', help: '% of sprint scope carried into the next sprint.' },
};

export const SONAR_METRICS: Record<string, MetricDef & { color: string }> = {
  qualityGatePassPct: { label: 'Quality gate pass rate', kind: 'percent', better: 'up', color: '#10b981', help: '% of SonarQube projects whose quality gate is passing.' },
  coverage: { label: 'Coverage', kind: 'percent', better: 'up', color: '#22c55e', help: 'Line and condition coverage by unit tests, weighted by lines of code.' },
  duplications: { label: 'Duplications', kind: 'percent', better: 'down', color: '#f59e0b', help: '% of lines that are part of duplicated blocks, weighted by lines of code.' },
  bugs: { label: 'Bugs', kind: 'int', better: 'down', color: '#ef4444', help: 'Open reliability issues: code that is demonstrably wrong or likely to behave unexpectedly.' },
  vulnerabilities: { label: 'Vulnerabilities', kind: 'int', better: 'down', color: '#e11d48', help: 'Open security issues: code that can be exploited by attackers.' },
  codeSmells: { label: 'Code smells', kind: 'int', better: 'down', color: '#a855f7', help: 'Open maintainability issues that make code harder to change.' },
  securityHotspots: { label: 'Security hotspots', kind: 'int', better: 'down', color: '#f97316', help: 'Security-sensitive code still waiting for a manual review.' },
  hotspotsReviewedPct: { label: 'Hotspots reviewed', kind: 'percent', better: 'up', color: '#0ea5e9', help: '% of security hotspots that have been reviewed.' },
  techDebtDays: { label: 'Technical debt', kind: 'days', better: 'down', color: '#64748b', help: 'Estimated effort to fix all code smells and bugs (8-hour days).' },
  debtRatio: { label: 'Technical debt ratio', kind: 'percent', better: 'down', color: '#475569', help: 'Remediation cost as a % of the estimated cost to develop the code (30 min per line).' },
  reliabilityRating: { label: 'Reliability rating', kind: 'rating', better: 'down', color: '#ef4444', help: 'A (no bugs) to E, weighted by lines of code across projects.' },
  securityRating: { label: 'Security rating', kind: 'rating', better: 'down', color: '#e11d48', help: 'A (no vulnerabilities) to E, weighted by lines of code across projects.' },
  maintainabilityRating: { label: 'Maintainability rating', kind: 'rating', better: 'down', color: '#a855f7', help: 'A (debt ratio ≤ 5%) to E (> 50%), weighted by lines of code across projects.' },
};

export const HELIX_METRICS: Record<string, MetricDef & { color: string }> = {
  inflowIncidents: { label: 'Total inflow incidents', kind: 'int', better: 'down', color: '#ef4444', help: 'Incidents raised in BMC Helix during the period (user-reported + alert-generated).' },
  inflowUser: { label: 'Inflow user incidents', kind: 'int', better: 'down', color: '#f97316', help: 'Incidents raised by users.' },
  inflowAlert: { label: 'Inflow alert incidents', kind: 'int', better: 'down', color: '#a855f7', help: 'Incidents raised automatically by monitoring alerts.' },
  resolvedIncidents: { label: 'Total resolved incidents', kind: 'int', better: 'up', color: '#10b981', help: 'Incidents raised in the period that have been resolved.' },
  resolvedUser: { label: 'Resolved user incidents', kind: 'int', better: 'up', color: '#22c55e', help: 'User-reported incidents raised in the period that have been resolved.' },
  resolvedAlert: { label: 'Resolved alert incidents', kind: 'int', better: 'up', color: '#14b8a6', help: 'Alert-generated incidents raised in the period that have been resolved.' },
  lowSeverity: { label: 'Low severity', kind: 'int', better: 'down', color: '#94a3b8', help: 'Severity 4 incidents raised.' },
  mediumSeverity: { label: 'Medium severity', kind: 'int', better: 'down', color: '#f59e0b', help: 'Severity 3 incidents raised.' },
  highSeverity: { label: 'High severity', kind: 'int', better: 'down', color: '#f97316', help: 'Severity 2 incidents raised.' },
  criticalSeverity: { label: 'Critical severity', kind: 'int', better: 'down', color: '#e11d48', help: 'Severity 1 incidents raised.' },
  resolutionRate: { label: 'Resolution rate', kind: 'percent', better: 'up', color: '#0ea5e9', help: 'Resolved incidents as a % of inflow incidents.' },
  changeCausedFailures: { label: 'Change caused failures', kind: 'int', better: 'down', color: '#be123c', help: 'Incidents caused by a change (failed deployment).' },
  mttrSev1: { label: 'MTTR Sev1', kind: 'hours', better: 'down', color: '#e11d48', help: 'Mean time to restore resolved severity 1 incidents.' },
  mttrSev2: { label: 'MTTR Sev2', kind: 'hours', better: 'down', color: '#f97316', help: 'Mean time to restore resolved severity 2 incidents.' },
  mttrSev3: { label: 'MTTR Sev3', kind: 'hours', better: 'down', color: '#f59e0b', help: 'Mean time to restore resolved severity 3 incidents.' },
  mttrSev4: { label: 'MTTR Sev4', kind: 'hours', better: 'down', color: '#94a3b8', help: 'Mean time to restore resolved severity 4 incidents.' },
  mttrHours: { label: 'Business MTTR (all)', kind: 'hours', better: 'down', color: '#6366f1', help: 'Mean business time to restore (submitted to resolved) across all resolved incidents.' },
  techMttrHours: { label: 'Tech MTTR (all)', kind: 'hours', better: 'down', color: '#0891b2', help: 'Mean time the assigned support supplier took to restore service for resolved incidents (Tech/TCS MTTR).' },
  majorIncidents: { label: 'Major incidents', kind: 'int', better: 'down', color: '#9f1239', help: 'Incidents raised in the period that were declared major or significant incidents.' },
  backlog: { label: 'Open backlog', kind: 'int', better: 'down', color: '#64748b', help: 'Incidents still open (not resolved) at the end of the period, including those raised earlier.' },
};

export const SECURITY_METRICS: Record<string, MetricDef & { color: string }> = {
  openCritical: { label: 'Open critical', kind: 'int', better: 'down', color: '#e11d48', help: 'Critical findings still open at the end of the period.' },
  openHigh: { label: 'Open high', kind: 'int', better: 'down', color: '#f97316', help: 'High findings still open at the end of the period.' },
  criticalRaised: { label: 'Critical raised', kind: 'int', better: 'down', color: '#be123c', help: 'Critical findings raised during the period.' },
  critical0to3: { label: 'C: 0-3 days', kind: 'int', better: 'up', color: '#10b981', help: 'Critical findings raised in the period that were fixed, or have been open, for 0-3 days (within SLA).' },
  critical4to7: { label: 'C: 4-7 days', kind: 'int', better: 'down', color: '#f59e0b', help: 'Critical findings raised in the period that took, or have been open, 4-7 days.' },
  criticalOver7: { label: 'C: >7 days', kind: 'int', better: 'down', color: '#e11d48', help: 'Critical findings raised in the period that took, or have been open, more than 7 days (SLA breach).' },
  criticalPrevBacklog: { label: 'C: previous-period backlog', kind: 'int', better: 'down', color: '#9f1239', help: 'Critical findings raised in the previous period that are still open.' },
  criticalOldBacklog: { label: 'C: older backlog', kind: 'int', better: 'down', color: '#881337', help: 'Critical findings raised before the previous period that are still open.' },
  highRaised: { label: 'High raised', kind: 'int', better: 'down', color: '#ea580c', help: 'High findings raised during the period.' },
  high0to10: { label: 'H: 0-10 days', kind: 'int', better: 'up', color: '#22c55e', help: 'High findings raised in the period that were fixed, or have been open, for 0-10 days (within SLA).' },
  high11to15: { label: 'H: 11-15 days', kind: 'int', better: 'down', color: '#f59e0b', help: 'High findings raised in the period that took, or have been open, 11-15 days.' },
  highOver15: { label: 'H: >15 days', kind: 'int', better: 'down', color: '#f97316', help: 'High findings raised in the period that took, or have been open, more than 15 days (SLA breach).' },
  highPrevBacklog: { label: 'H: previous-period backlog', kind: 'int', better: 'down', color: '#c2410c', help: 'High findings raised in the previous period that are still open.' },
  highOldBacklog: { label: 'H: older backlog', kind: 'int', better: 'down', color: '#9a3412', help: 'High findings raised before the previous period that are still open.' },
  slaCompliance: { label: 'SLA compliance', kind: 'percent', better: 'up', color: '#10b981', help: '% of critical/high findings raised in the period handled within target (critical ≤ 3 days, high ≤ 10 days).' },
  slaBreaches: { label: 'SLA breaches', kind: 'int', better: 'down', color: '#e11d48', help: 'Findings raised in the period older than the SLA (critical > 7 days, high > 15 days).' },
  backlog: { label: 'Backlog', kind: 'int', better: 'down', color: '#64748b', help: 'Critical and high findings raised before the period that are still open.' },
  meanDaysToFix: { label: 'Mean time to fix', kind: 'days', better: 'down', color: '#6366f1', help: 'Mean days from detection to fix for findings raised and fixed in the period.' },
};

export const CORE4 = [
  {
    key: 'speed',
    title: 'Speed',
    description: 'How quickly work moves from idea to production',
    color: '#0ea5e9',
    primary: 'prsPerEngineer',
    secondary: ['leadTimeHours', 'deploysPerWeek', 'perceivedRate'],
  },
  {
    key: 'effectiveness',
    title: 'Effectiveness',
    description: 'How easily developers can do their best work',
    color: '#8b5cf6',
    primary: 'dxi',
    secondary: ['easeOfDelivery', 'participation'],
  },
  {
    key: 'quality',
    title: 'Quality',
    description: 'Stability and reliability of what we ship',
    color: '#f43f5e',
    primary: 'changeFailureRate',
    secondary: ['recoveryHours', 'perceivedQuality'],
  },
  {
    key: 'impact',
    title: 'Impact',
    description: 'Engineering investment in business value',
    color: '#10b981',
    primary: 'newCapabilityPct',
    secondary: ['aiAdoption', 'aiHoursSavedPerDev'],
  },
] as const;

const HEAT = [
  'bg-rose-100 text-rose-900',
  'bg-orange-50 text-orange-900',
  'bg-amber-50 text-amber-900',
  'bg-lime-50 text-lime-900',
  'bg-emerald-100 text-emerald-900',
];

export function heatClass(v: number | null | undefined, min: number, max: number, better: 'up' | 'down') {
  if (v == null) return 'bg-slate-50 text-slate-400';
  let t = max === min ? 0.5 : (v - min) / (max - min);
  if (better === 'down') t = 1 - t;
  return HEAT[Math.min(HEAT.length - 1, Math.floor(t * HEAT.length))];
}

export function benchmarkClass(score: number | null | undefined, d: { p50: number; p75: number; p90: number }) {
  if (score == null) return 'bg-slate-50 text-slate-400';
  if (score >= d.p90) return 'bg-emerald-200 text-emerald-950';
  if (score >= d.p75) return 'bg-emerald-100 text-emerald-900';
  if (score >= d.p50) return 'bg-lime-50 text-lime-900';
  if (score >= d.p50 - 8) return 'bg-amber-50 text-amber-900';
  return 'bg-rose-100 text-rose-900';
}

export function benchmarkLabel(score: number | null | undefined, d: { p50: number; p75: number; p90: number }) {
  if (score == null) return '—';
  if (score >= d.p90) return 'Top 10%';
  if (score >= d.p75) return 'Top 25%';
  if (score >= d.p50) return 'Above median';
  return 'Below median';
}

export const benchmarkColor = (score: number | null | undefined, d: { p50: number; p75: number; p90: number }) =>
  score == null ? '#cbd5e1' : score >= d.p75 ? '#10b981' : score >= d.p50 ? '#84cc16' : score >= d.p50 - 8 ? '#f59e0b' : '#f43f5e';
