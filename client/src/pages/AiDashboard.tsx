import { Link } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts';
import { useApi, type AiReport } from '../lib/api';
import { useFilters } from '../lib/filters';
import { fmt, fmtDate, periodLabel } from '../lib/format';
import { AXIS, TOOLTIP_STYLE } from '../components/Charts';
import { Card, Delta, ErrorState, Loading, PageHeader, StatCard } from '../components/ui';

const TOOL_COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6'];

export default function AiDashboard() {
  const { weeks, team, query } = useFilters();
  const { data, error } = useApi<AiReport>(`/ai${query()}`);
  if (error) return <ErrorState message={error} />;
  if (!data) return <Loading />;
  const m = data.metrics;

  return (
    <div className="space-y-6">
      <PageHeader title="AI impact" subtitle={`Adoption and impact of AI coding tools · Last ${data.period.weeks} weeks (${periodLabel(data.period)})`} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Weekly adoption" help="% of engineers using at least one AI tool each week." accent="#6366f1" value={fmt(m.adoption.value, 'percent')} delta={<Delta value={m.adoption.value} previous={m.adoption.previous} kind="percent" />} />
        <StatCard label="Weekly active users" help="Average engineers using AI tools per week." accent="#0ea5e9" value={fmt(m.weeklyActiveUsers.value, 'int')} delta={<Delta value={m.weeklyActiveUsers.value} previous={m.weeklyActiveUsers.previous} kind="int" />} />
        <StatCard label="Time saved" help="Self-reported hours saved across all AI tools in the period." accent="#10b981" value={`${fmt(m.timeSavedHours.value, 'int')} hrs`} delta={<Delta value={m.timeSavedHours.value} previous={m.timeSavedHours.previous} kind="int" />} footer={<span className="text-xs text-slate-500">≈ {fmt((m.timeSavedHours.value ?? 0) / 40, 'decimal')} FTE-weeks</span>} />
        <StatCard label="Hours saved per user" help="Average hours saved per active AI user per week." accent="#f59e0b" value={`${fmt(m.hoursPerUserPerWeek.value, 'decimal')} hrs / wk`} delta={<Delta value={m.hoursPerUserPerWeek.value} previous={m.hoursPerUserPerWeek.previous} kind="decimal" />} />
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3" title="Weekly active users by tool" subtitle="Engineers may use more than one tool">
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.usageByWeek} margin={{ top: 4, right: 4, bottom: 0, left: -12 }}>
                <CartesianGrid stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="week" tickFormatter={(w: string) => fmtDate(w)} tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} />
                <YAxis tick={AXIS} tickLine={false} axisLine={false} />
                <Tooltip {...TOOLTIP_STYLE} labelFormatter={(w) => `Week of ${fmtDate(String(w))}`} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                {data.tools.map((tool, i) => (
                  <Area key={tool} type="monotone" dataKey={tool} stroke={TOOL_COLORS[i % TOOL_COLORS.length]} strokeWidth={2} fill={TOOL_COLORS[i % TOOL_COLORS.length]} fillOpacity={0.08} />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="lg:col-span-2" title="Tool breakdown" bodyClassName="p-0">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-5 py-2.5 text-left font-medium">Tool</th>
                <th className="px-3 py-2.5 text-right font-medium">WAU</th>
                <th className="px-3 py-2.5 text-right font-medium">Hrs saved</th>
                <th className="px-5 py-2.5 text-right font-medium">Hrs / user / wk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.toolSummary.map((t) => (
                <tr key={t.tool}>
                  <td className="px-5 py-3 font-medium text-slate-800">
                    <span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ background: TOOL_COLORS[data.tools.indexOf(t.tool) % TOOL_COLORS.length] }} />
                    {t.tool}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">{fmt(t.weeklyActiveUsers, 'int')}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{fmt(t.timeSavedHours, 'int')}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{fmt(t.hoursPerUserPerWeek, 'decimal')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-2" title="Adoption vs. throughput" subtitle="Each point is a team">
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 8, right: 12, bottom: 16, left: -8 }}>
                <CartesianGrid stroke="#f1f5f9" />
                <XAxis type="number" dataKey="adoption" name="AI adoption" unit="%" tick={AXIS} domain={['auto', 'auto']} label={{ value: 'AI adoption (%)', position: 'insideBottom', offset: -8, fontSize: 11, fill: '#64748b' }} />
                <YAxis type="number" dataKey="prsPerEngineer" name="Diffs / eng" tick={AXIS} domain={['auto', 'auto']} />
                <ZAxis range={[80, 80]} />
                <Tooltip
                  {...TOOLTIP_STYLE}
                  content={({ payload }) => {
                    const p = payload?.[0]?.payload as AiReport['teams'][number] | undefined;
                    if (!p) return null;
                    return (
                      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow">
                        <div className="font-semibold">{p.name}</div>
                        <div>AI adoption: {fmt(p.adoption, 'percent')}</div>
                        <div>Diffs / eng: {fmt(p.prsPerEngineer, 'decimal')}</div>
                      </div>
                    );
                  }}
                />
                <Scatter data={data.teams} fill="#6366f1" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="lg:col-span-3" title="Adoption by team" bodyClassName="p-0">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-5 py-2.5 text-left font-medium">Team</th>
                <th className="w-1/3 px-3 py-2.5 text-left font-medium">Adoption</th>
                <th className="px-3 py-2.5 text-right font-medium">WAU</th>
                <th className="px-5 py-2.5 text-right font-medium">Hrs saved / dev / wk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[...data.teams]
                .sort((a, b) => (b.adoption ?? 0) - (a.adoption ?? 0))
                .map((t) => (
                  <tr key={t.id} className={team === t.id ? 'bg-indigo-50/60' : 'hover:bg-slate-50'}>
                    <td className="px-5 py-2.5">
                      <Link to={`/teams/${t.id}?weeks=${weeks}`} className="font-medium text-slate-800 hover:text-indigo-600">
                        {t.name}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-indigo-500" style={{ width: `${t.adoption ?? 0}%` }} />
                        </div>
                        <span className="w-12 text-right text-xs tabular-nums">{fmt(t.adoption, 'percent')}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{fmt(t.weeklyActiveUsers, 'int')}</td>
                    <td className="px-5 py-2.5 text-right tabular-nums">{fmt(t.hoursSavedPerDev, 'decimal')}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}
