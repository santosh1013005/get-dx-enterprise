import { Link } from 'react-router-dom';
import { Users } from 'lucide-react';
import { useApi, type TeamRow } from '../lib/api';
import { useFilters } from '../lib/filters';
import { rangeLabel } from '../lib/dateRange';
import { fmtMetric, METRICS } from '../lib/metrics';
import { Delta, ErrorState, Loading, PageHeader } from '../components/ui';

const CARD_METRICS = ['dxi', 'prsPerEngineer', 'changeFailureRate', 'leadTimeHours'];

export default function TeamsPage() {
  const { range, query } = useFilters();
  const { data, error } = useApi<TeamRow[]>(`/teams${query()}`);
  if (error) return <ErrorState message={error} />;
  if (!data) return <Loading />;

  const groups = [...new Set(data.map((t) => t.group))];
  const engineers = data.reduce((a, t) => a + t.headcount, 0);

  return (
    <div className="space-y-8">
      <PageHeader title="Teams" subtitle={`${data.length} teams · ${engineers} engineers · ${groups.length} groups · ${range.kind === 'weeks' ? rangeLabel(range).toLowerCase() : rangeLabel(range)}`} />
      {groups.map((g) => (
        <section key={g}>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">{g}</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data
              .filter((t) => t.group === g)
              .map((t) => (
                <Link
                  key={t.id}
                  to={`/teams/${t.id}${query({ team: null })}`}
                  className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 hover:shadow-md"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-semibold text-slate-900 group-hover:text-indigo-700">{t.name}</h3>
                      <p className="text-xs text-slate-500">Managed by {t.manager}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                      <Users className="h-3 w-3" /> {t.headcount}
                    </span>
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-3">
                    {CARD_METRICS.map((k) => {
                      const def = METRICS[k];
                      const m = t.metrics[k];
                      return (
                        <div key={k} className="rounded-lg bg-slate-50 px-3 py-2">
                          <dt className="text-[11px] text-slate-500">{def.label}</dt>
                          <dd className="mt-0.5 flex items-center justify-between gap-1">
                            <span className="text-sm font-semibold tabular-nums">{fmtMetric(k, m.value).replace(' / wk', '')}</span>
                            <Delta value={m.value} previous={m.previous} kind={def.kind} better={def.better} />
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                </Link>
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}
