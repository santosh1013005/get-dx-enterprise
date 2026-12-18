import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DEFAULT_WEEKS, isIsoDate, rangeLabel, type TimeRange } from './dateRange';
import { periodLabel } from './format';
import type { Meta, Period } from './api';

const MAX_WEEKS = 260;

/** Reads the time range from `from`/`to` (custom dates) or `weeks` (trailing data weeks, default 12). */
function parseRange(weeks: string | null, from: string | null, to: string | null): TimeRange {
  if (isIsoDate(from) && isIsoDate(to) && from <= to) return { kind: 'dates', from, to };
  const w = Number(weeks);
  return { kind: 'weeks', weeks: Number.isInteger(w) && w >= 1 && w <= MAX_WEEKS ? w : DEFAULT_WEEKS };
}

/** `team` holds a comma-separated list of team ids; absent means all teams. */
function parseTeams(raw: string | null): number[] {
  if (!raw) return [];
  return [...new Set(raw.split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0))];
}

export const rangeParams = (range: TimeRange): Record<string, string> =>
  range.kind === 'weeks' ? { weeks: String(range.weeks) } : { from: range.from, to: range.to };

export function teamScopeLabel(teams: number[], meta: Meta | null) {
  if (!teams.length) return 'All teams';
  if (teams.length === 1) return meta?.teams.find((t) => t.id === teams[0])?.name ?? '1 team';
  return `${teams.length} teams`;
}

export function useFilters() {
  const [params, setParams] = useSearchParams();
  const weeksParam = params.get('weeks');
  const fromParam = params.get('from');
  const toParam = params.get('to');
  const teamParam = params.get('team');
  const range = useMemo(() => parseRange(weeksParam, fromParam, toParam), [weeksParam, fromParam, toParam]);
  const teams = useMemo(() => parseTeams(teamParam), [teamParam]);

  const patch = useCallback(
    (values: Record<string, string | number | null>) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [key, value] of Object.entries(values)) {
            if (value == null) next.delete(key);
            else next.set(key, String(value));
          }
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const setRange = useCallback(
    (r: TimeRange) =>
      patch(r.kind === 'weeks' ? { weeks: r.weeks === DEFAULT_WEEKS ? null : r.weeks, from: null, to: null } : { weeks: null, from: r.from, to: r.to }),
    [patch],
  );
  const setTeams = useCallback((ids: number[]) => patch({ team: ids.length ? [...ids].sort((a, b) => a - b).join(',') : null }), [patch]);
  const setParam = useCallback((key: string, value: string | number | null) => patch({ [key]: value }), [patch]);

  /** Query string with the current range and teams; `extra` entries add or override parameters (null removes one). */
  const query = (extra: Record<string, string | number | null | undefined> = {}) => {
    const q = new URLSearchParams(rangeParams(range));
    if (teams.length) q.set('team', teams.join(','));
    for (const [k, v] of Object.entries(extra)) {
      if (v === null) q.delete(k);
      else if (v !== undefined) q.set(k, String(v));
    }
    return `?${q.toString()}`;
  };

  /** e.g. "Last 12 weeks (8 Sep – 30 Nov 2026)" or "Last quarter · 13 weeks (…)" for date ranges. */
  const describePeriod = (period: Period) => {
    const dates = periodLabel(period);
    if (range.kind === 'weeks') return `Last ${period.weeks} weeks${dates ? ` (${dates})` : ''}`;
    if (!period.weeks) return `${rangeLabel(range)} · no complete weeks of data in this range`;
    return `${rangeLabel(range)} · ${period.weeks} week${period.weeks === 1 ? '' : 's'}${dates ? ` (${dates})` : ''}`;
  };

  return {
    range,
    teams,
    /** The selected team when exactly one is selected. */
    team: teams.length === 1 ? teams[0] : null,
    params,
    setRange,
    setTeams,
    setParam,
    query,
    describePeriod,
  };
}
