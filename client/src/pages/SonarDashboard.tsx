import { Link } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApi, type SonarReport } from '../lib/api';
import { useFilters } from '../lib/filters';
import { fmt, fmtDate, ratingLetter, weekEndLabel } from '../lib/format';
import { SONAR_METRICS, fmtDef, heatClass } from '../lib/metrics';
import { AXIS, TOOLTIP_STYLE } from '../components/Charts';
import { MetricCards } from '../components/MetricCards';
import { Card, ErrorState, Loading, PageHeader } from '../components/ui';

const TEAM_COLUMNS = ['qualityGatePassPct', 'coverage', 'duplications', 'bugs', 'vulnerabilities', 'codeSmells', 'securityHotspots', 'techDebtDays'] as const;
const RATING_COLUMNS = ['reliabilityRating', 'securityRating', 'maintainabilityRating'] as const;
const ISSUE_SERIES = [
  { key: 'codeSmells', label: 'Code smells', color: SONAR_METRICS.codeSmells.color, axis: 'smells' },
  { key: 'bugs', label: 'Bugs', color: SONAR_METRICS.bugs.color, axis: 'issues' },
  { key: 'vulnerabilities', label: 'Vulnerabilities', color: SONAR_METRICS.vulnerabilities.color, axis: 'issues' },
  { key: 'securityHotspots', label: 'Hotspots to review', color: SONAR_METRICS.securityHotspots.color, axis: 'issues' },
] as const;

const RATING_CLASS: Record<string, string> = {
  A: 'bg-emerald-500 text-white',
  B: 'bg-lime-500 text-white',
  C: 'bg-amber-400 text-white',
  D: 'bg-orange-500 text-white',
  E: 'bg-rose-600 text-white',
};

const weekLabel = (w: unknown) => `Week of ${fmtDate(String(w), { day: 'numeric', month: 'short', year: 'numeric' })}`;

function Rating({ value }: { value: number | null | undefined }) {
  if (value == null) return <span className="text-slate-400">—</span>;
  const letter = ratingLetter(value);
  return (
    <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${RATING_CLASS[letter]}`} title={`${letter} (${value.toFixed(1)})`}>
      {letter}
    </span>
  );
}

function GateBadge({ status }: { status: 'passed' | 'failed' }) {
  return status === 'passed' ? (
    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">Passed</span>
  ) : (
    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-800">Failed</span>
  );
}

function IssuesChart({ data }: { data: SonarReport['issues'] }) {
  return (
    <div className="h-72">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -4 }}>
          <CartesianGrid stroke="#f1f5f9" vertical={false} />
          <XAxis dataKey="week" tickFormatter={(w: string) => fmtDate(w)} tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis yAxisId="issues" tick={AXIS} tickLine={false} axisLine={false} />
          <YAxis yAxisId="smells" orientation="right" tick={AXIS} tickLine={false} axisLine={false} />
          <Tooltip {...TOOLTIP_STYLE} labelFormatter={weekLabel} formatter={(v, name) => [Number(v).toLocaleString(), name]} />
          <Legend itemSorter={null} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          {ISSUE_SERIES.map((s) => (
            <Line
              key={s.key}
              yAxisId={s.axis}
              type="monotone"
              dataKey={s.key}
              name={s.axis === 'smells' ? `${s.label} (right axis)` : s.label}
              stroke={s.color}
              strokeWidth={2}
              strokeDasharray={s.axis === 'smells' ? '5 4' : undefined}
              dot={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function CoverageChart({ data }: { data: SonarReport['coverage'] }) {
  return (
    <div className="h-72">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -12 }}>
          <defs>
            <linearGradient id="g-coverage" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={SONAR_METRICS.coverage.color} stopOpacity={0.25} />
              <stop offset="100%" stopColor={SONAR_METRICS.coverage.color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#f1f5f9" vertical={false} />
          <XAxis dataKey="week" tickFormatter={(w: string) => fmtDate(w)} tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis domain={[0, 100]} tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(v: number) => `${v}%`} />
          <Tooltip {...TOOLTIP_STYLE} labelFormatter={weekLabel} formatter={(v, name) => [fmt(Number(v), 'percent'), name]} />
          <Legend itemSorter={null} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          <Area type="monotone" dataKey="coverage" name="Coverage" stroke={SONAR_METRICS.coverage.color} strokeWidth={2} fill="url(#g-coverage)" />
          <Area type="monotone" dataKey="duplications" name="Duplications" stroke={SONAR_METRICS.duplications.color} strokeWidth={2} fill="none" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function SonarDashboard() {
  const { query, describePeriod } = useFilters();
  const { data, error } = useApi<SonarReport>(`/sonar${query()}`);
  if (error) return <ErrorState message={error} />;
  if (!data) return <Loading />;

  if (!data.repos.length) {
    return (
      <div className="space-y-6">
        <PageHeader title="Sonar metrics" subtitle="Code quality and security from SonarQube" />
        <Card title="No SonarQube data">
          <p className="text-sm text-slate-500">There is no SonarQube analysis data for the selected teams and period in the           current data source.</p>
                  </Card>
                </div>
    );
  }

  const ranges = Object.fromEntries(
    TEAM_COLUMNS.map((k) => {
      const vals = data.teams.map((t) => t[k]).filter((v): v is number => v != null);
      return [k, { min: Math.min(...vals), max: Math.max(...vals) }];
    }),
  );
  const failing = data.repos.filter((r) => r.qualityGate === 'failed').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sonar metrics"
        subtitle={`Code quality and security from ${data.repos.length} SonarQube project${data.repos.length === 1 ? '' : 's'} · state as of ${data.asOf ? weekEndLabel(data.asOf) : '—'} · trends ${describePeriod(data.period)}`}
      />

      <MetricCards
        defs={SONAR_METRICS}
        metrics={data.metrics}
        keys={['qualityGatePassPct', 'coverage', 'duplications', 'techDebtDays', 'bugs', 'vulnerabilities', 'codeSmells', 'securityHotspots']}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        {RATING_COLUMNS.map((k) => {
          const m = data.metrics[k];
          return (
            <Card key={k} title={SONAR_METRICS[k].label} subtitle={SONAR_METRICS[k].help}>
              <div className="flex items-center gap-3">
                <span className="scale-150">
                  <Rating value={m.value} />
                </span>
                <span className="ml-2 text-xs text-slate-500">
                  {m.previous != null ? `Previously ${ratingLetter(m.previous)}` : ''}
                  {k === 'securityRating' && data.metrics.hotspotsReviewedPct.value != null
                    ? ` · ${fmt(data.metrics.hotspotsReviewedPct.value, 'percent')} of hotspots reviewed`
                    : ''}
                  {k === 'maintainabilityRating' ? ` · debt ratio ${fmt(data.metrics.debtRatio.value, 'percent')}` : ''}
                </span>
              </div>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Open issues" subtitle="Weekly open issues across projects">
          <IssuesChart data={data.issues} />
        </Card>
        <Card title="Coverage and duplications" subtitle="Weekly, weighted by lines of code">
          <CoverageChart data={data.coverage} />
        </Card>
      </div>

      <Card title="Teams" subtitle="Sonar metrics by team · colour shows relative performance" bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-5 py-2.5 text-left font-medium">Team</th>
                {TEAM_COLUMNS.map((k) => (
                  <th key={k} className="px-3 py-2.5 text-right font-medium" title={SONAR_METRICS[k].help}>
                    {SONAR_METRICS[k].label}
                  </th>
                ))}
                {RATING_COLUMNS.map((k) => (
                  <th key={k} className="px-3 py-2.5 text-center font-medium" title={SONAR_METRICS[k].help}>
                    {SONAR_METRICS[k].label.replace(' rating', '')}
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
                      <span className={`block rounded-md px-2 py-1.5 tabular-nums ${heatClass(t[k], ranges[k].min, ranges[k].max, SONAR_METRICS[k].better)}`}>
                        {fmtDef(SONAR_METRICS[k], t[k])}
                      </span>
                    </td>
                  ))}
                  {RATING_COLUMNS.map((k) => (
                    <td key={k} className="px-3 py-1.5 text-center">
                      <Rating value={t[k]} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Projects" subtitle={`${failing} of ${data.repos.length} projects failing the quality gate · failing projects first`} bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-5 py-2.5 text-left font-medium">Project</th>
                <th className="px-3 py-2.5 text-left font-medium">Team</th>
                <th className="px-3 py-2.5 text-left font-medium">Quality gate</th>
                <th className="px-3 py-2.5 text-right font-medium">Lines</th>
                <th className="px-3 py-2.5 text-right font-medium">Coverage</th>
                <th className="px-3 py-2.5 text-right font-medium">Duplications</th>
                <th className="px-3 py-2.5 text-right font-medium">Bugs</th>
                <th className="px-3 py-2.5 text-right font-medium">Vulnerabilities</th>
                <th className="px-3 py-2.5 text-right font-medium">Code smells</th>
                <th className="px-3 py-2.5 text-center font-medium">Ratings (R / S / M)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.repos.map((r) => {
                const covChange = r.coverage != null && r.previousCoverage != null ? r.coverage - r.previousCoverage : null;
                return (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-5 py-2.5">
                      <div className="font-mono text-[13px] font-medium text-slate-800">{r.name}</div>
                      <div className="text-xs text-slate-400">{r.language}</div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">{r.teamName}</td>
                    <td className="px-3 py-2.5">
                      <GateBadge status={r.qualityGate} />
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{fmt(r.ncloc, 'int')}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                      {fmt(r.coverage, 'percent')}
                      {covChange != null && Math.abs(covChange) >= 0.1 && (
                        <span className={`ml-1 text-xs ${covChange > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                          {covChange > 0 ? '▲' : '▼'}
                          {Math.abs(covChange).toFixed(1)}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{fmt(r.duplications, 'percent')}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{fmt(r.bugs, 'int')}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{fmt(r.vulnerabilities, 'int')}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{fmt(r.codeSmells, 'int')}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex justify-center gap-1">
                        <Rating value={r.reliabilityRating} />
                        <Rating value={r.securityRating} />
                        <Rating value={r.maintainabilityRating} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
