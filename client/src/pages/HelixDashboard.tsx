import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApi, type HelixReport, type HelixStats } from '../lib/api';
import { useFilters } from '../lib/filters';
import { fmt, fmtDate } from '../lib/format';
import { HELIX_METRICS, fmtDef, heatClass } from '../lib/metrics';
import { AXIS, TOOLTIP_STYLE } from '../components/Charts';
import { MetricCards } from '../components/MetricCards';
import { Card, ErrorState, Loading, PageHeader } from '../components/ui';

/** Same metric order as the Helix table in the Engineering Office holistic trend report. */
const MONTHLY_COLUMNS = [
  'inflowIncidents', 'inflowUser', 'inflowAlert', 'resolvedIncidents', 'resolvedUser', 'resolvedAlert', 'lowSeverity', 'mediumSeverity',
  'highSeverity', 'criticalSeverity', 'resolutionRate', 'changeCausedFailures', 'mttrSev1', 'mttrSev2', 'mttrSev3', 'mttrSev4',
] as const satisfies readonly (keyof HelixStats)[];
const TEAM_COLUMNS = ['inflowIncidents', 'criticalSeverity', 'highSeverity', 'resolutionRate', 'changeCausedFailures', 'mttrSev1', 'mttrSev2', 'mttrHours'] as const;
const SEVERITY_SERIES = [
  { key: 'critical', label: 'Critical (Sev1)', color: HELIX_METRICS.criticalSeverity.color },
  { key: 'high', label: 'High (Sev2)', color: HELIX_METRICS.highSeverity.color },
  { key: 'medium', label: 'Medium (Sev3)', color: HELIX_METRICS.mediumSeverity.color },
  { key: 'low', label: 'Low (Sev4)', color: HELIX_METRICS.lowSeverity.color },
] as const;

const weekLabel = (w: unknown) => `Week of ${fmtDate(String(w), { day: 'numeric', month: 'short', year: 'numeric' })}`;
const monthLabel = (m: string) => fmtDate(`${m}-01`, { month: 'short', year: 'numeric' });

function ranges<K extends string>(keys: readonly K[], rows: Partial<Record<K, number | null>>[]) {
  return Object.fromEntries(
    keys.map((k) => {
      const vals = rows.map((r) => r[k]).filter((v): v is number => v != null);
      return [k, { min: Math.min(...vals), max: Math.max(...vals) }];
    }),
  ) as Record<K, { min: number; max: number }>;
}

function FlowChart({ data }: { data: HelixReport['flow'] }) {
  return (
    <div className="h-72">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -12 }}>
          <CartesianGrid stroke="#f1f5f9" vertical={false} />
          <XAxis dataKey="week" tickFormatter={(w: string) => fmtDate(w)} tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
          <Tooltip {...TOOLTIP_STYLE} labelFormatter={weekLabel} formatter={(v, name) => [Number(v).toLocaleString(), name]} />
          <Legend itemSorter={null} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="inflowUser" name="User incidents" stackId="in" fill={HELIX_METRICS.inflowUser.color} />
          <Bar dataKey="inflowAlert" name="Alert incidents" stackId="in" fill={HELIX_METRICS.inflowAlert.color} radius={[3, 3, 0, 0]} />
          <Line type="monotone" dataKey="resolved" name="Resolved" stroke={HELIX_METRICS.resolvedIncidents.color} strokeWidth={2} dot={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function SeverityChart({ data }: { data: HelixReport['severity'] }) {
  return (
    <div className="h-72">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -12 }}>
          <CartesianGrid stroke="#f1f5f9" vertical={false} />
          <XAxis dataKey="week" tickFormatter={(w: string) => fmtDate(w)} tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
          <Tooltip {...TOOLTIP_STYLE} labelFormatter={weekLabel} formatter={(v, name) => [Number(v).toLocaleString(), name]} />
          <Legend itemSorter={null} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          {SEVERITY_SERIES.map((s, i) => (
            <Bar key={s.key} dataKey={s.key} name={s.label} stackId="sev" fill={s.color} radius={i === SEVERITY_SERIES.length - 1 ? [3, 3, 0, 0] : undefined} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function HelixDashboard() {
  const { query, describePeriod } = useFilters();
  const { data, error } = useApi<HelixReport>(`/helix${query()}`);
  const [month, setMonth] = useState<string | null>(null);
  if (error) return <ErrorState message={error} />;
  if (!data) return <Loading />;

  if (!data.repos.length) {
    return (
      <div className="space-y-6">
        <PageHeader title="Helix metrics" subtitle="Incident management from BMC Helix" />
        <Card title="No BMC Helix data">
          <p className="text-sm text-slate-500">There is no BMC Helix incident data for the selected teams and period in the current data source.</p>
        </Card>
      </div>
    );
  }

  const selected = month && data.months.includes(month) ? month : data.months.at(-1)!;
  const monthRows = data.teams.map((t) => ({ team: t, stats: t.monthly[selected] }));
  const monthRanges = ranges(MONTHLY_COLUMNS, monthRows.map((r) => r.stats ?? {}));
  const teamRanges = ranges(TEAM_COLUMNS, data.teams);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Helix metrics"
        subtitle={`Incident management from BMC Helix across ${data.repos.length} service${data.repos.length === 1 ? '' : 's'} · ${describePeriod(data.period)}`}
      />

      <MetricCards
        defs={HELIX_METRICS}
        metrics={data.metrics}
        keys={['inflowIncidents', 'resolvedIncidents', 'resolutionRate', 'changeCausedFailures', 'criticalSeverity', 'highSeverity', 'mttrSev1', 'mttrSev2']}
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Incident flow" subtitle="Weekly inflow by source and incidents resolved">
          <FlowChart data={data.flow} />
        </Card>
        <Card title="Severity mix" subtitle="Weekly inflow by severity">
          <SeverityChart data={data.severity} />
        </Card>
      </div>

      <Card
        title="Monthly by team"
        subtitle="Helix metrics per team for a calendar month · the first and last months may be partial for the selected period"
        actions={
          <div className="flex gap-1">
            {data.months.map((m) => (
              <button
                key={m}
                onClick={() => setMonth(m)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${m === selected ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
              >
                {monthLabel(m)}
              </button>
            ))}
          </div>
        }
        bodyClassName="p-0"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1600px] text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="sticky left-0 bg-slate-50 px-5 py-2.5 text-left font-medium">Team</th>
                {MONTHLY_COLUMNS.map((k) => (
                  <th key={k} className="px-2 py-2.5 text-right font-medium" title={HELIX_METRICS[k].help}>
                    {HELIX_METRICS[k].label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {monthRows.map(({ team, stats }) => (
                <tr key={team.id} className="hover:bg-slate-50/60">
                  <td className="sticky left-0 bg-white px-5 py-2.5">
                    <Link to={`/teams/${team.id}${query({ team: null })}`} className="font-medium text-slate-800 hover:text-indigo-600">
                      {team.name}
                    </Link>
                  </td>
                  {MONTHLY_COLUMNS.map((k) => (
                    <td key={k} className="px-1 py-1.5 text-right">
                      <span className={`block rounded-md px-2 py-1.5 tabular-nums ${heatClass(stats?.[k], monthRanges[k].min, monthRanges[k].max, HELIX_METRICS[k].better)}`}>
                        {fmtDef(HELIX_METRICS[k], stats?.[k])}
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Teams" subtitle="Helix metrics by team for the period · colour shows relative performance" bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-5 py-2.5 text-left font-medium">Team</th>
                {TEAM_COLUMNS.map((k) => (
                  <th key={k} className="px-3 py-2.5 text-right font-medium" title={HELIX_METRICS[k].help}>
                    {HELIX_METRICS[k].label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.teams.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/60">
                  <td className="px-5 py-2.5">
                    <Link to={`/teams/${t.id}${query({ team: null })}`} className="font-medium text-slate-800 hover:text-indigo-600">
                      {t.name}
                    </Link>
                    <div className="text-xs text-slate-400">{t.group}</div>
                  </td>
                  {TEAM_COLUMNS.map((k) => (
                    <td key={k} className="px-1.5 py-1.5 text-right">
                      <span className={`block rounded-md px-2 py-1.5 tabular-nums ${heatClass(t[k], teamRanges[k].min, teamRanges[k].max, HELIX_METRICS[k].better)}`}>
                        {fmtDef(HELIX_METRICS[k], t[k])}
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Services" subtitle="Incidents per service (repository) · most incidents first" bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-5 py-2.5 text-left font-medium">Service</th>
                <th className="px-3 py-2.5 text-left font-medium">Team</th>
                <th className="px-3 py-2.5 text-right font-medium">Inflow (user / alert)</th>
                <th className="px-3 py-2.5 text-right font-medium">Resolved</th>
                <th className="px-3 py-2.5 text-right font-medium">Resolution rate</th>
                <th className="px-3 py-2.5 text-right font-medium">Sev1 / Sev2 / Sev3 / Sev4</th>
                <th className="px-3 py-2.5 text-right font-medium">Change caused</th>
                <th className="px-3 py-2.5 text-right font-medium">MTTR (all)</th>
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
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                    {fmt(r.inflowIncidents, 'int')} <span className="text-xs text-slate-400">({r.inflowUser} / {r.inflowAlert})</span>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{fmt(r.resolvedIncidents, 'int')}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{fmt(r.resolutionRate, 'percent')}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                    <span className={r.criticalSeverity ? 'font-semibold text-rose-600' : ''}>{r.criticalSeverity}</span> / {r.highSeverity} / {r.mediumSeverity} / {r.lowSeverity}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{fmt(r.changeCausedFailures, 'int')}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{fmt(r.mttrHours, 'hours')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
