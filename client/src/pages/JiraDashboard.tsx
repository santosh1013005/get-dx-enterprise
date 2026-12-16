import { Link } from 'react-router-dom';
import { Area, Bar, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApi, type JiraReport } from '../lib/api';
import { useFilters } from '../lib/filters';
import { fmt, fmtDate, periodLabel } from '../lib/format';
import { JIRA_METRICS, fmtDef, heatClass } from '../lib/metrics';
import { AXIS, TOOLTIP_STYLE } from '../components/Charts';
import { MetricCards } from '../components/MetricCards';
import { Card, ErrorState, Loading, PageHeader } from '../components/ui';

const MIX_COLORS: Record<string, string> = { Stories: '#22c55e', Tasks: '#3b82f6', Bugs: '#ef4444' };
const TEAM_COLUMNS = ['resolvedPerWeek', 'storyPointsPerWeek', 'cycleTimeDays', 'leadTimeDays', 'sayDo', 'scopeCreep', 'blockedPct', 'bugRatio'] as const;

const weekLabel = (w: unknown) => `Week of ${fmtDate(String(w), { day: 'numeric', month: 'short', year: 'numeric' })}`;

function FlowChart({ data }: { data: JiraReport['flow'] }) {
  return (
    <div className="h-72">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -12 }}>
          <defs>
            <linearGradient id="g-resolved" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity={0.25} />
              <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#f1f5f9" vertical={false} />
          <XAxis dataKey="week" tickFormatter={(w: string) => fmtDate(w)} tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} />
          <Tooltip {...TOOLTIP_STYLE} labelFormatter={weekLabel} formatter={(v, name) => [Number(v).toLocaleString(), name]} />
          <Legend itemSorter={null} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          <Area type="monotone" dataKey="resolved" name="Resolved" stroke="#10b981" strokeWidth={2} fill="url(#g-resolved)" />
          <Line type="monotone" dataKey="created" name="Created" stroke="#6366f1" strokeWidth={2} dot={false} strokeDasharray="5 4" />
          <Bar dataKey="bugsCreated" name="Bugs created" fill="#fecaca" radius={[3, 3, 0, 0]} barSize={10} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function IssueMix({ data }: { data: JiraReport['issueMix'] }) {
  const total = data.reduce((a, d) => a + d.count, 0);
  return (
    <div className="flex h-72 flex-col">
      <div className="min-h-0 flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="count" nameKey="type" innerRadius="58%" outerRadius="85%" paddingAngle={2} stroke="none">
              {data.map((d) => (
                <Cell key={d.type} fill={MIX_COLORS[d.type]} />
              ))}
            </Pie>
            <Tooltip {...TOOLTIP_STYLE} formatter={(v, name) => [`${Number(v).toLocaleString()} (${fmt((Number(v) / total) * 100, 'percent')})`, name]} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-2 grid grid-cols-3 gap-2 text-center">
        {data.map((d) => (
          <li key={d.type}>
            <div className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
              <span className="h-2 w-2 rounded-full" style={{ background: MIX_COLORS[d.type] }} />
              {d.type}
            </div>
            <div className="text-sm font-semibold tabular-nums">{d.count.toLocaleString()}</div>
            <div className="text-xs text-slate-400">{fmt(total ? (d.count / total) * 100 : null, 'percent')}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SprintChart({ data }: { data: JiraReport['sprints'] }) {
  const rows = data.map((s) => ({ ...s, label: fmtDate(s.end) }));
  return (
    <div className="h-72">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: -8 }}>
          <CartesianGrid stroke="#f1f5f9" vertical={false} />
          <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} />
          <YAxis yAxisId="pts" tick={AXIS} tickLine={false} axisLine={false} />
          <YAxis yAxisId="pct" orientation="right" domain={[0, 120]} tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(v: number) => `${v}%`} />
          <Tooltip
            {...TOOLTIP_STYLE}
            labelFormatter={(_l, payload) => (payload?.[0]?.payload as { name?: string } | undefined)?.name ?? ''}
            formatter={(v, name) => [name === 'Say/do' ? fmt(Number(v), 'percent') : `${Math.round(Number(v)).toLocaleString()} pts`, name]}
          />
          <Legend itemSorter={null} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          <Bar yAxisId="pts" dataKey="committed" name="Committed" fill="#cbd5e1" radius={[3, 3, 0, 0]} />
          <Bar yAxisId="pts" dataKey="added" name="Added mid-sprint" fill="#fdba74" radius={[3, 3, 0, 0]} />
          <Bar yAxisId="pts" dataKey="completed" name="Completed" fill="#14b8a6" radius={[3, 3, 0, 0]} />
          <Line yAxisId="pct" type="monotone" dataKey="sayDo" name="Say/do" stroke="#0f172a" strokeWidth={2} dot={{ r: 3 }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function JiraDashboard() {
  const { weeks, team, query } = useFilters();
  const { data, error } = useApi<JiraReport>(`/jira${query()}`);
  if (error) return <ErrorState message={error} />;
  if (!data) return <Loading />;

  const ranges = Object.fromEntries(
    TEAM_COLUMNS.map((k) => {
      const vals = data.teams.map((t) => t[k]).filter((v): v is number => v != null);
      return [k, { min: Math.min(...vals), max: Math.max(...vals) }];
    }),
  );
  const growth = data.backlogGrowth ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Jira metrics"
        subtitle={`Issue flow, sprint predictability and quality from ${data.teams.length} Jira project${data.teams.length === 1 ? '' : 's'} · Last ${data.period.weeks} weeks (${periodLabel(data.period)})`}
      />

      <MetricCards
        defs={JIRA_METRICS}
        metrics={data.metrics}
        keys={['resolvedPerWeek', 'cycleTimeDays', 'storyPointsPerWeek', 'sayDo', 'wip', 'blockedPct', 'bugRatio', 'scopeCreep']}
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          title="Created vs. resolved"
          subtitle={
            <>
              Weekly issue flow · backlog {growth > 0 ? 'grew' : 'shrank'} by{' '}
              <span className={growth > 0 ? 'font-medium text-rose-600' : 'font-medium text-emerald-600'}>{Math.abs(growth).toLocaleString()} issues</span> this period
            </>
          }
        >
          <FlowChart data={data.flow} />
        </Card>
        <Card title="Work mix" subtitle="Resolved issues by type">
          <IssueMix data={data.issueMix} />
        </Card>
      </div>

      <Card
        title="Sprint predictability"
        subtitle={`${team ? 'Team sprints' : 'All teams, grouped by sprint'} · committed vs. completed story points · carry-over ${fmt(data.metrics.carryOverPct.value, 'percent')}`}
      >
        <SprintChart data={data.sprints} />
      </Card>

      <Card title="Teams" subtitle="Jira metrics by project · colour shows relative performance" bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-5 py-2.5 text-left font-medium">Team</th>
                {TEAM_COLUMNS.map((k) => (
                  <th key={k} className="px-3 py-2.5 text-right font-medium" title={JIRA_METRICS[k].help}>
                    {JIRA_METRICS[k].label}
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
                    <div className="text-xs text-slate-400">
                      <span className="rounded bg-slate-100 px-1 font-mono text-[10px] text-slate-500">{t.jiraProject}</span> {t.group}
                    </div>
                  </td>
                  {TEAM_COLUMNS.map((k) => (
                    <td key={k} className="px-1.5 py-1.5 text-right">
                      <span className={`block rounded-md px-2 py-1.5 tabular-nums ${heatClass(t[k], ranges[k].min, ranges[k].max, JIRA_METRICS[k].better)}`}>
                        {fmtDef(JIRA_METRICS[k], t[k])}
                      </span>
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
