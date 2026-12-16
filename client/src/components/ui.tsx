import clsx from 'clsx';
import type { ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, Info, Loader2, Minus, TriangleAlert } from 'lucide-react';
import { Line, LineChart, ResponsiveContainer, YAxis } from 'recharts';
import type { DoraTier } from '../lib/api';
import { computeDelta, type Kind } from '../lib/format';

export function Card({
  title,
  subtitle,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={clsx('rounded-xl border border-slate-200 bg-white shadow-sm', className)}>
      {(title || actions) && (
        <header className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          {actions}
        </header>
      )}
      <div className={clsx('p-5', bodyClassName)}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}

export function Delta({
  value,
  previous,
  kind,
  better = 'up',
  className,
}: {
  value: number | null;
  previous: number | null;
  kind: Kind;
  better?: 'up' | 'down';
  className?: string;
}) {
  const d = computeDelta(value, previous, kind);
  if (!d) return <span className={clsx('text-xs text-slate-400', className)}>—</span>;
  const neutral = Math.abs(d.change) < 0.1;
  const good = better === 'up' ? d.change > 0 : d.change < 0;
  const Icon = neutral ? Minus : d.change > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      title="Compared with the previous period"
      className={clsx(
        'inline-flex items-center gap-0.5 whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-medium tabular-nums',
        neutral ? 'bg-slate-100 text-slate-600' : good ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700',
        className,
      )}
    >
      <Icon className="h-3 w-3" />
      {d.text}
    </span>
  );
}

export function Sparkline({ data, color = '#6366f1', height = 40 }: { data: { value: number | null }[]; color?: string; height?: number }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 4, right: 2, bottom: 4, left: 2 }}>
          <YAxis hide domain={['dataMin', 'dataMax']} />
          <Line type="monotone" dataKey="value" stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function InfoTip({ text }: { text: string }) {
  return (
    <span title={text} className="inline-flex cursor-help text-slate-400 hover:text-slate-600">
      <Info className="h-3.5 w-3.5" />
    </span>
  );
}

const TIER_STYLES: Record<DoraTier, string> = {
  Elite: 'bg-emerald-100 text-emerald-800 ring-emerald-200',
  High: 'bg-sky-100 text-sky-800 ring-sky-200',
  Medium: 'bg-amber-100 text-amber-800 ring-amber-200',
  Low: 'bg-rose-100 text-rose-800 ring-rose-200',
};

export function TierBadge({ tier }: { tier: DoraTier | null | undefined }) {
  if (!tier) return <span className="text-xs text-slate-400">—</span>;
  return <span className={clsx('inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset', TIER_STYLES[tier])}>{tier}</span>;
}

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={clsx(
            'rounded-md px-3 py-1 text-xs font-medium transition',
            o.value === value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex h-64 items-center justify-center gap-2 text-sm text-slate-500">
      <Loader2 className="h-4 w-4 animate-spin" />
      {label}
    </div>
  );
}

export function ErrorState({ message }: { message: string }) {
  return (
    <div className="flex h-64 flex-col items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 text-sm text-rose-700">
      <TriangleAlert className="h-5 w-5" />
      <p>{message}</p>
      <p className="text-xs text-rose-500">Make sure the API server is running on port 4000.</p>
    </div>
  );
}

export function StatCard({
  label,
  value,
  delta,
  help,
  footer,
  accent,
}: {
  label: string;
  value: ReactNode;
  delta?: ReactNode;
  help?: string;
  footer?: ReactNode;
  accent?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
        {accent && <span className="h-2 w-2 rounded-full" style={{ background: accent }} />}
        {label}
        {help && <InfoTip text={help} />}
      </div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-2xl font-semibold tracking-tight tabular-nums text-slate-900">{value}</span>
        {delta}
      </div>
      {footer && <div className="mt-3">{footer}</div>}
    </div>
  );
}
