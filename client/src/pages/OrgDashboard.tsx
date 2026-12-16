import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useApi, type Overview, type TeamRow } from '../lib/api';
import { useFilters } from '../lib/filters';
import { periodLabel } from '../lib/format';
import { useMeta } from '../lib/meta';
import { benchmarkLabel } from '../lib/metrics';
import { Core4Grid } from '../components/Core4Grid';
import { DxiTrendChart, ThroughputChart } from '../components/Charts';
import { TeamComparisonTable } from '../components/TeamComparisonTable';
import { BenchmarkBar } from '../components/BenchmarkBar';
import { Card, ErrorState, Loading, PageHeader } from '../components/ui';

export default function OrgDashboard() {
  const { weeks, team, query } = useFilters();
  const { meta } = useMeta();
  const overview = useApi<Overview>(`/overview${query()}`);
  const teams = useApi<TeamRow[]>(`/teams?weeks=${weeks}`);
  const teamName = team != null ? meta?.teams.find((t) => t.id === team)?.name : null;

  if (overview.error) return <ErrorState message={overview.error} />;
  if (!overview.data) return <Loading />;
  const o = overview.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title={teamName ? `${teamName} overview` : 'Organization overview'}
        subtitle={
          <>
            DX Core 4 · {teamName ?? 'All teams'} · Last {o.period.weeks} weeks ({periodLabel(o.period)}) compared with the previous {o.period.weeks} weeks
          </>
        }
      />

      <Core4Grid metrics={o.metrics} />

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3" title="Throughput" subtitle="Weekly merged pull requests and diffs per engineer">
          <ThroughputChart data={o.throughput} />
        </Card>
        <Card className="lg:col-span-2" title="Developer Experience Index" subtitle="DXI by quarterly snapshot vs. industry benchmarks">
          <DxiTrendChart data={o.dxiTrend} />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card
          className="lg:col-span-3"
          title="Team comparison"
          subtitle="Relative performance across teams; greener is better. Click a column to sort."
          bodyClassName="p-2"
          actions={
            <Link to={`/teams?weeks=${weeks}`} className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800">
              All teams <ArrowRight className="h-3 w-3" />
            </Link>
          }
        >
          {teams.error ? <ErrorState message={teams.error} /> : teams.data ? <TeamComparisonTable rows={teams.data} highlight={team} weeks={weeks} /> : <Loading />}
        </Card>
        <Card
          className="lg:col-span-2"
          title="Top opportunities"
          subtitle={`Drivers furthest below the P75 benchmark · ${o.snapshot?.name ?? ''}`}
          actions={
            <Link to={`/dashboard/dxi${query()}`} className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800">
              Explore <ArrowRight className="h-3 w-3" />
            </Link>
          }
        >
          <ul className="space-y-4">
            {o.opportunities.map((d) => (
              <li key={d.key}>
                <div className="mb-1.5 flex items-baseline justify-between gap-2">
                  <div>
                    <span className="text-sm font-medium text-slate-800">{d.name}</span>
                    <span className="ml-2 text-xs text-slate-400">{d.category}</span>
                  </div>
                  <div className="text-right text-xs tabular-nums">
                    <span className="text-sm font-semibold text-slate-900">{Math.round(d.score ?? 0)}</span>
                    <span className="ml-1.5 text-rose-600">{(d.gap ?? 0).toFixed(1)} vs P75</span>
                  </div>
                </div>
                <BenchmarkBar driver={d} />
                <div className="mt-1 text-[11px] text-slate-400">{benchmarkLabel(d.score, d)}</div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
