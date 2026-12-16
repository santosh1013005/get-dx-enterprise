import type { MetricValue } from '../lib/api';
import { fmtDef, type MetricDef } from '../lib/metrics';
import { Delta, Sparkline, StatCard } from './ui';

type Def = MetricDef & { color?: string };

export function MetricCards({
  keys,
  defs,
  metrics,
  spark = true,
}: {
  keys: string[];
  defs: Record<string, Def>;
  metrics: Record<string, MetricValue>;
  spark?: boolean;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {keys.map((key) => {
        const def = defs[key];
        const m = metrics[key];
        if (!def || !m) return null;
        return (
          <StatCard
            key={key}
            label={def.label}
            help={def.help}
            accent={def.color}
            value={fmtDef(def, m.value)}
            delta={<Delta value={m.value} previous={m.previous} kind={def.kind} better={def.better} />}
            footer={spark && m.series?.length ? <Sparkline data={m.series} color={def.color ?? '#6366f1'} /> : undefined}
          />
        );
      })}
    </div>
  );
}
