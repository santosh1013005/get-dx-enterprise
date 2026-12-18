/** Local-calendar date helpers. Dates are exchanged with the API as ISO `YYYY-MM-DD` strings. */

export const DEFAULT_WEEKS = 12;

export type TimeRange = { kind: 'weeks'; weeks: number } | { kind: 'dates'; from: string; to: string };

const pad = (n: number) => String(n).padStart(2, '0');

export const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function fromIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function isIsoDate(v: string | null | undefined): v is string {
  return Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v) && toIso(fromIso(v)) === v);
}

export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export function addMonths(d: Date, n: number) {
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return new Date(target.getFullYear(), target.getMonth(), Math.min(d.getDate(), lastDay));
}

export const today = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};

/** MM/DD/YYYY, as shown in the picker inputs. */
export const toInput = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return `${m}/${d}/${y}`;
};

export function parseInput(v: string): string | null {
  const m = v.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const iso = `${m[3]}-${pad(Number(m[1]))}-${pad(Number(m[2]))}`;
  return isIsoDate(iso) ? iso : null;
}

/** "Sep 12 - Dec 17", adding years only when the range is not entirely in the current year. */
export function shortRangeLabel(from: string, to: string) {
  const a = fromIso(from);
  const b = fromIso(to);
  const thisYear = today().getFullYear();
  const withYear = a.getFullYear() !== b.getFullYear() || b.getFullYear() !== thisYear;
  const opts: Intl.DateTimeFormatOptions = withYear ? { month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric' };
  return `${a.toLocaleDateString('en-US', opts)} - ${b.toLocaleDateString('en-US', opts)}`;
}

export interface Preset {
  key: string;
  label: string;
  range: () => TimeRange;
}

const dates = (from: Date, to: Date): TimeRange => ({ kind: 'dates', from: toIso(from), to: toIso(to) });
const startOfWeek = (d: Date) => addDays(d, -d.getDay());
const startOfQuarter = (d: Date) => new Date(d.getFullYear(), Math.floor(d.getMonth() / 3) * 3, 1);
const monthsBack = (n: number) => () => {
  const t = today();
  return dates(addDays(addMonths(t, -n), 1), t);
};

export const PRESET_GROUPS: Preset[][] = [
  [
    { key: 'this-week', label: 'This week', range: () => dates(startOfWeek(today()), today()) },
    { key: 'this-month', label: 'This month', range: () => dates(new Date(today().getFullYear(), today().getMonth(), 1), today()) },
    { key: 'this-quarter', label: 'This quarter', range: () => dates(startOfQuarter(today()), today()) },
    { key: 'this-year', label: 'This year', range: () => dates(new Date(today().getFullYear(), 0, 1), today()) },
  ],
  [
    {
      key: 'last-week',
      label: 'Last week',
      range: () => {
        const start = addDays(startOfWeek(today()), -7);
        return dates(start, addDays(start, 6));
      },
    },
    {
      key: 'last-month',
      label: 'Last month',
      range: () => {
        const t = today();
        return dates(new Date(t.getFullYear(), t.getMonth() - 1, 1), new Date(t.getFullYear(), t.getMonth(), 0));
      },
    },
    {
      key: 'last-quarter',
      label: 'Last quarter',
      range: () => {
        const start = addMonths(startOfQuarter(today()), -3);
        return dates(start, addDays(addMonths(start, 3), -1));
      },
    },
    {
      key: 'last-year',
      label: 'Last year',
      range: () => {
        const y = today().getFullYear() - 1;
        return dates(new Date(y, 0, 1), new Date(y, 11, 31));
      },
    },
  ],
  [
    { key: 'last-2-weeks', label: 'Last 2 weeks', range: () => ({ kind: 'weeks', weeks: 2 }) },
    { key: 'last-4-weeks', label: 'Last 4 weeks', range: () => ({ kind: 'weeks', weeks: 4 }) },
    { key: 'last-12-weeks', label: 'Last 12 weeks', range: () => ({ kind: 'weeks', weeks: 12 }) },
    { key: 'last-3-months', label: 'Last 3 months', range: monthsBack(3) },
    { key: 'last-6-months', label: 'Last 6 months', range: monthsBack(6) },
    { key: 'last-12-months', label: 'Last 12 months', range: monthsBack(12) },
  ],
];

export const sameRange = (a: TimeRange, b: TimeRange) =>
  a.kind === 'weeks' ? b.kind === 'weeks' && a.weeks === b.weeks : b.kind === 'dates' && a.from === b.from && a.to === b.to;

export const activePreset = (range: TimeRange) => PRESET_GROUPS.flat().find((p) => sameRange(p.range(), range)) ?? null;

/**
 * "Last N weeks" counts trailing weeks of data (weeks start on Monday), so its calendar dates are derived
 * from the most recent data week rather than today.
 */
export function rangeDates(range: TimeRange, lastWeekStart: string | null | undefined): { from: string; to: string } {
  if (range.kind === 'dates') return range;
  const end = lastWeekStart ? addDays(fromIso(lastWeekStart), 6) : today();
  const to = end > today() ? today() : end;
  return { from: toIso(addDays(end, -7 * range.weeks + 1)), to: toIso(to) };
}

export function rangeLabel(range: TimeRange) {
  if (range.kind === 'weeks') return `Last ${range.weeks} week${range.weeks === 1 ? '' : 's'}`;
  return activePreset(range)?.label ?? shortRangeLabel(range.from, range.to);
}
