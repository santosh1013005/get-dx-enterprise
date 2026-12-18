import clsx from 'clsx';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { TeamRow } from '../lib/api';
import { fmtMetric, heatClass, METRICS } from '../lib/metrics';

const COLUMNS = ['dxi', 'prsPerEngineer', 'leadTimeHours', 'deploysPerWeek', 'changeFailureRate', 'recoveryHours', 'newCapabilityPct', 'aiAdoption'];
const SHORT: Record<string, string> = {
  dxi: 'DXI',
  prsPerEngineer: 'Diffs / eng',
  leadTimeHours: 'Lead time',
  deploysPerWeek: 'Deploys / wk',
  changeFailureRate: 'CFR',
  recoveryHours: 'Recovery',
  newCapabilityPct: 'New capabilities',
  aiAdoption: 'AI adoption',
};

export function TeamComparisonTable({ rows, highlight, linkQuery }: { rows: TeamRow[]; highlight?: number | null; linkQuery: string }) {
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' }>({ key: 'dxi', dir: 'desc' });

  const ranges = useMemo(() => {
    const out: Record<string, [number, number]> = {};
    for (const key of COLUMNS) {
      const vals = rows.map((r) => r.metrics[key]?.value).filter((v): v is number => v != null);
      out[key] = [Math.min(...vals), Math.max(...vals)];
    }
    return out;
  }, [rows]);

  const sorted = useMemo(() => {
    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      if (sort.key === 'name') return a.name.localeCompare(b.name) * dir;
      return ((a.metrics[sort.key]?.value ?? -Infinity) - (b.metrics[sort.key]?.value ?? -Infinity)) * dir;
    });
  }, [rows, sort]);

  const toggle = (key: string) => setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' }));

  const Header = ({ k, label, align = 'right' }: { k: string; label: string; align?: 'left' | 'right' }) => (
    <th scope="col" className={clsx('px-3 py-2.5 font-medium', align === 'right' ? 'text-right' : 'text-left')}>
      <button type="button" onClick={() => toggle(k)} className="inline-flex items-center gap-1 hover:text-slate-900" title={METRICS[k]?.help}>
        {label}
        {sort.key === k && (sort.dir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
      </button>
    </th>
  );

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[860px] border-separate border-spacing-0 text-sm">
        <thead>
          <tr className="text-xs text-slate-500">
            <Header k="name" label="Team" align="left" />
            {COLUMNS.map((k) => (
              <Header key={k} k={k} label={SHORT[k]} />
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={row.id} className={clsx('group', highlight === row.id && 'outline-2 -outline-offset-2 outline-indigo-400')}>
              <td className="border-t border-slate-100 px-3 py-2">
                <Link to={`/teams/${row.id}${linkQuery}`} className="font-medium text-slate-800 group-hover:text-indigo-600">
                  {row.name}
                </Link>
                <div className="text-xs text-slate-400">{row.group}</div>
              </td>
              {COLUMNS.map((k) => {
                const def = METRICS[k];
                const v = row.metrics[k]?.value;
                return (
                  <td key={k} className="border-t border-slate-100 p-1">
                    <div className={clsx('rounded-md px-2 py-2 text-right tabular-nums', heatClass(v, ranges[k][0], ranges[k][1], def.better))}>
                      {fmtMetric(k, v).replace(' / wk', '')}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
