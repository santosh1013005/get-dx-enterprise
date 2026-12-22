import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Users } from 'lucide-react';
import { useApi, type DriverScore, type TeamDetailResponse } from '../lib/api';
import { useFilters } from '../lib/filters';
import { fmt } from '../lib/format';
import { Core4Grid } from '../components/Core4Grid';
import { DxiTrendChart, ThroughputChart } from '../components/Charts';
import { BenchmarkBar } from '../components/BenchmarkBar';
import { Card, Delta, ErrorState, Loading, PageHeader } from '../components/ui';
import { MetricCards } from '../components/MetricCards';
import { GIT_METRICS, HELIX_METRICS, JIRA_METRICS, SECURITY_METRICS, SONAR_METRICS } from '../lib/metrics';

function DriverList({ drivers }: { drivers: DriverScore[] }) {
  return (
    <ul className="space-y-4">
      {drivers.map((d) => (
        <li key={d.key}>
          <div className="mb-1.5 flex items-baseline justify-between gap-2">
            <span className="text-sm font-medium text-slate-800">{d.name}</span>
            <span className="flex items-center gap-2">
              <span className="text-sm font-semibold tabular-nums">{fmt(d.score, 'score')}</span>
              <Delta value={d.score} previous={d.previous} kind="score" />
            </span>
          </div>
          <BenchmarkBar driver={d} />
        </li>
      ))}
    </ul>
  );
}

export default function TeamDetail() {
  const { id } = useParams();
  const { query, describePeriod } = useFilters();
  const { data, error } = useApi<TeamDetailResponse>(`/teams/${id}${query({ team: null })}`);
  if (error) return <ErrorState message={error} />;
  if (!data) return <Loading />;

  const { team, overview, dxi } = data;
  const ranked = [...(dxi?.drivers ?? [])].sort((a, b) => (b.score ?? 0) - b.p75 - ((a.score ?? 0) - a.p75));

  return (
    <div className="space-y-6">
      <Link to={`/teams${query({ team: null })}`} className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-3 w-3" /> All teams
      </Link>
      <PageHeader
        title={team.name}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{team.group}</span>
            <span>·</span>
            <span>Manager: {team.manager}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <Users className="h-3.5 w-3.5" /> {team.headcount} engineers
            </span>
            <span>·</span>
            <span>
              {describePeriod(overview.period)}
            </span>
          </span>
        }
        actions={
          <Link
            to={`/dashboard/org${query({ team: team.id })}`}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
          >
            View in dashboards
          </Link>
        }
      />

      <Core4Grid metrics={overview.metrics} />

      <section>
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Git</h2>
          <Link to={`/dashboard/git${query({ team: team.id })}`} className="text-xs font-medium text-indigo-600 hover:text-indigo-800">
            Git metrics →
          </Link>
        </div>
        <MetricCards defs={GIT_METRICS} metrics={data.git} keys={['cycleTimeHours', 'pickupHours', 'avgPrSize', 'reviewsPerPr']} />
      </section>

      <section>
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Jira {team.jiraProject && <span className="ml-1 rounded bg-slate-100 px-1 font-mono text-[11px] font-normal text-slate-500">{team.jiraProject}</span>}
          </h2>
          <Link to={`/dashboard/jira${query({ team: team.id })}`} className="text-xs font-medium text-indigo-600 hover:text-indigo-800">
            Jira metrics →
          </Link>
        </div>
        <MetricCards defs={JIRA_METRICS} metrics={data.jira} keys={['resolvedPerWeek', 'cycleTimeDays', 'sayDo', 'bugRatio']} />
      </section>

      {data.sonar.qualityGatePassPct?.value != null && (
        <section>
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Sonar</h2>
            <Link to={`/dashboard/sonar${query({ team: team.id })}`} className="text-xs font-medium text-indigo-600 hover:text-indigo-800">
              Sonar metrics →
            </Link>
          </div>
          <MetricCards defs={SONAR_METRICS} metrics={data.sonar} keys={['qualityGatePassPct', 'coverage', 'bugs', 'vulnerabilities']} />
        </section>
      )}

      {data.helix.inflowIncidents?.value != null && (
        <section>
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Helix</h2>
            <Link to={`/dashboard/helix${query({ team: team.id })}`} className="text-xs font-medium text-indigo-600 hover:text-indigo-800">
              Helix metrics →
            </Link>
          </div>
          <MetricCards defs={HELIX_METRICS} metrics={data.helix} keys={['inflowIncidents', 'resolutionRate', 'criticalSeverity', 'mttrSev2']} />
        </section>
      )}

      {data.security.openCritical?.value != null && (
        <section>
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Security tools</h2>
            <Link to={`/dashboard/security${query({ team: team.id })}`} className="text-xs font-medium text-indigo-600 hover:text-indigo-800">
              Security tools →
            </Link>
          </div>
          <MetricCards defs={SECURITY_METRICS} metrics={data.security} keys={['openCritical', 'openHigh', 'slaCompliance', 'backlog']} />
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3" title="Throughput">
          <ThroughputChart data={overview.throughput} />
        </Card>
        <Card className="lg:col-span-2" title="DXI trend">
          <DxiTrendChart data={overview.dxiTrend} />
        </Card>
      </div>

      {dxi && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Strengths" subtitle={`Drivers furthest above P75 · ${dxi.snapshot.name}`}>
            <DriverList drivers={ranked.slice(0, 5)} />
          </Card>
          <Card title="Opportunities" subtitle={`Drivers furthest below P75 · ${dxi.snapshot.name}`}>
            <DriverList drivers={ranked.slice(-5).reverse()} />
          </Card>
        </div>
      )}
    </div>
  );
}
