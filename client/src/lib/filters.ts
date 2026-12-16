import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

export const WEEK_OPTIONS = [4, 12, 26] as const;

export function useFilters() {
  const [params, setParams] = useSearchParams();
  const rawWeeks = Number(params.get('weeks'));
  const weeks = (WEEK_OPTIONS as readonly number[]).includes(rawWeeks) ? rawWeeks : 12;
  const rawTeam = params.get('team');
  const team = rawTeam && Number.isInteger(Number(rawTeam)) ? Number(rawTeam) : null;

  const update = useCallback(
    (key: string, value: string | number | null) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (value == null) next.delete(key);
          else next.set(key, String(value));
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const query = (extra: Record<string, string | number | null | undefined> = {}) => {
    const q = new URLSearchParams({ weeks: String(weeks) });
    if (team != null) q.set('team', String(team));
    for (const [k, v] of Object.entries(extra)) if (v != null) q.set(k, String(v));
    return `?${q.toString()}`;
  };

  return {
    weeks,
    team,
    params,
    setWeeks: (w: number) => update('weeks', w),
    setTeam: (t: number | null) => update('team', t),
    setParam: update,
    query,
  };
}
