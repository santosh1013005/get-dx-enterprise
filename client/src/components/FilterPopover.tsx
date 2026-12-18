import clsx from 'clsx';
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';

/** Closes a popover on outside click or Escape. */
export function useDismiss(ref: RefObject<HTMLElement | null>, open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [ref, open, onClose]);
}

/** A labelled top-bar filter button with an anchored popover panel. */
export function FilterPopover({
  label,
  button,
  children,
  align = 'right',
  open,
  onOpenChange,
  className,
}: {
  label: string;
  button: ReactNode;
  children: ReactNode;
  align?: 'left' | 'right';
  open: boolean;
  onOpenChange: (open: boolean) => void;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => onOpenChange(false));
  return (
    <div ref={ref} className="relative">
      <div
        role="button"
        tabIndex={0}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => onOpenChange(!open)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenChange(!open);
          }
        }}
        className={clsx(
          'inline-flex h-8 cursor-pointer select-none items-center gap-2 rounded-md border bg-white px-3 text-sm shadow-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-100',
          open ? 'border-indigo-300' : 'border-slate-200 hover:border-slate-300',
          className,
        )}
      >
        {button}
      </div>
      {open && (
        <div
          role="dialog"
          aria-label={label}
          className={clsx('absolute top-full z-30 mt-1 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl', align === 'right' ? 'right-0' : 'left-0')}
        >
          {children}
        </div>
      )}
    </div>
  );
}
