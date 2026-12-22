import type { Kind } from './format';
import { computeDelta } from './format';
import { benchmarkLabel } from './metrics';
import type { Report, ReportMetric } from './report';

const HEADER = ['Scope', 'Time range', 'Section', 'Period', 'Metric', 'Row type', 'Label', 'Value', 'Previous', 'Change', 'Status', 'Unit'];

const UNITS: Record<Kind, string> = {
  decimal: '',
  percent: '%',
  hours: 'hours',
  score: 'score',
  int: 'count',
  perDay: 'per day',
  days: 'days',
  rating: 'rating (1 = A, 5 = E)',
};

const unit = (m: ReportMetric) => m.suffix?.trim() || UNITS[m.kind];

const num = (v: number | null | undefined): number | '' => (v == null || Number.isNaN(v) ? '' : Math.round(v * 10000) / 10000);

/** Quotes a field and neutralises spreadsheet formula injection for text values. */
function cell(v: string | number) {
  let s = String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function change(m: ReportMetric) {
  const d = computeDelta(m.value, m.previous, m.kind);
  if (!d || m.value == null || m.previous == null) return { value: '' as const, status: '' };
  const diff = num(m.value - m.previous);
  if (Math.abs(d.change) < 0.1) return { value: diff, status: 'No change' };
  const good = m.better === 'up' ? d.change > 0 : d.change < 0;
  return { value: diff, status: good ? 'Improved' : 'Declined' };
}

const level = (m: ReportMetric) => (m.tier ? m.tier : m.benchmarks && m.value != null ? benchmarkLabel(m.value, m.benchmarks) : '');

export function createReportCsv(r: Report): string {
  const rows: (string | number)[][] = [HEADER];
  for (const s of r.sections) {
    const base = [r.scope, r.range, s.title, s.period];
    if (!s.metrics.length) {
      if (s.note) rows.push([...base, '', 'Note', s.note, '', '', '', '', '']);
      continue;
    }
    for (const m of s.metrics) {
      const u = unit(m);
      const ch = change(m);
      const status = [level(m), ch.status].filter(Boolean).join('; ');
      rows.push([...base, m.label, 'Summary', '', num(m.value), num(m.previous), ch.value, status, u]);
      for (const p of m.series ?? []) rows.push([...base, m.label, m.seriesTitle ?? 'Trend', p.label, num(p.value), '', '', '', u]);
      for (const t of m.teams ?? []) rows.push([...base, m.label, 'Team', t.name, num(t.value), '', '', t.tier ?? '', u]);
      if (m.benchmarks) {
        for (const [k, v] of Object.entries(m.benchmarks)) rows.push([...base, m.label, 'Benchmark', k.toUpperCase(), num(v), '', '', '', u]);
      }
    }
  }
  return rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

export function downloadCsv(csv: string, fileName: string) {
  // BOM so Excel opens the file as UTF-8.
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
