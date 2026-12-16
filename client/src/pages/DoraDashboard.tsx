import { Link } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApi, type DoraReport } from '../lib/api';
import { useFilters } from '../lib/filters';
import { fmt, fmtDate, periodLabel, type Kind } from '../lib/format';
import { AXIS, TOOLTIP_STYLE } from '../components/Charts';
import { Card, Delta, ErrorState, Loading, PageHeader, StatCard, TierBadge } from '../components/ui';

const DORA: { key: keyof DoraReport['metrics']; label: string; kind: Kind; better: 'up' | 'down'; color: string; help: string }[] = [
  { key: 'deploymentFrequency', label: 'Deployment frequency', kind: 'perDay', better: 'up', color: '#0ea5e9', help: 'Average production deployments per team.' },
  { key: 'leadTimeHours', label: 'Lead time for changes', kind: 'hours', better: 'down', color: '#8b5cf6', help: 'Time from commit to running in production.' },
  { key: 'changeFailureRate', label: 'Change failure rate', kind: 'percent', better: 'down', color: '#f43f5e', help: '% of deployments causing a failure in production.' },
  { key: 'recoveryHours', label: 'Failed deployment recovery time', kind: 'hours', better: 'down', color: '#f59e0b', help: 'Time to restore service after a failed deployment.' },
];

export default function DoraDashboard() {
  const { weeks, query } = useFilters();
  const { data, error } = useApi<DoraReport>(`/dora${query()}`);
  if (error) return <ErrorState message={error} />;
  if (!data) return <Loading />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="DORA metrics"
        subtitle={`Software delivery performance · Last ${data.period.weeks} weeks (${periodLabel(data.period)}) · Tiers per DORA State of DevOps benchmarks`}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {DORA.map((m) => {
          const v = data.metrics[m.key];
          return (
            <StatCard
              key={m.key}
              label={m.label}
              help={m.help}
              accent={m.color}
              value={fmt(v.value, m.kind)}
              delta={<Delta value={v.value} previous={v.previous} kind={m.kind} better={m.better} />}
              footer={
                <div className="flex items-center justify-between text-xs text-slate-500">
                  Performance tier <TierBadge tier={v.tier} />
                </div>
              }
            />
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {DORA.map((m) => (
          <Card key={m.key} title={m.label} subtitle="Weekly trend">
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.metrics[m.key].series} margin={{ top: 4, right: 4, bottom: 0, left: -8 }}>
                  <defs>
                    <linearGradient id={`g-${m.key}`} x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor={m.color} stopOpacity={0.25} />
                      <stop offset="100%" stopColor={m.color} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="week" tickFormatter={(w: string) => fmtDate(w)} tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} />
                  <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(v: number) => (m.kind === 'hours' ? `${Math.round(v)}h` : m.kind === 'percent' ? `${Math.round(v)}%` : v.toFixed(1))} />
                  <Tooltip {...TOOLTIP_STYLE} labelFormatter={(w) => `Week of ${fmtDate(String(w))}`} formatter={(v) => [fmt(v == null ? null : Number(v), m.kind), m.label]} />
                  <Area type="monotone" dataKey="value" stroke={m.color} strokeWidth={2} fill={`url(#g-${m.key})`} connectNulls />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>
        ))}
      </div>

      <Card title="Team performance" subtitle="DORA tier by team for the selected period" bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-5 py-2.5 text-left font-medium">Team</th>
                {DORA.map((m) => (
                  <th key={m.key} className="px-5 py-2.5 text-left font-medium">
                    {m.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.teams.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3">
                    <Link to={`/teams/${t.id}?weeks=${weeks}`} className="font-medium text-slate-800 hover:text-indigo-600">
                      {t.name}
                    </Link>
                    <div className="text-xs text-slate-400">{t.group}</div>
                  </td>
                  {DORA.map((m) => (
                    <td key={m.key} className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <span className="w-20 tabular-nums">{fmt(t.values[m.key], m.kind)}</span>
                        <TierBadge tier={t.tiers[m.key]} />
                      </div>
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
