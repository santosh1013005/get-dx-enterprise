import type { MetricValue } from '../lib/api';
import { CORE4, fmtMetric, METRICS } from '../lib/metrics';
import { Delta, InfoTip, Sparkline } from './ui';

export function Core4Grid({ metrics }: { metrics: Record<string, MetricValue> }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {CORE4.map((dim) => {
        const primary = metrics[dim.primary];
        const def = METRICS[dim.primary];
        return (
          <section key={dim.key} className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm">
            <header className="border-b border-slate-100 px-5 py-3.5" style={{ boxShadow: `inset 0 3px 0 ${dim.color}` }}>
              <h2 className="text-sm font-semibold text-slate-900">{dim.title}</h2>
              <p className="text-xs text-slate-500">{dim.description}</p>
            </header>
            <div className="px-5 pt-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                {def.label}
                <InfoTip text={def.help} />
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-3xl font-semibold tracking-tight tabular-nums">{fmtMetric(dim.primary, primary?.value)}</span>
                <Delta value={primary?.value ?? null} previous={primary?.previous ?? null} kind={def.kind} better={def.better} />
              </div>
              <div className="mt-2 h-10">{primary?.series && <Sparkline data={primary.series} color={dim.color} />}</div>
            </div>
            <dl className="mt-3 flex-1 divide-y divide-slate-100 border-t border-slate-100 px-5">
              {dim.secondary.map((key) => {
                const m = metrics[key];
                const d = METRICS[key];
                return (
                  <div key={key} className="flex items-center justify-between gap-2 py-2.5">
                    <dt className="flex items-center gap-1 text-xs text-slate-600">
                      {d.label}
                      <InfoTip text={d.help} />
                    </dt>
                    <dd className="flex shrink-0 items-center gap-2 whitespace-nowrap text-sm font-medium tabular-nums">
                      {fmtMetric(key, m?.value)}
                      <Delta value={m?.value ?? null} previous={m?.previous ?? null} kind={d.kind} better={d.better} />
                    </dd>
                  </div>
                );
              })}
            </dl>
          </section>
        );
      })}
    </div>
  );
}
