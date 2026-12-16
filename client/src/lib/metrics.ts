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
  reviewHours: { label: 'Review time', kind: 'hours', better: 'down', color: '#0ea5e9', help: 'Time from first review until the PR is merged.' },
  avgPrSize: { label: 'Average PR size', kind: 'int', better: 'down', color: '#a855f7', suffix: ' lines', help: 'Lines added + deleted per merged pull request.' },
  prsPerWeek: { label: 'PRs merged', kind: 'int', better: 'up', color: '#4f46e5', suffix: ' / wk', help: 'Pull requests merged per week.' },
  commitsPerEngineer: { label: 'Commits per engineer', kind: 'decimal', better: 'up', color: '#0f172a', suffix: ' / wk', help: 'Commits pushed per engineer per week.' },
  reviewCommentsPerPr: { label: 'Review depth', kind: 'decimal', better: 'up', color: '#06b6d4', suffix: ' comments', help: 'Review comments per merged PR.' },
  unreviewedPct: { label: 'Merged without review', kind: 'percent', better: 'down', color: '#f43f5e', help: '% of merged PRs with no approving review.' },
  largePrPct: { label: 'Large PRs', kind: 'percent', better: 'down', color: '#f97316', help: '% of merged PRs over 500 changed lines.' },
  codingHours: { label: 'Coding time', kind: 'hours', better: 'down', color: '#8b5cf6', help: 'First commit until PR opened.' },
  deployHours: { label: 'Deploy time', kind: 'hours', better: 'down', color: '#10b981', help: 'Merge until running in production.' },
};

export const JIRA_METRICS: Record<string, MetricDef & { color: string }> = {
  resolvedPerWeek: { label: 'Issues resolved', kind: 'int', better: 'up', suffix: ' / wk', color: '#10b981', help: 'Jira issues moved to Done per week.' },
  cycleTimeDays: { label: 'Issue cycle time', kind: 'days', better: 'down', color: '#6366f1', help: 'In Progress to Done, weighted by resolved issues.' },
  leadTimeDays: { label: 'Issue lead time', kind: 'days', better: 'down', color: '#8b5cf6', help: 'Created to Done, weighted by resolved issues.' },
  storyPointsPerWeek: { label: 'Velocity', kind: 'int', better: 'up', suffix: ' pts / wk', color: '#0ea5e9', help: 'Story points completed per week.' },
  sayDo: { label: 'Sprint say/do ratio', kind: 'percent', better: 'up', color: '#14b8a6', help: 'Completed points as a % of points committed at sprint start.' },
  scopeCreep: { label: 'Scope creep', kind: 'percent', better: 'down', color: '#f97316', help: 'Points added after sprint start as a % of committed points.' },
  wip: { label: 'Work in progress', kind: 'int', better: 'down', suffix: ' issues', color: '#64748b', help: 'Average issues in progress at week end.' },
  blockedPct: { label: 'Blocked work', kind: 'percent', better: 'down', color: '#f43f5e', help: '% of in-progress issues flagged as blocked.' },
  bugRatio: { label: 'Bug ratio', kind: 'percent', better: 'down', color: '#e11d48', help: 'Bugs as a % of all resolved issues.' },
  carryOverPct: { label: 'Carry-over', kind: 'percent', better: 'down', color: '#a855f7', help: '% of sprint scope carried into the next sprint.' },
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
