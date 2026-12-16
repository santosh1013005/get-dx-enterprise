import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApi, type GitReport } from '../lib/api';
import { useFilters } from '../lib/filters';
import { fmt, fmtDate, periodLabel } from '../lib/format';
import { GIT_METRICS, fmtDef, heatClass } from '../lib/metrics';
import { AXIS, TOOLTIP_STYLE } from '../components/Charts';
import { MetricCards } from '../components/MetricCards';
import { Card, ErrorState, Loading, PageHeader } from '../components/ui';

const STAGES = [
  { key: 'coding', label: 'Coding', color: GIT_METRICS.codingHours.color },
  { key: 'pickup', label: 'Pickup', color: GIT_METRICS.pickupHours.color },
  { key: 'review', label: 'Review', color: GIT_METRICS.reviewHours.color },
  { key: 'deploy', label: 'Deploy', color: GIT_METRICS.deployHours.color },
] as const;

const TEAM_COLUMNS = ['cycleTimeHours', 'pickupHours', 'reviewHours', 'avgPrSize', 'prsPerWeek', 'commitsPerEngineer', 'unreviewedPct', 'largePrPct'] as const;
const REPO_COLUMNS = ['prsPerWeek', 'cycleTimeHours', 'avgPrSize', 'reviewCommentsPerPr', 'unreviewedPct'] as const;

const weekLabel = (w: unknown) => `Week of ${fmtDate(String(w), { day: 'numeric', month: 'short', year: 'numeric' })}`;

function CycleBreakdown({ data, metrics }: { data: GitReport['cycleBreakdown']; metrics: GitReport['metrics'] }) {
  const total = metrics.cycleTimeHours.value ?? 0;
  return (
    <>
      <div className="mb-4 flex h-3 overflow-hidden rounded-full bg-slate-100">
        {STAGES.map((s) => {
          const v = metrics[`${s.key}Hours`].value ?? 0;
          return <div key={s.key} title={`${s.label}: ${fmt(v, 'hours')}`} style={{ width: `${total ? (v / total) * 100 : 0}%`, background: s.color }} />;
        })}
      </div>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {STAGES.map((s) => {
          const v = metrics[`${s.key}Hours`].value;
          return (
            <div key={s.key}>
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
                {s.label}
              </div>
              <div className="text-sm font-semibold tabular-nums text-slate-900">
                {fmt(v, 'hours')} <span className="text-xs font-normal text-slate-400">({total && v != null ? Math.round((v / total) * 100) : 0}%)</span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="h-60">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -12 }}>
            <CartesianGrid stroke="#f1f5f9" vertical={false} />
            <XAxis dataKey="week" tickFormatter={(w: string) => fmtDate(w)} tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(v: number) => `${Math.round(v)}h`} />
            <Tooltip {...TOOLTIP_STYLE} labelFormatter={weekLabel} formatter={(v, name) => [fmt(Number(v), 'hours'), name]} />
            {STAGES.map((s, i) => (
              <Bar key={s.key} dataKey={s.key} name={s.label} stackId="cycle" fill={s.color} radius={i === STAGES.length - 1 ? [3, 3, 0, 0] : 0} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}

function ActivityChart({ data }: { data: GitReport['activity'] }) {
  return (
    <div className="h-72">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -8 }}>
          <CartesianGrid stroke="#f1f5f9" vertical={false} />
          <XAxis dataKey="week" tickFormatter={(w: string) => fmtDate(w)} tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis yAxisId="left" tick={AXIS} tickLine={false} axisLine={false} />
          <YAxis yAxisId="right" orientation="right" tick={AXIS} tickLine={false} axisLine={false} />
          <Tooltip {...TOOLTIP_STYLE} labelFormatter={weekLabel} formatter={(v, name) => [Number(v).toLocaleString(), name]} />
          <Legend itemSorter={null} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          <Bar yAxisId="left" dataKey="prsOpened" name="PRs opened" fill="#e0e7ff" radius={[3, 3, 0, 0]} />
          <Bar yAxisId="left" dataKey="prsMerged" name="PRs merged" fill="#818cf8" radius={[3, 3, 0, 0]} />
          <Line yAxisId="right" type="monotone" dataKey="commits" name="Commits" stroke="#0f172a" strokeWidth={2} dot={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function GitDashboard() {
  const { weeks, query } = useFilters();
  const { data, error } = useApi<GitReport>(`/git${query()}`);
  if (error) return <ErrorState message={error} />;
  if (!data) return <Loading />;

  const ranges = Object.fromEntries(
    TEAM_COLUMNS.map((k) => {
      const vals = data.teams.map((t) => t[k]).filter((v): v is number => v != null);
      return [k, { min: Math.min(...vals), max: Math.max(...vals) }];
    }),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Git metrics"
        subtitle={`Pull request flow and code review health from ${data.repos.length} repositories · Last ${data.period.weeks} weeks (${periodLabel(data.period)})`}
      />

      <MetricCards
        defs={GIT_METRICS}
        metrics={data.metrics}
        keys={['cycleTimeHours', 'pickupHours', 'reviewHours', 'avgPrSize', 'prsPerWeek', 'commitsPerEngineer', 'unreviewedPct', 'largePrPct']}
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="PR cycle time breakdown" subtitle="Average hours per merged PR spent in each stage">
          <CycleBreakdown data={data.cycleBreakdown} metrics={data.metrics} />
        </Card>
        <Card title="Code activity" subtitle="Weekly pull requests and commits">
          <ActivityChart data={data.activity} />
        </Card>
      </div>

      <Card title="Teams" subtitle="Git metrics by team · colour shows relative performance" bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-5 py-2.5 text-left font-medium">Team</th>
                {TEAM_COLUMNS.map((k) => (
                  <th key={k} className="px-3 py-2.5 text-right font-medium" title={GIT_METRICS[k].help}>
                    {GIT_METRICS[k].label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.teams.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/60">
                  <td className="px-5 py-2.5">
                    <Link to={`/teams/${t.id}?weeks=${weeks}`} className="font-medium text-slate-800 hover:text-indigo-600">
                      {t.name}
                    </Link>
                    <div className="text-xs text-slate-400">{t.group}</div>
                  </td>
                  {TEAM_COLUMNS.map((k) => (
                    <td key={k} className="px-1.5 py-1.5 text-right">
                      <span className={`block rounded-md px-2 py-1.5 tabular-nums ${heatClass(t[k], ranges[k].min, ranges[k].max, GIT_METRICS[k].better)}`}>
                        {fmtDef(GIT_METRICS[k], t[k])}
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Repositories" subtitle="Most active repositories in the selected period" bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-5 py-2.5 text-left font-medium">Repository</th>
                <th className="px-3 py-2.5 text-left font-medium">Team</th>
                {REPO_COLUMNS.map((k) => (
                  <th key={k} className="px-5 py-2.5 text-right font-medium">
                    {GIT_METRICS[k].label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.repos.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-5 py-2.5">
                    <div className="font-mono text-[13px] font-medium text-slate-800">{r.name}</div>
                    <div className="text-xs text-slate-400">{r.language}</div>
                  </td>
                  <td className="px-3 py-2.5 text-slate-600">{r.teamName}</td>
                  {REPO_COLUMNS.map((k) => (
                    <td key={k} className="px-5 py-2.5 text-right tabular-nums text-slate-700">
                      {fmtDef(GIT_METRICS[k], r[k])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
