import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DxiTrendPoint, ThroughputPoint } from '../lib/api';
import { fmtDate } from '../lib/format';

export const AXIS = { fontSize: 11, fill: '#64748b' };
export const TOOLTIP_STYLE = {
  contentStyle: { borderRadius: 8, borderColor: '#e2e8f0', fontSize: 12, boxShadow: '0 4px 12px rgba(15,23,42,.08)' },
  labelStyle: { color: '#0f172a', fontWeight: 600, marginBottom: 4 },
};

export function ThroughputChart({ data, height = 260 }: { data: ThroughputPoint[]; height?: number }) {
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -12 }}>
          <CartesianGrid stroke="#f1f5f9" vertical={false} />
          <XAxis dataKey="week" tickFormatter={(w: string) => fmtDate(w)} tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis yAxisId="left" tick={AXIS} tickLine={false} axisLine={false} />
          <YAxis yAxisId="right" orientation="right" tick={AXIS} tickLine={false} axisLine={false} domain={[0, 'auto']} />
          <Tooltip
            {...TOOLTIP_STYLE}
            labelFormatter={(w) => `Week of ${fmtDate(String(w), { day: 'numeric', month: 'short', year: 'numeric' })}`}
            formatter={(v, name) => [name === 'Diffs per engineer' ? Number(v).toFixed(2) : Number(v).toLocaleString(), name]}
          />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          <Bar yAxisId="left" dataKey="prsMerged" name="PRs merged" fill="#c7d2fe" radius={[3, 3, 0, 0]} />
          <Line yAxisId="right" type="monotone" dataKey="prsPerEngineer" name="Diffs per engineer" stroke="#4f46e5" strokeWidth={2} dot={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DxiTrendChart({ data, height = 260 }: { data: DxiTrendPoint[]; height?: number }) {
  const bench = data[0];
  const values = data.map((d) => d.dxi ?? 0);
  const lo = Math.floor(Math.min(...values, bench?.p50 ?? 100) - 5);
  const hi = Math.ceil(Math.max(...values, bench?.p90 ?? 0) + 3);
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 56, bottom: 0, left: -12 }}>
          <CartesianGrid stroke="#f1f5f9" vertical={false} />
          <XAxis dataKey="snapshot" tickFormatter={(s: string) => s.replace(' Snapshot', '')} tick={AXIS} tickLine={false} axisLine={false} />
          <YAxis domain={[lo, hi]} tick={AXIS} tickLine={false} axisLine={false} />
          <Tooltip {...TOOLTIP_STYLE} formatter={(v) => [Number(v).toFixed(1), 'DXI']} />
          {bench && (
            <>
              <ReferenceLine y={bench.p50} stroke="#94a3b8" strokeDasharray="4 4" label={{ value: 'P50', position: 'right', fontSize: 11, fill: '#64748b' }} />
              <ReferenceLine y={bench.p75} stroke="#a78bfa" strokeDasharray="4 4" label={{ value: 'P75', position: 'right', fontSize: 11, fill: '#7c3aed' }} />
              <ReferenceLine y={bench.p90} stroke="#34d399" strokeDasharray="4 4" label={{ value: 'P90', position: 'right', fontSize: 11, fill: '#059669' }} />
            </>
          )}
          <Line type="monotone" dataKey="dxi" stroke="#8b5cf6" strokeWidth={2.5} dot={{ r: 4, fill: '#8b5cf6' }} activeDot={{ r: 6 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
