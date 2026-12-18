import clsx from 'clsx';
import { useEffect, useMemo, useState } from 'react';
import { MessageSquare, ThumbsDown, ThumbsUp, X } from 'lucide-react';
import { useApi, type Comment, type DriverScore, type DxiReport } from '../lib/api';
import { useFilters } from '../lib/filters';
import { fmt, fmtDate } from '../lib/format';
import { useMeta } from '../lib/meta';
import { benchmarkClass, benchmarkLabel } from '../lib/metrics';
import { BenchmarkBar } from '../components/BenchmarkBar';
import { DxiTrendChart } from '../components/Charts';
import { Card, Delta, ErrorState, Loading, PageHeader, StatCard } from '../components/ui';
import type { Overview } from '../lib/api';

export default function DxiDashboard() {
  const { teams, params, setParam } = useFilters();
  const teamParam = teams.join(',');
  const { meta } = useMeta();
  const snapshotParam = params.get('snapshot');
  const q = new URLSearchParams();
  if (snapshotParam) q.set('snapshot', snapshotParam);
  if (teamParam) q.set('team', teamParam);
  const { data, error } = useApi<DxiReport>(`/dxi?${q.toString()}`);
  const trend = useApi<Overview>(`/overview?weeks=4${teamParam ? `&team=${teamParam}` : ''}`);
  const [driver, setDriver] = useState<DriverScore | null>(null);

  useEffect(() => setDriver(null), [snapshotParam, teamParam]);

  const grouped = useMemo(() => {
    const out = new Map<string, DriverScore[]>();
    for (const d of data?.drivers ?? []) out.set(d.category, [...(out.get(d.category) ?? []), d]);
    return [...out.entries()];
  }, [data]);

  if (error) return <ErrorState message={error} />;
  if (!data || !meta) return <Loading />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Developer experience"
        subtitle={`${data.snapshot.name} · closed ${fmtDate(data.snapshot.closedAt, { day: 'numeric', month: 'short', year: 'numeric' })}${data.previousSnapshot ? ` · compared with ${data.previousSnapshot.name}` : ''}`}
        actions={
          <select
            aria-label="Snapshot"
            value={data.snapshot.id}
            onChange={(e) => setParam('snapshot', e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm shadow-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          >
            {[...meta.snapshots].reverse().map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Developer Experience Index"
          help="Average of the 14 DXI drivers, measured as % favourable responses."
          accent="#8b5cf6"
          value={fmt(data.dxi.value, 'score')}
          delta={<Delta value={data.dxi.value} previous={data.dxi.previous} kind="score" />}
          footer={<span className="text-xs text-slate-500">{benchmarkLabel(data.dxi.value, data.dxi)} · P75 benchmark {Math.round(data.dxi.p75)}</span>}
        />
        <StatCard
          label="Participation"
          help="Share of developers who responded to the snapshot."
          value={fmt(data.participation.value, 'percent')}
          delta={<Delta value={data.participation.value} previous={data.participation.previous} kind="percent" />}
          footer={<span className="text-xs text-slate-500">{data.timeSavings.engineers} developers surveyed</span>}
        />
        <StatCard
          label="Value of a 1-point DXI gain"
          help={`DX research: each DXI point ≈ ${data.timeSavings.minutesPerPoint} minutes saved per developer per week.`}
          value={`${fmt(data.timeSavings.hoursPerWeekPerPoint, 'decimal')} hrs`}
          footer={<span className="text-xs text-slate-500">recovered per week across the org</span>}
        />
        <StatCard
          label="Opportunity to reach P75"
          help="Hours per week recovered if DXI reached the P75 industry benchmark."
          value={data.timeSavings.hoursPerWeekAtTarget ? `${fmt(data.timeSavings.hoursPerWeekAtTarget, 'int')} hrs` : 'At target'}
          footer={<span className="text-xs text-slate-500">per week · {fmt((data.timeSavings.hoursPerWeekAtTarget ?? 0) / 40, 'decimal')} FTE equivalent</span>}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Drivers" subtitle="% favourable vs. industry benchmarks (ticks mark P50 / P75 / P90). Select a driver to read comments." bodyClassName="p-0">
          {grouped.map(([category, drivers]) => (
            <div key={category}>
              <div className="border-y border-slate-100 bg-slate-50 px-5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{category}</div>
              <ul className="divide-y divide-slate-100">
                {drivers.map((d) => (
                  <li key={d.key}>
                    <button
                      type="button"
                      onClick={() => setDriver(d)}
                      className={clsx('grid w-full grid-cols-12 items-center gap-3 px-5 py-3 text-left transition hover:bg-slate-50', driver?.key === d.key && 'bg-indigo-50/60')}
                    >
                      <div className="col-span-4">
                        <div className="text-sm font-medium text-slate-800">{d.name}</div>
                        <div className="truncate text-xs text-slate-400" title={d.description}>
                          {d.description}
                        </div>
                      </div>
                      <div className="col-span-4">
                        <BenchmarkBar driver={d} />
                      </div>
                      <div className="col-span-1 text-right text-sm font-semibold tabular-nums">{fmt(d.score, 'score')}</div>
                      <div className="col-span-2 text-right">
                        <Delta value={d.score} previous={d.previous} kind="score" />
                      </div>
                      <div className="col-span-1 flex items-center justify-end gap-1 text-xs text-slate-400">
                        <MessageSquare className="h-3.5 w-3.5" />
                        {d.comments ?? 0}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </Card>

        <div className="space-y-4">
          {driver ? (
            <CommentsPanel snapshotId={data.snapshot.id} driver={driver} team={teamParam} onClose={() => setDriver(null)} />
          ) : (
            <Card title="Outcomes" subtitle="Perception of overall delivery">
              <ul className="space-y-4">
                {data.outcomes.map((d) => (
                  <li key={d.key}>
                    <div className="mb-1.5 flex items-baseline justify-between">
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
            </Card>
          )}
          <Card title="DXI trend" subtitle="By snapshot">
            {trend.data ? <DxiTrendChart data={trend.data.dxiTrend} height={200} /> : <Loading />}
          </Card>
        </div>
      </div>

      {data.heatmap.length > 1 && (
        <Card title="Driver heatmap" subtitle="Team scores coloured by benchmark percentile" bodyClassName="p-2">
          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-1 text-xs">
              <thead>
                <tr>
                  <th className="sticky left-0 bg-white px-2 py-2 text-left font-medium text-slate-500">Team</th>
                  <th className="px-1 py-2 font-medium text-slate-500">DXI</th>
                  {data.drivers.map((d) => (
                    <th key={d.key} className="h-28 w-12 align-bottom font-medium text-slate-500">
                      <div className="mx-auto w-4 rotate-180 whitespace-nowrap [writing-mode:vertical-rl]">{d.name}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.heatmap.map((row) => (
                  <tr key={row.id}>
                    <td className="sticky left-0 whitespace-nowrap bg-white px-2 py-1.5 font-medium text-slate-700">{row.name}</td>
                    <td className={clsx('rounded-md px-2 py-1.5 text-center font-semibold tabular-nums', benchmarkClass(row.dxi, data.dxi))}>{fmt(row.dxi, 'score')}</td>
                    {data.drivers.map((d) => (
                      <td key={d.key} className={clsx('rounded-md px-2 py-1.5 text-center tabular-nums', benchmarkClass(row.scores[d.key], d))} title={`${row.name} · ${d.name}: ${fmt(row.scores[d.key], 'score')}`}>
                        {fmt(row.scores[d.key], 'score')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center gap-3 px-3 pb-2 pt-3 text-[11px] text-slate-500">
            {[
              ['bg-emerald-200', '≥ P90'],
              ['bg-emerald-100', '≥ P75'],
              ['bg-lime-50 ring-1 ring-lime-200', '≥ P50'],
              ['bg-amber-50 ring-1 ring-amber-200', 'Near P50'],
              ['bg-rose-100', 'Below P50'],
            ].map(([cls, label]) => (
              <span key={label} className="flex items-center gap-1.5">
                <span className={clsx('h-3 w-3 rounded', cls)} /> {label}
              </span>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

function CommentsPanel({ snapshotId, driver, team, onClose }: { snapshotId: number; driver: DriverScore; team: string; onClose: () => void }) {
  const q = new URLSearchParams({ driver: driver.key });
  if (team) q.set('team', team);
  const { data, error, loading } = useApi<Comment[]>(`/snapshots/${snapshotId}/comments?${q.toString()}`);

  return (
    <Card
      title={driver.name}
      subtitle={`${driver.category} · score ${fmt(driver.score, 'score')} · ${benchmarkLabel(driver.score, driver)}`}
      actions={
        <button type="button" onClick={onClose} aria-label="Close comments" className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
          <X className="h-4 w-4" />
        </button>
      }
    >
      <p className="mb-4 text-xs text-slate-500">{driver.description}</p>
      {error ? (
        <p className="text-sm text-rose-600">{error}</p>
      ) : loading ? (
        <Loading label="Loading comments…" />
      ) : data && data.length ? (
        <ul className="space-y-3">
          {data.map((c) => (
            <li key={c.id} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
              <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                {c.sentiment === 'positive' ? <ThumbsUp className="h-3 w-3 text-emerald-600" /> : <ThumbsDown className="h-3 w-3 text-rose-600" />}
                {c.teamName}
              </div>
              <p className="text-sm text-slate-700">“{c.body}”</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-500">No comments for this driver.</p>
      )}
    </Card>
  );
}
