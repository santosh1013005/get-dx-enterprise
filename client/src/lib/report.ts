import { apiGet, type DoraTier, type Meta, type Overview, type TeamRow, type DoraReport, type GitReport, type JiraReport, type SonarReport, type HelixReport, type SecurityReport, type AiReport, type DxiReport } from './api';
import { METRICS, GIT_METRICS, JIRA_METRICS, SONAR_METRICS, HELIX_METRICS, SECURITY_METRICS, CORE4, type MetricDef } from './metrics';
import { periodLabel, type Kind } from './format';
import { rangeLabel, type TimeRange } from './dateRange';
import { rangeParams, teamScopeLabel } from './filters';

export type SectionKey = 'core4' | 'dora' | 'dxi' | 'ai' | 'git' | 'jira' | 'sonar' | 'helix' | 'security';

export interface ReportMetric {
  key: string;
  label: string;
  help: string;
  kind: Kind;
  suffix?: string;
  better: 'up' | 'down';
  color: string;
  value: number | null;
  previous: number | null;
  tier?: DoraTier | null;
  series?: { label: string; value: number | null }[];
  seriesTitle?: string;
  teams?: { name: string; value: number | null; tier?: DoraTier | null }[];
  benchmarks?: { p50: number; p75: number; p90: number };
}

export interface ReportSection {
  key: SectionKey;
  title: string;
  period: string;
  note?: string;
  metrics: ReportMetric[];
}

export interface Report {
  title: string;
  scope: string;
  /** Human-readable time range, e.g. "Last 12 weeks" or "Sep 12 - Dec 17". */
  range: string;
  /** Filename-safe time range, e.g. "12w" or "2026-09-12_2026-12-17". */
  rangeSlug: string;
  source: string;
  generatedAt: Date;
  sections: ReportSection[];
}

const DORA_DEFS: Record<keyof DoraReport['metrics'], MetricDef & { color: string }> = {
  deploymentFrequency: { label: 'Deployment frequency', kind: 'perDay', better: 'up', color: '#0ea5e9', help: 'Average production deployments per team.' },
  leadTimeHours: { label: 'Lead time for changes', kind: 'hours', better: 'down', color: '#8b5cf6', help: 'Time from commit to running in production.' },
  changeFailureRate: { label: 'Change failure rate', kind: 'percent', better: 'down', color: '#f43f5e', help: '% of deployments causing a failure in production.' },
  recoveryHours: { label: 'Failed deployment recovery time', kind: 'hours', better: 'down', color: '#f59e0b', help: 'Time to restore service after a failed deployment.' },
};

const AI_DEFS: Record<keyof AiReport['metrics'], MetricDef & { color: string }> = {
  adoption: { label: 'Weekly adoption', kind: 'percent', better: 'up', color: '#6366f1', help: '% of engineers using at least one AI tool each week.' },
  weeklyActiveUsers: { label: 'Weekly active users', kind: 'int', better: 'up', color: '#0ea5e9', help: 'Average engineers using AI tools per week.' },
  timeSavedHours: { label: 'Time saved', kind: 'int', better: 'up', color: '#10b981', suffix: ' hrs', help: 'Self-reported hours saved across all AI tools in the period.' },
  hoursPerUserPerWeek: { label: 'Hours saved per user', kind: 'decimal', better: 'up', color: '#f59e0b', suffix: ' hrs / wk', help: 'Average hours saved per active AI user per week.' },
};

const CORE4_COLOR: Record<string, string> = Object.fromEntries(CORE4.flatMap((c) => [c.primary, ...c.secondary].map((k) => [k, c.color])));

export const SECTIONS: { key: SectionKey; title: string; description: string; metrics: (meta: Meta | null) => { key: string; label: string }[] }[] = [
  { key: 'core4', title: 'DX Core 4', description: 'Speed, Effectiveness, Quality and Impact', metrics: () => Object.entries(METRICS).map(([key, d]) => ({ key, label: d.label })) },
  { key: 'dora', title: 'DORA metrics', description: 'Software delivery performance with Elite/High/Medium/Low tiers', metrics: () => Object.entries(DORA_DEFS).map(([key, d]) => ({ key, label: d.label })) },
  {
    key: 'dxi',
    title: 'Developer experience',
    description: 'DXI, survey participation and every driver against benchmarks',
    metrics: (meta) => [
      { key: 'dxi', label: 'Developer Experience Index' },
      { key: 'participation', label: 'Survey participation' },
      ...(meta?.drivers ?? []).map((d) => ({ key: d.key, label: d.name })),
    ],
  },
  { key: 'ai', title: 'AI impact', description: 'Adoption, active users and time saved', metrics: () => Object.entries(AI_DEFS).map(([key, d]) => ({ key, label: d.label })) },
  { key: 'git', title: 'Git metrics', description: 'PR cycle time, size, throughput and review health', metrics: () => Object.entries(GIT_METRICS).map(([key, d]) => ({ key, label: d.label })) },
  { key: 'jira', title: 'Jira metrics', description: 'Issue flow, velocity and sprint predictability', metrics: () => Object.entries(JIRA_METRICS).map(([key, d]) => ({ key, label: d.label })) },
    { key: 'sonar', title: 'Sonar metrics', description: 'Quality gate, coverage, issues, technical debt and ratings', metrics: () => Object.entries(SONAR_METRICS).map(([key, d]) => ({ key, label: d.label })) },
    { key: 'helix', title: 'Helix metrics', description: 'BMC Helix incident inflow, resolution, backlog, severity, major incidents and business/tech MTTR', metrics: () => Object.entries(HELIX_METRICS).map(([key, d]) => ({ key, label: d.label })) },
    { key: 'security', title: 'Security tools', description: 'Snyk, Semgrep and GHAS vulnerability SLA, open findings and backlogs', metrics: () => Object.entries(SECURITY_METRICS).map(([key, d]) => ({ key, label: d.label })) },
  ];

const weekSeries = (series: { week: string; value: number | null }[] | undefined) => series?.map((p) => ({ label: p.week, value: p.value }));

function metric(key: string, def: MetricDef & { color?: string }, extra: Partial<ReportMetric>): ReportMetric {
  return { key, label: def.label, help: def.help, kind: def.kind, suffix: def.suffix, better: def.better, color: def.color ?? '#6366f1', value: null, previous: null, ...extra };
}

type Ctx = { range: TimeRange; teams: number[]; meta: Meta | null };

const teamParams = ({ teams }: Ctx): Record<string, string> => (teams.length ? { team: teams.join(',') } : {});
const qs = (ctx: Ctx) => `?${new URLSearchParams({ ...rangeParams(ctx.range), ...teamParams(ctx) })}`;

async function core4Section(ctx: Ctx): Promise<ReportSection> {
  const [o, rows] = await Promise.all([apiGet<Overview>(`/overview${qs(ctx)}`), apiGet<TeamRow[]>(`/teams${qs(ctx)}`)]);
  const metrics = Object.entries(METRICS).map(([key, def]) => {
    const v = o.metrics[key] ?? { value: null, previous: null };
    const hasTeams = rows.some((t) => t.metrics[key]);
    return metric(key, { ...def, color: CORE4_COLOR[key] }, {
      value: v.value,
      previous: v.previous,
      series: key === 'dxi' ? o.dxiTrend.map((p) => ({ label: p.snapshot, value: p.dxi })) : weekSeries(v.series),
      seriesTitle: key === 'dxi' ? 'Per survey snapshot' : 'Weekly trend',
      teams: hasTeams ? rows.map((t) => ({ name: t.name, value: t.metrics[key]?.value ?? null })) : undefined,
    });
  });
  return { key: 'core4', title: 'DX Core 4', period: periodLabel(o.period), metrics };
}

async function doraSection(ctx: Ctx): Promise<ReportSection> {
  const d = await apiGet<DoraReport>(`/dora${qs(ctx)}`);
  const metrics = (Object.keys(DORA_DEFS) as (keyof DoraReport['metrics'])[]).map((key) => {
    const v = d.metrics[key];
    return metric(key, DORA_DEFS[key], {
      value: v.value,
      previous: v.previous,
      tier: v.tier ?? null,
      series: weekSeries(v.series),
      seriesTitle: 'Weekly trend',
      teams: d.teams.map((t) => ({ name: t.name, value: t.values[key], tier: t.tiers[key] })),
    });
  });
  return { key: 'dora', title: 'DORA metrics', period: periodLabel(d.period), metrics };
}

async function dxiSection(ctx: Ctx): Promise<ReportSection> {
  let r: DxiReport;
  try {
    r = await apiGet<DxiReport>(`/dxi?${new URLSearchParams(teamParams(ctx))}`);
  } catch {
    return { key: 'dxi', title: 'Developer experience', period: '', note: 'No survey snapshots are available for this data source.', metrics: [] };
  }
  const bench = { p50: r.dxi.p50, p75: r.dxi.p75, p90: r.dxi.p90 };
  const metrics: ReportMetric[] = [
    metric('dxi', { ...METRICS.dxi, color: '#8b5cf6' }, {
      value: r.dxi.value,
      previous: r.dxi.previous,
      benchmarks: bench,
      teams: r.heatmap.map((t) => ({ name: t.name, value: t.dxi })),
    }),
    metric('participation', { ...METRICS.participation, color: '#8b5cf6' }, { value: r.participation.value, previous: r.participation.previous }),
    ...[...r.drivers, ...r.outcomes].map((d) =>
      metric(d.key, { label: d.name, kind: 'score', better: 'up', help: `${d.category}: ${d.description}`, color: d.category === 'Outcome' ? '#10b981' : '#6366f1' }, {
        value: d.score,
        previous: d.previous,
        benchmarks: { p50: d.p50, p75: d.p75, p90: d.p90 },
        teams: r.heatmap.map((t) => ({ name: t.name, value: t.scores[d.key] ?? null })),
      }),
    ),
  ];
  const prev = r.previousSnapshot ? ` (compared with ${r.previousSnapshot.name})` : '';
  return { key: 'dxi', title: 'Developer experience', period: `Snapshot ${r.snapshot.name}${prev}`, metrics };
}

async function aiSection(ctx: Ctx): Promise<ReportSection> {
  const a = await apiGet<AiReport>(`/ai${qs(ctx)}`);
  const totalUsers = a.usageByWeek.map((w) => ({
    label: w.week,
    value: a.tools.reduce((sum, t) => sum + (Number(w[t]) || 0), 0),
  }));
  const teamValue: Partial<Record<keyof AiReport['metrics'], (t: AiReport['teams'][number]) => number | null>> = {
    adoption: (t) => t.adoption,
    weeklyActiveUsers: (t) => t.weeklyActiveUsers,
    hoursPerUserPerWeek: (t) => t.hoursSavedPerDev,
  };
  const metrics = (Object.keys(AI_DEFS) as (keyof AiReport['metrics'])[]).map((key) => {
    const v = a.metrics[key];
    const fn = teamValue[key];
    return metric(key, AI_DEFS[key], {
      value: v.value,
      previous: v.previous,
      series: key === 'weeklyActiveUsers' && a.tools.length ? totalUsers : undefined,
      seriesTitle: 'Weekly active users across tools',
      teams: fn ? a.teams.map((t) => ({ name: t.name, value: fn(t) })) : undefined,
    });
  });
  return {
    key: 'ai',
    title: 'AI impact',
    period: periodLabel(a.period),
    note: a.tools.length ? undefined : 'No AI tool usage data is available for this data source.',
    metrics,
  };
}

async function gitSection(ctx: Ctx): Promise<ReportSection> {
  const g = await apiGet<GitReport>(`/git${qs(ctx)}`);
  const metrics = Object.entries(GIT_METRICS).map(([key, def]) => {
    const v = g.metrics[key] ?? { value: null, previous: null };
    return metric(key, def, {
      value: v.value,
      previous: v.previous,
      series: weekSeries(v.series),
      seriesTitle: 'Weekly trend',
      teams: g.teams.map((t) => ({ name: t.name, value: (t as Record<string, unknown>)[key] as number | null ?? null })),
    });
  });
  return { key: 'git', title: 'Git metrics', period: periodLabel(g.period), metrics };
}

async function jiraSection(ctx: Ctx): Promise<ReportSection> {
  const j = await apiGet<JiraReport>(`/jira${qs(ctx)}`);
  const perSprint = new Set(['sayDo', 'scopeCreep', 'carryOverPct']);
  const metrics = Object.entries(JIRA_METRICS).map(([key, def]) => {
    const v = j.metrics[key] ?? { value: null, previous: null };
    return metric(key, def, {
      value: v.value,
      previous: v.previous,
      series: weekSeries(v.series),
      seriesTitle: perSprint.has(key) ? 'Per sprint (by start date)' : 'Weekly trend',
      teams: j.teams.map((t) => ({ name: t.name, value: (t as Record<string, unknown>)[key] as number | null ?? null })),
    });
  });
  return { key: 'jira', title: 'Jira metrics', period: periodLabel(j.period), metrics };
}

async function sonarSection(ctx: Ctx): Promise<ReportSection> {
  const s = await apiGet<SonarReport>(`/sonar${qs(ctx)}`);
  const metrics = Object.entries(SONAR_METRICS).map(([key, def]) => {
    const v = s.metrics[key] ?? { value: null, previous: null };
    return metric(key, def, {
      value: v.value,
      previous: v.previous,
      series: weekSeries(v.series),
      seriesTitle: 'Weekly trend',
      teams: s.teams.map((t) => ({ name: t.name, value: (t as Record<string, unknown>)[key] as number | null ?? null })),
    });
  });
  return {
    key: 'sonar',
    title: 'Sonar metrics',
    period: periodLabel(s.period),
    note: s.repos.length ? 'Values are the state at the end of the period, compared with the end of the previous period.' : 'No SonarQube data is available for this data source.',
    metrics,
  };
}

async function helixSection(ctx: Ctx): Promise<ReportSection> {
  const h = await apiGet<HelixReport>(`/helix${qs(ctx)}`);
  const metrics = Object.entries(HELIX_METRICS).map(([key, def]) => {
    const v = h.metrics[key] ?? { value: null, previous: null };
    return metric(key, def, {
      value: v.value,
      previous: v.previous,
      series: weekSeries(v.series),
      seriesTitle: 'Weekly trend',
      teams: h.teams.map((t) => ({ name: t.name, value: (t as Record<string, unknown>)[key] as number | null ?? null })),
    });
  });
  return {
    key: 'helix',
    title: 'Helix metrics',
    period: periodLabel(h.period),
    note: h.repos.length
      ? 'Incident counts are totals for the period; business MTTR is the mean hours from submission to resolution, tech MTTR the mean hours the support supplier took to restore service, and open backlog is measured at the end of the period.'
      : 'No BMC Helix data is available for this data source.',
    metrics,
  };
}

async function securitySection(ctx: Ctx): Promise<ReportSection> {
  const s = await apiGet<SecurityReport>(`/security${qs(ctx)}`);
  const metrics = Object.entries(SECURITY_METRICS).map(([key, def]) => {
    const v = s.metrics[key] ?? { value: null, previous: null };
    return metric(key, def, {
      value: v.value,
      previous: v.previous,
      series: weekSeries(v.series),
      seriesTitle: 'Weekly (findings raised that week; open counts at week end)',
      teams: s.teams.map((t) => ({ name: t.name, value: (t as Record<string, unknown>)[key] as number | null ?? null })),
    });
  });
  return {
    key: 'security',
    title: 'Security tools',
    period: periodLabel(s.period),
    note: s.repos.length
      ? 'Snyk, Semgrep and GHAS combined. SLA: critical ≤ 3 days, high ≤ 10 days; breaches are critical > 7 days and high > 15 days. Open counts and backlogs are at the end of the period.'
      : 'No Snyk, Semgrep or GHAS data is available for this data source.',
    metrics,
  };
}

function reportScope(teams: number[], meta: Meta | null) {
  const names = teams.map((id) => meta?.teams.find((t) => t.id === id)?.name).filter(Boolean);
  return teams.length > 1 && names.length === teams.length && teams.length <= 3 ? names.join(', ') : teamScopeLabel(teams, meta);
}

const BUILDERS: Record<SectionKey, (ctx: Ctx) => Promise<ReportSection>> = {
  core4: core4Section,
  dora: doraSection,
  dxi: dxiSection,
  ai: aiSection,
  git: gitSection,
  jira: jiraSection,
  sonar: sonarSection,
  helix: helixSection,
  security: securitySection,
};

/** Fetches the selected sections (optionally a single metric) for the current filters. */
export async function buildReport(opts: { sections: SectionKey[]; metricKey?: string; range: TimeRange; teams: number[]; meta: Meta | null }): Promise<Report> {
  const ctx: Ctx = { range: opts.range, teams: opts.teams, meta: opts.meta };
  const sections = await Promise.all(opts.sections.map((k) => BUILDERS[k](ctx)));
  if (opts.metricKey) for (const s of sections) s.metrics = s.metrics.filter((m) => m.key === opts.metricKey);
  const src = opts.meta?.source;
  const single = opts.metricKey ? sections[0]?.metrics[0]?.label : null;
  return {
    title: single ? `${single} report` : sections.length === 1 ? `${sections[0].title} report` : 'Engineering metrics report',
    scope: reportScope(opts.teams, opts.meta),
    range: rangeLabel(opts.range),
    rangeSlug: opts.range.kind === 'weeks' ? `${opts.range.weeks}w` : `${opts.range.from}_${opts.range.to}`,
    source: src?.kind === 'devlake' ? `Apache DevLake${src.syncedAt ? ` (synced ${new Date(src.syncedAt).toLocaleString('en-GB')})` : ''}` : 'Sample data',
    generatedAt: new Date(),
    sections,
  };
}
