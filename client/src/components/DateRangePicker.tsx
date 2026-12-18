import clsx from 'clsx';
import { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  activePreset,
  addDays,
  fromIso,
  parseInput,
  PRESET_GROUPS,
  rangeDates,
  shortRangeLabel,
  toInput,
  toIso,
  today,
  type TimeRange,
} from '../lib/dateRange';
import { FilterPopover } from './FilterPopover';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

type Draft = { from: string | null; to: string | null };

const monthStart = (iso: string) => {
  const d = fromIso(iso);
  return new Date(d.getFullYear(), d.getMonth(), 1);
};

function DateInput({ value, onCommit, label }: { value: string | null; onCommit: (iso: string) => void; label: string }) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (value ? toInput(value) : '');
  const commit = () => {
    if (text == null) return;
    const iso = parseInput(text);
    if (iso && iso <= toIso(today())) onCommit(iso);
    setText(null);
  };
  return (
    <input
      aria-label={label}
      placeholder="MM/DD/YYYY"
      value={shown}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
      className="h-10 w-[134px] rounded-md border border-slate-300 px-3 text-[15px] tabular-nums text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
    />
  );
}

function Calendar({ draft, month, onMonth, onPick }: { draft: Draft; month: Date; onMonth: (d: Date) => void; onPick: (iso: string) => void }) {
  const [hover, setHover] = useState<string | null>(null);
  const todayIso = toIso(today());
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const rows = Math.ceil((first.getDay() + daysInMonth) / 7);
  const gridStart = addDays(first, -first.getDay());
  const days = Array.from({ length: rows * 7 }, (_, i) => toIso(addDays(gridStart, i)));
  // While picking the end date, preview the range up to the hovered day.
  const end = draft.to ?? (draft.from && hover && hover >= draft.from ? hover : null);
  const lo = draft.from;
  const hi = end;
  const canNext = new Date(month.getFullYear(), month.getMonth() + 1, 1) <= today();

  return (
    <div className="select-none">
      <div className="mb-3 flex items-center justify-between px-1">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() => onMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="text-[15px] font-medium text-slate-900">{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</span>
        <button
          type="button"
          aria-label="Next month"
          disabled={!canNext}
          onClick={() => onMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:invisible"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-y-1.5 text-center">
        {WEEKDAYS.map((d) => (
          <div key={d} className="pb-1 text-[14px] text-slate-500">
            {d}
          </div>
        ))}
        {days.map((iso, i) => {
          const d = fromIso(iso);
          const future = iso > todayIso;
          const outside = d.getMonth() !== month.getMonth();
          const isEdge = iso === lo || iso === hi;
          const inRange = lo != null && hi != null && iso >= lo && iso <= hi;
          const col = i % 7;
          return (
            <div
              key={iso}
              className={clsx(
                'h-11',
                inRange && 'bg-blue-50',
                inRange && (col === 0 || iso === lo) && 'rounded-l-md',
                inRange && (col === 6 || iso === hi) && 'rounded-r-md',
              )}
            >
              <button
                type="button"
                disabled={future}
                onClick={() => onPick(iso)}
                onMouseEnter={() => setHover(iso)}
                onMouseLeave={() => setHover(null)}
                aria-label={d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                aria-pressed={isEdge}
                className={clsx(
                  'h-11 w-11 rounded-md text-[15px] tabular-nums transition',
                  isEdge
                    ? 'bg-blue-600 font-medium text-white'
                    : future
                      ? 'cursor-default text-slate-300'
                      : clsx(outside && !inRange ? 'text-slate-400' : 'text-slate-800', 'hover:bg-blue-100'),
                )}
              >
                {d.getDate()}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DateRangePicker({ value, onChange, lastWeekStart }: { value: TimeRange; onChange: (r: TimeRange) => void; lastWeekStart?: string | null }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>({ from: null, to: null });
  const [month, setMonth] = useState(() => monthStart(toIso(today())));
  const current = rangeDates(value, lastWeekStart);
  const preset = activePreset(value);

  const openChange = (next: boolean) => {
    if (next) {
      setDraft(current);
      setMonth(monthStart(current.to));
    }
    setOpen(next);
  };

  const pick = (iso: string) => {
    setDraft((d) => (d.from == null || d.to != null || iso < d.from ? { from: iso, to: null } : { from: d.from, to: iso }));
  };
  const setFrom = (iso: string) => {
    setDraft((d) => (d.to && iso > d.to ? { from: d.to, to: iso } : { ...d, from: iso }));
    setMonth(monthStart(iso));
  };
  const setTo = (iso: string) => {
    setDraft((d) => (d.from && iso < d.from ? { from: iso, to: d.from } : { ...d, to: iso }));
    setMonth(monthStart(iso));
  };

  const complete = draft.from != null && draft.to != null;
  const changed = complete && !(draft.from === current.from && draft.to === current.to);
  const apply = () => {
    if (!complete) return;
    onChange({ kind: 'dates', from: draft.from!, to: draft.to! });
    setOpen(false);
  };

  return (
    <FilterPopover
      label="Date range"
      open={open}
      onOpenChange={openChange}
      align="right"
      button={
        <>
          <span className="font-medium text-blue-600" title={shortRangeLabel(current.from, current.to)}>
            {value.kind === 'weeks' ? preset?.label ?? `Last ${value.weeks} weeks` : shortRangeLabel(value.from, value.to)}
          </span>
          <ChevronDown className={clsx('h-4 w-4 text-slate-500 transition', open && 'rotate-180')} />
        </>
      }
    >
      <div className="flex">
        <ul className="w-[230px] shrink-0 border-r border-slate-200 bg-slate-50 py-1">
          {PRESET_GROUPS.map((group, gi) => (
            <li key={gi} className={clsx('py-1', gi > 0 && 'border-t border-slate-200')}>
              <ul>
                {group.map((p) => (
                  <li key={p.key}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(p.range());
                        setOpen(false);
                      }}
                      className={clsx(
                        'w-full px-12 py-2 text-left text-[15px] transition',
                        preset?.key === p.key ? 'bg-blue-50 font-medium text-blue-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                      )}
                    >
                      {p.label}
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
        <div className="flex w-[354px] flex-col p-5">
          <div className="mb-6 flex items-center justify-between">
            <DateInput key={`from-${draft.from}`} label="Start date" value={draft.from} onCommit={setFrom} />
            <span className="text-slate-500">-</span>
            <DateInput key={`to-${draft.to}`} label="End date" value={draft.to} onCommit={setTo} />
          </div>
          <Calendar draft={draft} month={month} onMonth={setMonth} onPick={pick} />
          <div className="mt-auto flex justify-end gap-2 pt-6">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="h-9 rounded-md border border-slate-300 bg-white px-4 text-[15px] text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!changed}
              onClick={apply}
              className="h-9 rounded-md bg-blue-600 px-4 text-[15px] font-medium text-white hover:bg-blue-700 disabled:bg-blue-300"
            >
              Apply
            </button>
          </div>
        </div>
      </div>
    </FilterPopover>
  );
}
