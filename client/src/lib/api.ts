import { useEffect, useState } from 'react';

export interface MetricValue {
  value: number | null;
  previous: number | null;
  series?: { week: string; value: number | null }[];
  tier?: DoraTier | null;
}

export type DoraTier = 'Elite' | 'High' | 'Medium' | 'Low';

export interface Team {
  id: number;
  name: string;
  group: string;
  manager: string;
  headcount: number;
  jiraProject?: string;
}

export interface Snapshot {
  id: number;
  name: string;
  closedAt: string;
  participationRate: number;
}

export interface Driver {
  key: string;
  name: string;
  category: string;
  description: string;
  p50: number;
  p75: number;
  p90: number;
}

export interface DriverScore extends Driver {
  score: number | null;
  previous: number | null;
  comments?: number;
  gap?: number;
}

export interface Period {
  weeks: number;
  start: string | null;
  end: string | null;
}

export interface Meta {
  teams: Team[];
  groups: string[];
  snapshots: Snapshot[];
  drivers: Driver[];
  weeks: { first: string | null; last: string | null; count: number };
  source: { kind: 'sample' | 'devlake'; syncedAt: string | null };
}

export interface DxiTrendPoint {
  snapshot: string;
  closedAt: string;
  dxi: number | null;
  p50: number;
  p75: number;
  p90: number;
}

export interface ThroughputPoint {
  week: string;
  prsMerged: number;
  prsPerEngineer: number | null;
  deployments: number;
}

export interface Overview {
  period: Period;
  snapshot: Snapshot | null;
  metrics: Record<string, MetricValue>;
  throughput: ThroughputPoint[];
  dxiTrend: DxiTrendPoint[];
  opportunities: DriverScore[];
}

export interface TeamRow extends Team {
  metrics: Record<string, MetricValue>;
}

export interface DxiReport {
  snapshot: Snapshot;
  previousSnapshot: Snapshot | null;
  dxi: MetricValue & { p50: number; p75: number; p90: number };
  participation: MetricValue;
  drivers: DriverScore[];
  outcomes: DriverScore[];
  heatmap: { id: number; name: string; group: string; dxi: number | null; scores: Record<string, number> }[];
  timeSavings: {
    engineers: number;
    minutesPerPoint: number;
    hoursPerWeekPerPoint: number;
    targetDxi: number;
    hoursPerWeekAtTarget: number | null;
  };
}

export interface Comment {
  id: number;
  driverKey: string;
  sentiment: 'positive' | 'negative';
  body: string;
  teamId: number;
  teamName: string;
}

export interface DoraReport {
  period: Period;
  metrics: Record<'deploymentFrequency' | 'leadTimeHours' | 'changeFailureRate' | 'recoveryHours', MetricValue>;
  teams: {
    id: number;
    name: string;
    group: string;
    values: Record<string, number | null>;
    tiers: Record<string, DoraTier | null>;
  }[];
}

export interface AiReport {
  period: Period;
  tools: string[];
  metrics: Record<'adoption' | 'weeklyActiveUsers' | 'timeSavedHours' | 'hoursPerUserPerWeek', MetricValue>;
  usageByWeek: ({ week: string } & Record<string, number | string>)[];
  toolSummary: {
    tool: string;
    weeklyActiveUsers: number;
    acceptedSuggestions: number;
    timeSavedHours: number;
    hoursPerUserPerWeek: number;
  }[];
  teams: {
    id: number;
    name: string;
    group: string;
    adoption: number | null;
    weeklyActiveUsers: number | null;
    prsPerEngineer: number | null;
    hoursSavedPerDev: number | null;
  }[];
}

export interface GitStats {
  prsMerged: number;
  prsOpened: number;
  commits: number;
  prsPerWeek: number;
  commitsPerWeek: number;
  prThroughput: number | null;
  avgPrSize: number | null;
  reviewsPerPr: number | null;
  reviewCommentsPerPr: number | null;
  codingHours: number | null;
  pickupHours: number | null;
  reviewHours: number | null;
  deployHours: number | null;
  cycleTimeHours: number | null;
}

export interface GitReport {
  period: Period;
  metrics: Record<string, MetricValue>;
  cycleBreakdown: { week: string; coding: number; pickup: number; review: number; deploy: number }[];
  activity: { week: string; commits: number; prsOpened: number; prsMerged: number }[];
  repos: ({ id: number; name: string; language: string; teamId: number; teamName: string } & GitStats)[];
  teams: ({ id: number; name: string; group: string } & Partial<GitStats>)[];
}

export interface SprintStats {
  committed: number;
  added: number;
  completed: number;
  carriedOver: number;
  sayDo: number | null;
  scopeCreep: number | null;
  carryOverPct: number | null;
}

export interface JiraStats {
  issuesCreated: number;
  issuesResolved: number;
  stories: number;
  tasks: number;
  bugs: number;
  bugsCreated: number;
  createdPerWeek: number;
  resolvedPerWeek: number;
  storyPointsPerWeek: number;
  cycleTimeDays: number | null;
  leadTimeDays: number | null;
  wip: number;
  blockedPct: number | null;
  bugRatio: number | null;
  backlogGrowth: number;
}

export interface JiraReport {
  period: Period;
  metrics: Record<string, MetricValue>;
  flow: { week: string; created: number; resolved: number; bugsCreated: number }[];
  issueMix: { type: string; count: number }[];
  backlogGrowth: number | null;
  sprints: ({ name: string; start: string; end: string } & SprintStats)[];
  teams: ({ id: number; name: string; group: string; jiraProject: string } & Partial<JiraStats> & Partial<SprintStats>)[];
}

export interface SonarStats {
  projects: number;
  projectsPassing: number;
  ncloc: number;
  qualityGatePassPct: number;
  coverage: number | null;
  duplications: number | null;
  bugs: number;
  vulnerabilities: number;
  codeSmells: number;
  securityHotspots: number;
  hotspotsReviewedPct: number | null;
  techDebtDays: number;
  debtRatio: number | null;
  reliabilityRating: number | null;
  securityRating: number | null;
  maintainabilityRating: number | null;
}

export interface SonarReport {
  period: Period;
  asOf: string | null;
  metrics: Record<string, MetricValue>;
  issues: { week: string; bugs: number; vulnerabilities: number; codeSmells: number; securityHotspots: number }[];
  coverage: { week: string; coverage: number | null; duplications: number | null }[];
  repos: ({ id: number; name: string; language: string; teamId: number; teamName: string; qualityGate: 'passed' | 'failed'; previousCoverage: number | null } & SonarStats)[];
  teams: ({ id: number; name: string; group: string } & Partial<SonarStats>)[];
}

export interface HelixStats {
  inflowIncidents: number;
  inflowUser: number;
  inflowAlert: number;
  resolvedIncidents: number;
  resolvedUser: number;
  resolvedAlert: number;
  lowSeverity: number;
  mediumSeverity: number;
  highSeverity: number;
  criticalSeverity: number;
  resolutionRate: number | null;
  changeCausedFailures: number;
  mttrSev1: number | null;
  mttrSev2: number | null;
  mttrSev3: number | null;
  mttrSev4: number | null;
  mttrHours: number | null;
  techMttrHours?: number | null;
  majorIncidents?: number | null;
  backlog?: number | null;
}

/** Incident History breakdown row: incidents raised in the period grouped by one attribute. */
export interface HelixBreakdown {
  name: string;
  inflow: number;
  resolved: number;
  open: number;
  major: number;
  mttrHours: number | null;
  techMttrHours: number | null;
}

export interface HelixIncident {
  number: string;
  product: string | null;
  teamName: string | null;
  assignedGroup: string;
  supplier: string;
  severity: number;
  status: string;
  userAlert: 'User' | 'Alert';
  source: string;
  category: string;
  businessUnit: string;
  major: boolean;
  changeCaused: boolean;
  submittedAt: string;
  resolvedAt: string | null;
  businessHours: number | null;
  techHours: number | null;
}

export interface HelixReport {
  period: Period;
  metrics: Record<string, MetricValue>;
  flow: { week: string; inflowUser: number; inflowAlert: number; resolved: number; backlog: number | null }[];
  severity: { week: string; critical: number; high: number; medium: number; low: number }[];
  months: string[];
  inflowMonths: { current: { month: string; inflow: number }; last: { month: string; inflow: number }; changePct: number | null } | null;
  bySource: (HelixBreakdown & { kind: 'User' | 'Alert' })[];
  bySeverity: (HelixBreakdown & { severity: number })[];
  byGroup: HelixBreakdown[];
  bySupplier: HelixBreakdown[];
  byBusinessUnit: HelixBreakdown[];
  byCategory: HelixBreakdown[];
  incidents: HelixIncident[];
  repos: ({ id: number; name: string; language: string; teamId: number; teamName: string } & HelixStats)[];
  teams: ({ id: number; name: string; group: string; monthly: Record<string, HelixStats | null> } & Partial<HelixStats>)[];
}

export interface SecurityStats {
  openCritical: number;
  openHigh: number;
  criticalRaised: number;
  critical0to3: number;
  critical4to7: number;
  criticalOver7: number;
  criticalPrevBacklog: number;
  criticalOldBacklog: number;
  highRaised: number;
  high0to10: number;
  high11to15: number;
  highOver15: number;
  highPrevBacklog: number;
  highOldBacklog: number;
  slaCompliance: number | null;
  slaBreaches: number;
  backlog: number;
  meanDaysToFix: number | null;
}

export type SecurityToolKey = 'snyk' | 'semgrep' | 'ghas';

export interface SecurityReport {
  period: Period;
  asOf: string | null;
  tools: { key: SecurityToolKey; name: string; description: string; current: SecurityStats | null; previous: SecurityStats | null }[];
  metrics: Record<string, MetricValue>;
  trend: ({ week: string; critical: number } & Record<SecurityToolKey, number>)[];
  repos: ({ id: number; name: string; language: string; teamId: number; teamName: string; tools: Record<SecurityToolKey, SecurityStats | null> } & SecurityStats)[];
  teams: ({ id: number; name: string; group: string; tools?: Record<SecurityToolKey, SecurityStats | null> } & Partial<SecurityStats>)[];
}

export interface TeamDetailResponse {
  team: Team;
  overview: Overview;
  dxi: DxiReport | null;
  git: Record<string, MetricValue>;
  jira: Record<string, MetricValue>;
  sonar: Record<string, MetricValue>;
  helix: Record<string, MetricValue>;
  security: Record<string, MetricValue>;
}

export const UNAUTHORIZED_EVENT = 'dx:unauthorized';

export type Role = 'admin' | 'org_viewer' | 'team_viewer';

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: Role;
  teamId: number | null;
  disabled: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

async function request<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    signal,
    credentials: 'same-origin',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return (res.status === 204 ? null : await res.json()) as T;
}

export const apiGet = <T,>(path: string, signal?: AbortSignal) => request<T>('GET', path, undefined, signal);
export const apiSend = <T,>(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown) => request<T>(method, path, body);

export function useApi<T>(path: string | null) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({
    data: null,
    error: null,
    loading: Boolean(path),
  });

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    apiGet<T>(path, controller.signal)
      .then((data) => setState({ data, error: null, loading: false }))
      .catch((err: Error) => {
        if (err.name !== 'AbortError') setState((s) => ({ ...s, error: err.message, loading: false }));
      });
    return () => controller.abort();
  }, [path]);

  return state;
}
