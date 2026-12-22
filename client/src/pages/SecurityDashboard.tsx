import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Area, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApi, type SecurityReport, type SecurityStats, type SecurityToolKey } from '../lib/api';
import { useFilters } from '../lib/filters';
import { fmt, fmtDate, weekEndLabel } from '../lib/format';
import { SECURITY_METRICS, fmtDef } from '../lib/metrics';
import { AXIS, TOOLTIP_STYLE } from '../components/Charts';
import { MetricCards } from '../components/MetricCards';
import { Card, Delta, ErrorState, Loading, PageHeader } from '../components/ui';

const TOOL_COLOR: Record<SecurityToolKey, string> = { snyk: '#7c3aed', semgrep: '#0d9488', ghas: '#334155' };

type SlaKey = keyof SecurityStats;
/** Same layout as the "Vulnerability SLA - All Teams" tables in the Engineering Office holistic trend report. */
const SLA_GROUPS: { title: string; cols: { key: SlaKey; label: string; tone?: 'amber' | 'red' }[] }[] = [
  {
    title: 'Critical',
    cols: [
      { key: 'critical0to3', label: '0-3 days' },
      { key: 'critical4to7', label: '4-7 days', tone: 'amber' },
      { key: 'criticalOver7', label: '>7 days', tone: 'red' },
      { key: 'criticalPrevBacklog', label: 'Prev. backlog' },
      { key: 'criticalOldBacklog', label: 'Older backlog' },
    ],
  },
  {
    title: 'High',
    cols: [
      { key: 'high0to10', label: '0-10 days' },
      { key: 'high11to15', label: '11-15 days', tone: 'amber' },
      { key: 'highOver15', label: '>15 days', tone: 'red' },
      { key: 'highPrevBacklog', label: 'Prev. backlog' },
      { key: 'highOldBacklog', label: 'Older backlog' },
    ],
  },
];
const TONE = { amber: 'bg-amber-100 text-amber-900 font-semibold', red: 'bg-rose-100 text-rose-900 font-semibold' };

const weekLabel = (w: unknown) => `Week ending ${weekEndLabel(String(w))}`;

function TrendChart({ data, tools }: { data: SecurityReport['trend']; tools: SecurityReport['tools'] }) {
  return (
    <div className="h-72">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -12 }}>
          <CartesianGrid stroke="#f1f5f9" vertical={false} />
          <XAxis dataKey="week" tickFormatter={(w: string) => fmtDate(w)} tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis yAxisId="all" tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
          <YAxis yAxisId="crit" orientation="right" tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
          <Tooltip {...TOOLTIP_STYLE} labelFormatter={weekLabel} formatter={(v, name) => [Number(v).toLocaleString(), name]} />
          <Legend itemSorter={null} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          {tools.map((t) => (
            <Area key={t.key} yAxisId="all" type="monotone" dataKey={t.key} name={`${t.name} (critical + high)`} stackId="open" stroke={TOOL_COLOR[t.key]} fill={TOOL_COLOR[t.key]} fillOpacity={0.25} />
          ))}
          <Line yAxisId="crit" type="monotone" dataKey="critical" name="Critical, all tools (right axis)" stroke={SECURITY_METRICS.openCritical.color} strokeWidth={2} strokeDasharray="5 4" dot={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function ToolCard({ tool }: { tool: SecurityReport['tools'][number] }) {
  const c = tool.current;
  const p = tool.previous;
  const stat = (key: SlaKey) => (
    <div>
      <div className="text-xs text-slate-500">{SECURITY_METRICS[key].label}</div>
      <div className="flex items-baseline gap-2">
        <span className="text-lg font-semibold tabular-nums text-slate-900">{fmtDef(SECURITY_METRICS[key], c?.[key])}</span>
        <Delta value={c?.[key] ?? null} previous={p?.[key] ?? null} kind={SECURITY_METRICS[key].kind} better={SECURITY_METRICS[key].better} />
      </div>
    </div>
  );
  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: TOOL_COLOR[tool.key] }} />
          {tool.name}
        </span>
      }
      subtitle={tool.description}
    >
      {c ? (
        <div className="grid grid-cols-2 gap-3">
          {stat('openCritical')}
          {stat('openHigh')}
          {stat('slaCompliance')}
          {stat('slaBreaches')}
        </div>
      ) : (
        <p className="text-sm text-slate-500">No findings from {tool.name} for the selected teams.</p>
      )}
    </Card>
  );
}

export default function SecurityDashboard() {
  const { query, describePeriod } = useFilters();
  const { data, error } = useApi<SecurityReport>(`/security${query()}`);
  const [tool, setTool] = useState<SecurityToolKey | 'all'>('all');
  if (error) return <ErrorState message={error} />;
  if (!data) return <Loading />;

  if (!data.repos.length) {
    return (
      <div className="space-y-6">
        <PageHeader title="Security tools" subtitle="Vulnerability SLA from Snyk, Semgrep and GitHub Advanced Security" />
        <Card title="No security tool data">
          <p className="text-sm text-slate-500">There are no Snyk, Semgrep or GHAS findings for the selected teams and period in the current data source.</p>
        </Card>
      </div>
    );
  }

  const statsFor = (row: { tools?: Record<SecurityToolKey, SecurityStats | null> } & Partial<SecurityStats>) =>
    tool === 'all' ? (row as Partial<SecurityStats>) : row.tools?.[tool] ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security tools"
        subtitle={`Critical and high findings from Snyk, Semgrep and GHAS across ${data.repos.length} repositor${data.repos.length === 1 ? 'y' : 'ies'} · open as of ${data.asOf ? fmtDate(data.asOf, { day: 'numeric', month: 'short', year: 'numeric' }) : '—'} · ${describePeriod(data.period)}`}
      />

      <MetricCards
        defs={SECURITY_METRICS}
        metrics={data.metrics}
        keys={['openCritical', 'openHigh', 'slaCompliance', 'slaBreaches', 'criticalRaised', 'highRaised', 'backlog', 'meanDaysToFix']}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        {data.tools.map((t) => (
          <ToolCard key={t.key} tool={t} />
        ))}
      </div>

      <Card title="Open findings" subtitle="Open critical and high findings at each week end, by tool">
        <TrendChart data={data.trend} tools={data.tools} />
      </Card>

      <Card
        title="Vulnerability SLA by team"
        subtitle="Findings raised in the period by days to fix (or days open so far), plus findings still open from the previous period and from earlier · SLA: critical ≤ 3 days, high ≤ 10 days"
        actions={
          <div className="flex gap-1">
            {[{ key: 'all' as const, name: 'All tools' }, ...data.tools].map((t) => (
              <button
                key={t.key}
                onClick={() => setTool(t.key)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${t.key === tool ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
              >
                {t.name}
              </button>
            ))}
          </div>
        }
        bodyClassName="p-0"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th rowSpan={2} className="px-5 py-2.5 text-left align-middle font-medium">Team</th>
                {SLA_GROUPS.map((g) => (
                  <th key={g.title} colSpan={g.cols.length} className="border-l border-slate-200 px-3 pt-2.5 text-center font-semibold text-slate-700">
                    {g.title}
                  </th>
                ))}
              </tr>
              <tr>
                {SLA_GROUPS.flatMap((g) =>
                  g.cols.map((c, i) => (
                    <th key={c.key} className={`px-2 py-2 text-right font-medium ${i === 0 ? 'border-l border-slate-200' : ''}`} title={SECURITY_METRICS[c.key].help}>
                      {c.label}
                    </th>
                  )),
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.teams.map((t) => {
                const s = statsFor(t);
                return (
                  <tr key={t.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-2.5">
                      <Link to={`/teams/${t.id}${query({ team: null })}`} className="font-medium text-slate-800 hover:text-indigo-600">
                        {t.name}
                      </Link>
                      <div className="text-xs text-slate-400">{t.group}</div>
                    </td>
                    {SLA_GROUPS.flatMap((g) =>
                      g.cols.map((c, i) => {
                        const v = s?.[c.key] as number | null | undefined;
                        return (
                          <td key={c.key} className={`px-1.5 py-1.5 text-right ${i === 0 ? 'border-l border-slate-100' : ''}`}>
                            <span className={`block rounded-md px-2 py-1.5 tabular-nums ${c.tone && v ? TONE[c.tone] : v == null ? 'text-slate-400' : 'text-slate-700'}`}>
                              {fmt(v, 'int')}
                            </span>
                          </td>
                        );
                      }),
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Repositories" subtitle="Open findings per repository and tool · most open critical findings first" bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-5 py-2.5 text-left font-medium">Repository</th>
                <th className="px-3 py-2.5 text-left font-medium">Team</th>
                {data.tools.map((t) => (
                  <th key={t.key} className="px-3 py-2.5 text-right font-medium" title={`Open critical / high findings from ${t.name}`}>
                    {t.name} (C / H)
                  </th>
                ))}
                <th className="px-3 py-2.5 text-right font-medium">SLA compliance</th>
                <th className="px-3 py-2.5 text-right font-medium">SLA breaches</th>
                <th className="px-3 py-2.5 text-right font-medium">Backlog</th>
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
                  {data.tools.map((t) => {
                    const s = r.tools[t.key];
                    return (
                      <td key={t.key} className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                        {s ? (
                          <>
                            <span className={s.openCritical ? 'font-semibold text-rose-600' : ''}>{s.openCritical}</span> / {s.openHigh}
                          </>
                        ) : (
                          <span className="text-slate-400" title={`${t.name} not enabled`}>—</span>
                        )}
                      </td>
                    );
                  })}
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{fmt(r.slaCompliance, 'percent')}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{fmt(r.slaBreaches, 'int')}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{fmt(r.backlog, 'int')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
