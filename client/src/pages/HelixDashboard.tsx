import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApi, type HelixBreakdown, type HelixIncident, type HelixReport, type HelixStats } from '../lib/api';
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
const TEAM_COLUMNS = ['inflowIncidents', 'criticalSeverity', 'highSeverity', 'majorIncidents', 'resolutionRate', 'backlog', 'changeCausedFailures', 'mttrSev1', 'mttrSev2', 'mttrHours', 'techMttrHours'] as const;
const SEVERITY_LABELS = ['Critical', 'High', 'Medium', 'Low'];
const SEVERITY_COLORS = ['#e11d48', '#f97316', '#f59e0b', '#94a3b8'];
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
          <Line type="monotone" dataKey="backlog" name="Open backlog" stroke={HELIX_METRICS.backlog.color} strokeWidth={2} strokeDasharray="5 3" dot={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Horizontal bars of inflow and resolved incidents per group (reported source, assigned group, ...). */
function BreakdownBars({ data, height }: { data: HelixBreakdown[]; height?: number }) {
  return (
    <div style={{ height: height ?? Math.max(160, data.length * 30 + 40) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, bottom: 0, left: 8 }}>
          <CartesianGrid stroke="#f1f5f9" horizontal={false} />
          <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
          <YAxis type="category" dataKey="name" tick={AXIS} tickLine={false} axisLine={false} width={150} interval={0} />
          <Tooltip {...TOOLTIP_STYLE} formatter={(v, name) => [Number(v).toLocaleString(), name]} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="inflow" name="Inflow" fill={HELIX_METRICS.inflowIncidents.color} radius={[0, 3, 3, 0]} />
          <Bar dataKey="resolved" name="Resolved" fill={HELIX_METRICS.resolvedIncidents.color} radius={[0, 3, 3, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Incident History style table: inflow, resolved, open and business/tech MTTR per group. */
function BreakdownTable<T extends HelixBreakdown>({ label, rows, extra }: { label: string; rows: T[]; extra?: (r: T) => ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-xs text-slate-500">
          <tr>
            <th className="px-4 py-2 text-left font-medium">{label}</th>
            <th className="px-2 py-2 text-right font-medium">Inflow</th>
            <th className="px-2 py-2 text-right font-medium">Resolved</th>
            <th className="px-2 py-2 text-right font-medium">Open</th>
            <th className="px-2 py-2 text-right font-medium" title={HELIX_METRICS.mttrHours.help}>Business MTTR</th>
            <th className="px-4 py-2 text-right font-medium" title={HELIX_METRICS.techMttrHours.help}>Tech MTTR</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r) => (
            <tr key={r.name} className="hover:bg-slate-50">
              <td className="px-4 py-2 text-slate-800">
                {r.name} {extra?.(r)}
              </td>
              <td className="px-2 py-2 text-right tabular-nums text-slate-700">{fmt(r.inflow, 'int')}</td>
              <td className="px-2 py-2 text-right tabular-nums text-slate-700">{fmt(r.resolved, 'int')}</td>
              <td className="px-2 py-2 text-right tabular-nums text-slate-700">{fmt(r.open, 'int')}</td>
              <td className="px-2 py-2 text-right tabular-nums text-slate-700">{fmt(r.mttrHours, 'hours')}</td>
              <td className="px-4 py-2 text-right tabular-nums text-slate-700">{fmt(r.techMttrHours, 'hours')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const KindBadge = ({ kind }: { kind: 'User' | 'Alert' }) => (
  <span className={`ml-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${kind === 'Alert' ? 'bg-purple-50 text-purple-700' : 'bg-orange-50 text-orange-700'}`}>{kind}</span>
);

const fmtDateTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) : '—';

function FilterSelect({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center gap-1.5 text-xs text-slate-500">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700">
        <option value="">All</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Incident summary table (Incident History report) with Severity, Status, User/Alert and Supplier filters. */
function IncidentTable({ incidents }: { incidents: HelixIncident[] }) {
  const [filters, setFilters] = useState({ severity: '', status: '', userAlert: '', supplier: '' });
  const options = useMemo(() => {
    const uniq = (f: (i: HelixIncident) => string) => [...new Set(incidents.map(f))].sort();
    return { status: uniq((i) => i.status), supplier: uniq((i) => i.supplier) };
  }, [incidents]);
  const rows = incidents.filter(
    (i) =>
      (!filters.severity || SEVERITY_LABELS[i.severity - 1] === filters.severity) &&
      (!filters.status || i.status === filters.status) &&
      (!filters.userAlert || i.userAlert === filters.userAlert) &&
      (!filters.supplier || i.supplier === filters.supplier),
  );
  const set = (k: keyof typeof filters) => (v: string) => setFilters((f) => ({ ...f, [k]: v }));
  return (
    <Card
      title="Incident summary"
      subtitle={`Most recent ${incidents.length} incidents raised in the period · ${rows.length} shown`}
      actions={
        <div className="flex flex-wrap gap-3">
          <FilterSelect label="Severity" value={filters.severity} options={SEVERITY_LABELS} onChange={set('severity')} />
          <FilterSelect label="Status" value={filters.status} options={options.status} onChange={set('status')} />
          <FilterSelect label="User/Alert" value={filters.userAlert} options={['User', 'Alert']} onChange={set('userAlert')} />
          <FilterSelect label="Supplier" value={filters.supplier} options={options.supplier} onChange={set('supplier')} />
        </div>
      }
      bodyClassName="p-0"
    >
      <div className="max-h-[520px] overflow-auto">
        <table className="w-full min-w-[1400px] text-sm">
          <thead className="sticky top-0 bg-slate-50 text-xs text-slate-500">
            <tr>
              {['Incident', 'Product', 'Assigned group', 'Supplier', 'Priority', 'Status', 'User/Alert', 'Reported source', 'Category', 'Business unit', 'Submitted', 'Last resolved'].map((h) => (
                <th key={h} className="px-3 py-2.5 text-left font-medium first:pl-5">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((i) => (
              <tr key={i.number} className="hover:bg-slate-50">
                <td className="px-3 py-2 pl-5 font-mono text-[12px] text-slate-800">
                  {i.number}
                  {i.major && <span className="ml-1.5 rounded bg-rose-50 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-rose-700">Major</span>}
                </td>
                <td className="px-3 py-2 font-mono text-[12px] text-slate-700">{i.product}</td>
                <td className="px-3 py-2 text-slate-700">{i.assignedGroup}</td>
                <td className="px-3 py-2 text-slate-600">{i.supplier}</td>
                <td className="px-3 py-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-700">
                    <span className="h-2 w-2 rounded-full" style={{ background: SEVERITY_COLORS[i.severity - 1] }} />
                    {SEVERITY_LABELS[i.severity - 1]}
                  </span>
                </td>
                <td className="px-3 py-2 text-slate-700">{i.status}</td>
                <td className="px-3 py-2 text-slate-600">{i.userAlert}</td>
                <td className="px-3 py-2 text-slate-600">{i.source}</td>
                <td className="px-3 py-2 text-slate-600">{i.category}</td>
                <td className="px-3 py-2 text-slate-600">{i.businessUnit}</td>
                <td className="px-3 py-2 tabular-nums text-slate-600">{fmtDateTime(i.submittedAt)}</td>
                <td className="px-3 py-2 tabular-nums text-slate-600">{fmtDateTime(i.resolvedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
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
      <MetricCards defs={HELIX_METRICS} metrics={data.metrics} keys={['backlog', 'majorIncidents', 'mttrHours', 'techMttrHours']} />

      {data.inflowMonths && (
        <Card title="Total inflow: current vs last month" subtitle="Incidents raised in the calendar month containing the end of the period (to date) and in the month before">
          <div className="grid gap-4 sm:grid-cols-3">
            {[data.inflowMonths.current, data.inflowMonths.last].map((m, n) => (
              <div key={m.month}>
                <div className="text-xs font-medium uppercase tracking-wide text-slate-400">{n === 0 ? 'Current month' : 'Last month'} · {monthLabel(m.month)}</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{fmt(m.inflow, 'int')}</div>
              </div>
            ))}
            <div>
              <div className="text-xs font-medium uppercase tracking-wide text-slate-400">Change</div>
              <div className={`mt-1 text-2xl font-semibold tabular-nums ${(data.inflowMonths.changePct ?? 0) > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                {data.inflowMonths.changePct == null ? '—' : `${data.inflowMonths.changePct > 0 ? '+' : ''}${data.inflowMonths.changePct.toFixed(1)}%`}
              </div>
            </div>
          </div>
        </Card>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Inflow vs resolved vs backlog" subtitle="Weekly inflow by origin, incidents resolved and open backlog at each week end">
          <FlowChart data={data.flow} />
        </Card>
        <Card title="Severity mix" subtitle="Weekly inflow by severity">
          <SeverityChart data={data.severity} />
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Inflow and resolved by reported source" subtitle="Alert sources (Pagerduty, Netcool, Ignio) and user channels">
          <BreakdownBars data={data.bySource} />
        </Card>
        <Card title="Incidents by assigned group" subtitle="Helix support groups the incidents were assigned to">
          <BreakdownBars data={data.byGroup} />
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Resolved by severity" subtitle="Business MTTR (submitted to resolved) vs tech MTTR (supplier restore time)" bodyClassName="p-0">
          <BreakdownTable
            label="Severity"
            rows={data.bySeverity}
            extra={(r) => (r.major ? <span className="ml-1 text-xs text-rose-600">({r.major} major)</span> : null)}
          />
        </Card>
        <Card title="Resolved by reported source" subtitle="Business and tech MTTR per source" bodyClassName="p-0">
          <BreakdownTable label="Reported source" rows={data.bySource} extra={(r) => <KindBadge kind={r.kind} />} />
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="By supplier" subtitle="Assigned support organisation" bodyClassName="p-0">
          <BreakdownTable label="Supplier" rows={data.bySupplier} />
        </Card>
        <Card title="By impacted business unit" bodyClassName="p-0">
          <BreakdownTable label="Business unit" rows={data.byBusinessUnit} />
        </Card>
        <Card title="By category" subtitle="App / Hardware / Others" bodyClassName="p-0">
          <BreakdownTable label="Category" rows={data.byCategory} />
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
                <th className="px-3 py-2.5 text-right font-medium">Open backlog</th>
                <th className="px-3 py-2.5 text-right font-medium">Business MTTR</th>
                <th className="px-3 py-2.5 text-right font-medium">Tech MTTR</th>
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
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{fmt(r.backlog, 'int')}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{fmt(r.mttrHours, 'hours')}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{fmt(r.techMttrHours, 'hours')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {data.incidents.length > 0 && <IncidentTable incidents={data.incidents} />}
    </div>
  );
}
