import type { DriverScore } from '../lib/api';
import { benchmarkColor } from '../lib/metrics';

export function BenchmarkBar({ driver }: { driver: Pick<DriverScore, 'score' | 'p50' | 'p75' | 'p90'> }) {
  const score = driver.score ?? 0;
  return (
    <div className="relative h-2 w-full rounded-full bg-slate-100" aria-hidden>
      <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${score}%`, background: benchmarkColor(driver.score, driver) }} />
      {(['p50', 'p75', 'p90'] as const).map((p) => (
        <div
          key={p}
          title={`${p.toUpperCase()} benchmark: ${driver[p]}`}
          className="absolute -top-1 h-4 w-px bg-slate-500"
          style={{ left: `${driver[p]}%` }}
        />
      ))}
    </div>
  );
}
