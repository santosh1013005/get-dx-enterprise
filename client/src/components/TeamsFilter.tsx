import clsx from 'clsx';
import { useMemo, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import type { Team } from '../lib/api';
import { FilterPopover } from './FilterPopover';

/** Multi-select team filter; an empty selection means all teams. */
export function TeamsFilter({ teams, groups, value, onChange }: { teams: Team[]; groups: string[]; value: number[]; onChange: (ids: number[]) => void }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const selected = useMemo(() => new Set(value), [value]);
  const term = search.trim().toLowerCase();
  const visible = teams.filter((t) => !term || t.name.toLowerCase().includes(term) || t.group.toLowerCase().includes(term));

  const toggle = (id: number) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    // Selecting every team is the same as no filter.
    onChange(next.size === teams.length ? [] : [...next]);
  };
  const toggleGroup = (g: string) => {
    const ids = teams.filter((t) => t.group === g).map((t) => t.id);
    const all = ids.every((id) => selected.has(id));
    const next = new Set(selected);
    for (const id of ids) {
      if (all) next.delete(id);
      else next.add(id);
    }
    onChange(next.size === teams.length ? [] : [...next]);
  };

  return (
    <FilterPopover
      label="Teams"
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setSearch('');
      }}
      button={
        <>
          <span className="text-slate-600">Teams</span>
          <span className="h-4 w-px bg-slate-200" />
          {value.length ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-600 py-0.5 pl-2 pr-1 text-xs font-semibold text-white">
              {value.length}
              <button
                type="button"
                aria-label="Clear team filter"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange([]);
                }}
                className="rounded-full p-0.5 hover:bg-blue-700"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ) : (
            <span className="font-medium text-blue-600">All</span>
          )}
          <ChevronDown className={clsx('h-4 w-4 text-slate-500 transition', open && 'rotate-180')} />
        </>
      }
    >
      <div className="w-72">
        <div className="border-b border-slate-200 p-2">
          <div className="flex items-center gap-2 rounded-md border border-slate-300 px-2.5 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100">
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <input
              autoFocus
              aria-label="Search teams"
              placeholder="Search teams"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 w-full bg-transparent text-sm focus:outline-none"
            />
          </div>
        </div>
        <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2 text-xs">
          <span className="text-slate-500">{value.length ? `${value.length} of ${teams.length} selected` : `All ${teams.length} teams`}</span>
          <button type="button" disabled={!value.length} onClick={() => onChange([])} className="font-medium text-blue-600 hover:text-blue-800 disabled:text-slate-300">
            Clear
          </button>
        </div>
        <div className="max-h-80 overflow-y-auto py-1">
          {groups.map((g) => {
            const members = visible.filter((t) => t.group === g);
            if (!members.length) return null;
            const groupIds = teams.filter((t) => t.group === g).map((t) => t.id);
            const allIn = groupIds.every((id) => selected.has(id));
            return (
              <div key={g} className="py-1">
                <div className="flex items-center justify-between px-3 py-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{g}</span>
                  {!term && (
                    <button type="button" onClick={() => toggleGroup(g)} className="text-[11px] font-medium text-blue-600 hover:text-blue-800">
                      {allIn ? 'Deselect' : 'Select all'}
                    </button>
                  )}
                </div>
                {members.map((t) => {
                  const on = selected.has(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      onClick={() => toggle(t.id)}
                      className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <span className={clsx('flex h-4 w-4 shrink-0 items-center justify-center rounded border', on ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 bg-white')}>
                        {on && <Check className="h-3 w-3" />}
                      </span>
                      <span className="truncate">{t.name}</span>
                    </button>
                  );
                })}
              </div>
            );
          })}
          {!visible.length && <p className="px-3 py-4 text-center text-xs text-slate-400">No teams match “{search}”</p>}
        </div>
      </div>
    </FilterPopover>
  );
}
