import type { jsPDF as JsPdf } from 'jspdf';
import type { DoraTier } from './api';
import type { Report, ReportMetric } from './report';
import { benchmarkLabel } from './metrics';
import { computeDelta, fmt, fmtDate, ratingLetter, type Kind } from './format';

const PAGE_W = 210;
const PAGE_H = 297;
const M = 15;
const CW = PAGE_W - 2 * M;
const BOTTOM = PAGE_H - 16;

type RGB = [number, number, number];
const rgb = (hex: string): RGB => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const tint = (hex: string, amount: number): RGB => rgb(hex).map((c) => Math.round(c + (255 - c) * amount)) as RGB;

const C = {
  ink: rgb('#0f172a'),
  text: rgb('#334155'),
  muted: rgb('#64748b'),
  faint: rgb('#94a3b8'),
  line: rgb('#e2e8f0'),
  grid: rgb('#f1f5f9'),
  brand: rgb('#4f46e5'),
  good: rgb('#047857'),
  bad: rgb('#be123c'),
};

export const TIER_COLORS: Record<DoraTier, string> = { Elite: '#10b981', High: '#0ea5e9', Medium: '#f59e0b', Low: '#f43f5e' };

/** The built-in PDF fonts only cover Latin-1, so typographic characters are replaced. */
export const clean = (s: string) =>
  s
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u2248/g, '~')
    .replace(/[^\x20-\x7e\u00a0-\u00ff]/g, '?');

export const valueText = (m: Pick<ReportMetric, 'kind' | 'suffix'>, v: number | null | undefined) => {
  const t = fmt(v, m.kind);
  return t === '—' ? 'n/a' : m.suffix ? t + m.suffix : t;
};

export function changeInfo(m: ReportMetric) {
  const d = computeDelta(m.value, m.previous, m.kind);
  if (!d) return { text: 'n/a', color: C.muted, status: '' };
  if (Math.abs(d.change) < 0.1) return { text: `0 (${d.text})`, color: C.muted, status: 'No change' };
  const good = m.better === 'up' ? d.change > 0 : d.change < 0;
  return { text: `${d.change > 0 ? '+' : '-'}${d.text}`, color: good ? C.good : C.bad, status: good ? 'Improved' : 'Declined' };
}

const statusText = (m: ReportMetric) => (m.tier ? m.tier : m.benchmarks ? benchmarkLabel(m.value, m.benchmarks) : '');

function axisText(v: number, kind: Kind) {
  switch (kind) {
    case 'hours':
      return v >= 48 ? `${(v / 24).toFixed(1)}d` : `${Math.round(v)}h`;
    case 'percent':
      return `${Math.round(v)}%`;
    case 'days':
      return `${v.toFixed(1)}d`;
    case 'rating':
      return ratingLetter(v);
    case 'int':
    case 'score':
      return Math.round(v).toLocaleString('en-GB');
    case 'perDay':
      return v.toFixed(2);
    default:
      return Math.abs(v) >= 10 ? Math.round(v).toString() : v.toFixed(1);
  }
}

class Writer {
  y = M;
  constructor(readonly doc: JsPdf) {}

  font(size: number, style: 'normal' | 'bold' = 'normal', color: RGB = C.text) {
    this.doc.setFont('helvetica', style);
    this.doc.setFontSize(size);
    this.doc.setTextColor(...color);
  }

  text(s: string, x: number, y: number, opts?: { align?: 'left' | 'right' | 'center'; maxWidth?: number }) {
    let t = clean(s);
    if (opts?.maxWidth) t = this.truncate(t, opts.maxWidth);
    this.doc.text(t, x, y, { align: opts?.align ?? 'left', baseline: 'alphabetic' });
  }

  truncate(t: string, w: number) {
    if (this.doc.getTextWidth(t) <= w) return t;
    while (t.length > 1 && this.doc.getTextWidth(`${t}...`) > w) t = t.slice(0, -1);
    return `${t}...`;
  }

  wrap(s: string, w: number): string[] {
    return this.doc.splitTextToSize(clean(s), w) as string[];
  }

  ensure(h: number) {
    if (this.y + h > BOTTOM) this.newPage();
  }

  newPage() {
    this.doc.addPage();
    this.y = M + 6;
  }

  line(x1: number, y1: number, x2: number, y2: number, color: RGB = C.line, width = 0.2, dash?: number[]) {
    this.doc.setDrawColor(...color);
    this.doc.setLineWidth(width);
    this.doc.setLineDashPattern(dash ?? [], 0);
    this.doc.line(x1, y1, x2, y2);
    this.doc.setLineDashPattern([], 0);
  }

  rect(x: number, y: number, w: number, h: number, fill: RGB, radius = 0) {
    this.doc.setFillColor(...fill);
    if (radius) this.doc.roundedRect(x, y, w, h, radius, radius, 'F');
    else this.doc.rect(x, y, w, h, 'F');
  }
}

function cover(w: Writer, r: Report) {
  w.rect(0, 0, PAGE_W, 40, C.brand);
  w.rect(M, 11, 9, 9, [255, 255, 255], 1.5);
  w.font(8, 'bold', C.brand);
  w.text('DX', M + 4.5, 16.8, { align: 'center' });
  w.font(9, 'normal', tint('#4f46e5', 0.7));
  w.text('DX Enterprise', M + 12, 17);
  w.font(20, 'bold', [255, 255, 255]);
  w.text(r.title, M, 31, { maxWidth: CW });
  w.y = 50;

  const periods = [...new Set(r.sections.map((s) => s.period).filter(Boolean))];
  const info: [string, string][] = [
    ['Scope', r.scope],
    ['Time range', `${r.range}${periods.length ? ` - ${periods.join('; ')}` : ''}`],
    ['Data source', r.source],
    ['Generated', r.generatedAt.toLocaleString('en-GB')],
  ];
  for (const [k, v] of info) {
    w.font(8.5, 'bold', C.muted);
    w.text(k.toUpperCase(), M, w.y);
    w.font(9.5, 'normal', C.ink);
    const lines = w.wrap(v, CW - 32);
    lines.forEach((l, i) => w.text(l, M + 32, w.y + i * 4.5));
    w.y += 4.5 * lines.length + 2;
  }
  w.y += 4;

  for (const s of r.sections) {
    w.ensure(20);
    w.font(12, 'bold', C.ink);
    w.text(s.title, M, w.y);
    w.y += 2;
    w.line(M, w.y, M + CW, w.y, C.line, 0.3);
    w.y += 5;
    if (s.note && !s.metrics.length) {
      w.font(9, 'normal', C.muted);
      w.text(s.note, M, w.y);
      w.y += 9;
      continue;
    }
    const cols = [M, M + 76, M + 104, M + 132, M + 158];
    w.font(7.5, 'bold', C.muted);
    ['METRIC', 'CURRENT', 'PREVIOUS', 'CHANGE', 'TIER / LEVEL'].forEach((h, i) => w.text(h, cols[i], w.y));
    w.y += 2;
    s.metrics.forEach((m, i) => {
      w.ensure(6);
      if (i % 2 === 0) w.rect(M, w.y, CW, 5.6, rgb('#f8fafc'));
      const ty = w.y + 3.9;
      w.font(8.5, 'normal', C.ink);
      w.text(m.label, cols[0] + 1, ty, { maxWidth: 74 });
      w.font(8.5, 'bold', C.ink);
      w.text(valueText(m, m.value), cols[1], ty, { maxWidth: 27 });
      w.font(8.5, 'normal', C.muted);
      w.text(valueText(m, m.previous), cols[2], ty, { maxWidth: 27 });
      const ch = changeInfo(m);
      w.font(8.5, 'bold', ch.color);
      w.text(ch.text, cols[3], ty, { maxWidth: 25 });
      const st = statusText(m);
      w.font(8.5, 'normal', m.tier ? rgb(TIER_COLORS[m.tier]) : C.text);
      w.text(st, cols[4], ty, { maxWidth: CW - (cols[4] - M) });
      w.y += 5.6;
    });
    if (s.note) {
      w.font(8, 'normal', C.muted);
      w.text(s.note, M, w.y + 4);
      w.y += 5;
    }
    w.y += 8;
  }
}

function kpis(w: Writer, m: ReportMetric) {
  const boxW = (CW - 9) / 4;
  const ch = changeInfo(m);
  const st = statusText(m);
  const boxes: { label: string; value: string; color: RGB }[] = [
    { label: 'Current period', value: valueText(m, m.value), color: C.ink },
    { label: 'Previous period', value: valueText(m, m.previous), color: C.text },
    { label: ch.status ? `Change (${ch.status.toLowerCase()})` : 'Change', value: ch.text, color: ch.color },
    { label: m.tier ? 'DORA tier' : m.benchmarks ? 'Benchmark' : 'Target direction', value: st || (m.better === 'up' ? 'Higher is better' : 'Lower is better'), color: m.tier ? rgb(TIER_COLORS[m.tier]) : C.text },
  ];
  boxes.forEach((b, i) => {
    const x = M + i * (boxW + 3);
    w.rect(x, w.y, boxW, 15, rgb('#f8fafc'), 1.5);
    w.font(7, 'normal', C.muted);
    w.text(b.label, x + 3, w.y + 5, { maxWidth: boxW - 6 });
    w.font(i < 2 ? 12 : 10.5, 'bold', b.color);
    w.text(b.value, x + 3, w.y + 11.5, { maxWidth: boxW - 6 });
  });
  w.y += 19;
}

const isoWeek = /^\d{4}-\d\d-\d\d$/;

function lineChart(w: Writer, m: ReportMetric, h: number) {
  const pts = m.series ?? [];
  const vals = pts.map((p) => p.value).filter((v): v is number => v != null);
  const x0 = M + 14;
  const plotW = CW - 22;
  const top = w.y;
  const plotH = h - 7;

  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  const span = hi - lo || Math.abs(hi) || 1;
  lo = lo >= 0 ? Math.max(0, lo - span * 0.15) : lo - span * 0.15;
  hi += span * 0.15;
  if (m.benchmarks) {
    lo = Math.min(lo, m.benchmarks.p50 - 5);
    hi = Math.max(hi, m.benchmarks.p90 + 5);
  }
  const X = (i: number) => x0 + (pts.length === 1 ? plotW / 2 : (i / (pts.length - 1)) * plotW);
  const Y = (v: number) => top + plotH - ((v - lo) / (hi - lo)) * plotH;

  w.font(6.5, 'normal', C.faint);
  for (let g = 0; g <= 4; g++) {
    const v = lo + ((hi - lo) * g) / 4;
    const gy = Y(v);
    w.line(x0, gy, x0 + plotW, gy, C.grid, 0.2);
    w.text(axisText(v, m.kind), x0 - 2, gy + 1, { align: 'right' });
  }

  const step = Math.max(1, Math.ceil(pts.length / 7));
  pts.forEach((p, i) => {
    if (i % step !== 0 && i !== pts.length - 1) return;
    if (i !== pts.length - 1 && pts.length - 1 - i < step / 2) return;
    w.text(isoWeek.test(p.label) ? fmtDate(p.label) : p.label, X(i), top + plotH + 4.5, { align: 'center', maxWidth: (plotW / Math.min(pts.length, 7)) * 1.4 });
  });

  const color = rgb(m.color);
  const fill = tint(m.color, 0.85);
  let run: [number, number][] = [];
  const flush = () => {
    if (run.length > 1) {
      const base = top + plotH;
      const poly: [number, number][] = [[run[0][0], base], ...run, [run.at(-1)![0], base]];
      const deltas = poly.slice(1).map((p, i) => [p[0] - poly[i][0], p[1] - poly[i][1]]);
      w.doc.setFillColor(...fill);
      w.doc.lines(deltas, poly[0][0], poly[0][1], [1, 1], 'F', true);
      w.doc.setDrawColor(...color);
      w.doc.setLineWidth(0.6);
      for (let i = 1; i < run.length; i++) w.doc.line(run[i - 1][0], run[i - 1][1], run[i][0], run[i][1]);
    }
    run = [];
  };
  pts.forEach((p, i) => {
    if (p.value == null) flush();
    else run.push([X(i), Y(p.value)]);
  });
  flush();

  w.doc.setFillColor(...color);
  pts.forEach((p, i) => {
    if (p.value != null && pts.length <= 30) w.doc.circle(X(i), Y(p.value), 0.55, 'F');
  });
  const lastIdx = pts.map((p) => p.value).findLastIndex((v) => v != null);
  if (lastIdx >= 0) {
    w.font(7, 'bold', color);
    w.text(axisText(pts[lastIdx].value!, m.kind), X(lastIdx) + 1.5, Y(pts[lastIdx].value!) - 1.5);
  }
  w.y = top + h;
}

function teamChart(w: Writer, m: ReportMetric) {
  const better = m.better === 'up' ? -1 : 1;
  const rows = [...(m.teams ?? [])].sort((a, b) => (a.value == null ? 1 : b.value == null ? -1 : (a.value - b.value) * better));
  const labelW = 46;
  const valueW = 24;
  const x0 = M + labelW;
  const barW = CW - labelW - valueW;
  const rowH = 5.4;
  const vals = rows.map((r) => r.value).filter((v): v is number => v != null);
  const refs = [m.value, ...(m.benchmarks ? [m.benchmarks.p50, m.benchmarks.p75, m.benchmarks.p90] : [])].filter((v): v is number => v != null);
  const max = Math.max(...vals, ...refs, 0) * 1.05 || 1;
  const X = (v: number) => x0 + (Math.max(0, v) / max) * barW;
  const top = w.y + 4;

  rows.forEach((r, i) => {
    const y = top + i * rowH;
    w.font(7.5, 'normal', C.text);
    w.text(r.name, M, y + 3.6, { maxWidth: labelW - 3 });
    w.rect(x0, y + 0.9, barW, rowH - 1.8, C.grid);
    if (r.value != null) {
      const color = r.tier ? rgb(TIER_COLORS[r.tier]) : rgb(m.color);
      w.rect(x0, y + 0.9, Math.max(0.4, X(r.value) - x0), rowH - 1.8, color);
    }
    w.font(7.5, 'bold', C.ink);
    w.text(valueText(m, r.value) + (r.tier ? ` (${r.tier})` : ''), x0 + barW + 2, y + 3.6, { maxWidth: valueW - 1 });
  });

  const bottom = top + rows.length * rowH;
  if (m.benchmarks) {
    for (const [label, v] of [['P50', m.benchmarks.p50], ['P75', m.benchmarks.p75], ['P90', m.benchmarks.p90]] as const) {
      w.line(X(v), top - 1, X(v), bottom, C.faint, 0.25, [0.8, 0.8]);
      w.font(6, 'normal', C.muted);
      w.text(label, X(v), top - 1.6, { align: 'center' });
    }
  }
  if (m.value != null && rows.length > 1) {
    w.line(X(m.value), top - 1, X(m.value), bottom + 1, C.ink, 0.35, [1.2, 0.8]);
    w.font(6, 'bold', C.ink);
    w.text(`Overall ${valueText(m, m.value)}`, X(m.value), bottom + 3.6, { align: 'center' });
  }
  w.y = bottom + 6;
}

function metricBlock(w: Writer, m: ReportMetric) {
  w.font(8.5);
  const help = w.wrap(m.help, CW);
  const trend = (m.series ?? []).filter((p) => p.value != null).length >= 2;
  const teams = (m.teams?.length ?? 0) > 1;
  const teamH = teams ? 14 + m.teams!.length * 5.4 : 0;
  const height = 8 + help.length * 3.8 + 21 + (trend ? 55 : 0) + teamH + 4;
  w.ensure(Math.min(height, BOTTOM - M - 6));

  w.rect(M, w.y - 3.4, 1.2, 4.6, rgb(m.color));
  w.font(12, 'bold', C.ink);
  w.text(m.label, M + 3, w.y, { maxWidth: CW - 3 });
  w.y += 5;
  w.font(8.5, 'normal', C.muted);
  help.forEach((l, i) => w.text(l, M, w.y + i * 3.8));
  w.y += help.length * 3.8 + 2;
  kpis(w, m);

  if (trend) {
    w.font(8, 'bold', C.text);
    w.text(m.seriesTitle ?? 'Trend', M, w.y);
    w.y += 4;
    lineChart(w, m, 47);
    w.y += 4;
  }
  if (teams) {
    w.ensure(teamH);
    w.font(8, 'bold', C.text);
    w.text(m.benchmarks ? 'By team, against industry benchmarks' : 'By team (best first)', M, w.y);
    w.y += 2;
    teamChart(w, m);
  }
  w.line(M, w.y, M + CW, w.y, C.line, 0.3);
  w.y += 8;
}

function decorate(w: Writer, r: Report) {
  const n = w.doc.getNumberOfPages();
  for (let p = 1; p <= n; p++) {
    w.doc.setPage(p);
    if (p > 1) {
      w.font(7.5, 'normal', C.faint);
      w.text(`${r.title} - ${r.scope} - ${r.range}`, M, 10, { maxWidth: CW - 30 });
      w.line(M, 12, M + CW, 12, C.line, 0.2);
    }
    w.font(7.5, 'normal', C.faint);
    w.text(`DX Enterprise - ${r.source}`, M, PAGE_H - 8, { maxWidth: CW - 30 });
    w.text(`Page ${p} of ${n}`, M + CW, PAGE_H - 8, { align: 'right' });
  }
}

export async function createReportPdf(r: Report) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.setProperties({ title: clean(r.title), subject: clean(`${r.scope} - ${r.range}`), creator: 'DX Enterprise' });
  const w = new Writer(doc);
  cover(w, r);
  for (const s of r.sections) {
    if (!s.metrics.length) continue;
    w.newPage();
    w.font(16, 'bold', C.ink);
    w.text(s.title, M, w.y);
    w.font(9, 'normal', C.muted);
    w.text(s.period ? `${r.scope} - ${s.period}` : r.scope, M, w.y + 5.5, { maxWidth: CW });
    w.y += 14;
    for (const m of s.metrics) metricBlock(w, m);
  }
  decorate(w, r);
  return doc;
}

export const reportFileName = (r: Report, slug: string, ext: 'pdf' | 'csv' = 'pdf') => {
  const part = (s: string) => clean(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `dx-${part(slug)}-${part(r.scope)}-${r.rangeSlug}-${r.generatedAt.toISOString().slice(0, 10)}.${ext}`;
};
