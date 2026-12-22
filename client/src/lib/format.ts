export type Kind = 'decimal' | 'percent' | 'hours' | 'score' | 'int' | 'perDay' | 'days' | 'rating';

/** SonarQube ratings: 1 = A (best) ... 5 = E (worst); averages round to the nearest grade. */
export const ratingLetter = (v: number) => 'ABCDE'[Math.min(4, Math.max(0, Math.round(v) - 1))];

export function fmt(v: number | null | undefined, kind: Kind): string {
  if (v == null || Number.isNaN(v)) return '—';
  switch (kind) {
    case 'decimal':
      return v.toFixed(1);
    case 'percent':
      return `${v.toFixed(1)}%`;
    case 'hours':
      if (v >= 48) return `${(v / 24).toFixed(1)} days`;
      if (v < 1) return `${Math.round(v * 60)} min`;
      return `${v.toFixed(1)} hrs`;
    case 'score':
      return Math.round(v).toString();
    case 'int':
      return Math.round(v).toLocaleString();
    case 'perDay':
      return v >= 1 ? `${v.toFixed(1)} / day` : `${(v * 7).toFixed(1)} / wk`;
    case 'days':
      return `${v.toFixed(1)} days`;
    case 'rating':
      return ratingLetter(v);
  }
}

/** Percent-like values compare in points; everything else in relative %. */
export function computeDelta(value: number | null, previous: number | null, kind: Kind) {
  if (value == null || previous == null) return null;
  if (kind === 'rating') {
    const change = value - previous;
    return { change, text: `${Math.abs(change).toFixed(1)} grades` };
  }
  if (kind === 'percent' || kind === 'score') {
    const change = value - previous;
    return { change, text: `${Math.abs(change).toFixed(1)} pts` };
  }
  if (previous === 0) return null;
  const change = ((value - previous) / previous) * 100;
  return { change, text: `${Math.abs(change).toFixed(1)}%` };
}

export function fmtDate(iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) {
  if (!iso) return '';
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', opts);
}

/** Weeks are keyed by their Monday; the week ends on the following Sunday. */
export function weekEndLabel(weekStart: string) {
  const end = new Date(`${weekStart}T00:00:00`);
  end.setDate(end.getDate() + 6);
  return end.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function periodLabel(period: { start: string | null; end: string | null } | undefined) {
  if (!period?.start || !period.end) return '';
  return `${fmtDate(period.start)} – ${weekEndLabel(period.end)}`;
}
