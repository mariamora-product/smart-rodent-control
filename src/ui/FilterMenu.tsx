import clsx from 'clsx';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Checkbox } from './Checkbox';

export type FilterOption = { value: string; label: ReactNode; text: string; count?: ReactNode };
export type FilterSection = { id: string; title: string; options: FilterOption[]; selected: Set<string>; onChange: (next: Set<string>) => void };

/**
 * SRC filter: one button with a count of active choices that opens a panel of checkbox sections.
 * Each section filters on its own; inside a section, ticked options combine with OR.
 * Keyboard: the button opens it, Tab moves through the checkboxes, Escape closes and returns focus.
 */
/** With `summary`, the button reads "Label: summary" (one filter per button); without, it shows a count. */
export function FilterMenu({ sections, onReset, resetLabel = 'Reset', label = 'Filter', summary, isDefault }: {
  sections: FilterSection[]; onReset: () => void; resetLabel?: string; label?: string; summary?: string; isDefault?: boolean;
}) {
  const id = useId();
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; maxH: number } | null>(null);
  const active = sections.reduce((n, s) => n + s.selected.size, 0);
  const highlighted = summary !== undefined ? !isDefault : active > 0;

  useLayoutEffect(() => {
    if (!open || !btn.current || !pop.current) return;
    const r = btn.current.getBoundingClientRect();
    const w = pop.current.offsetWidth;
    setPos({ left: Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8)), top: r.bottom + 6, maxH: window.innerHeight - r.bottom - 16 });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    pop.current?.querySelector<HTMLInputElement>('input')?.focus();
    const away = (e: PointerEvent) => {
      if (!btn.current?.contains(e.target as Node) && !pop.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  const close = () => { setOpen(false); btn.current?.focus(); };
  const toggle = (s: FilterSection, v: string) => {
    const next = new Set(s.selected);
    if (next.has(v)) next.delete(v); else next.add(v);
    s.onChange(next);
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
        className={clsx(
          'inline-flex h-10 items-center sm:h-8 gap-2 rounded-lg border bg-surface px-3 text-[13px] font-medium transition-colors',
          open || highlighted ? 'border-navy text-navy' : 'border-line-strong text-ink-2 hover:border-ink-4',
        )}
      >
        {summary !== undefined ? <span><span className="font-normal text-ink-3">{label}:</span> {summary}</span> : label}
        {summary === undefined && active > 0 && <span className="tabular inline-flex min-w-[18px] justify-center rounded-full bg-navy px-1 text-[11px] font-semibold leading-[18px] text-white" aria-label={`${active} active`}>{active}</span>}
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className={clsx('transition-transform', open && 'rotate-180')}><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && createPortal(
        <div
          ref={pop}
          id={id}
          role="dialog"
          aria-label={label}
          onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } }}
          style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999, maxHeight: pos?.maxH }}
          className="scrollbar-thin fixed z-[70] w-[260px] overflow-y-auto rounded-xl border border-line bg-surface py-1.5 text-ink shadow-[0_1px_2px_rgba(10,35,66,0.06),0_10px_28px_rgba(10,35,66,0.12)]"
        >
          {sections.map((s, i) => (
            <fieldset key={s.id} className={clsx('px-1.5 pb-1', i > 0 && 'mt-1 border-t border-line pt-1')}>
              <legend className={clsx('px-2.5 pb-1 pt-2 text-[11px] font-medium uppercase tracking-[0.06em] text-ink-3', sections.length === 1 && 'sr-only')}>{s.title}</legend>
              {s.options.map((o) => (
                <label key={o.value} className="flex min-h-10 cursor-pointer sm:min-h-8 items-center gap-2.5 rounded-lg px-2.5 py-1 text-[13px] hover:bg-canvas">
                  <Checkbox checked={s.selected.has(o.value)} onChange={() => toggle(s, o.value)} aria-label={o.text} />
                  <span className="min-w-0 flex-1">{o.label}</span>
                  {/* Count as a soft pill, the same counter style as the rest of the product; an empty option reads quieter. */}
                  {o.count !== undefined && (
                    <span className={clsx('tabular inline-flex h-5 min-w-6 items-center justify-center rounded-full px-1.5 text-[11.5px] font-medium',
                      o.count !== 0 && o.count !== '0' ? 'bg-[#dbe5f4] text-navy' : 'bg-surface text-ink-3 ring-1 ring-inset ring-line')}>{o.count}</span>
                  )}
                </label>
              ))}
            </fieldset>
          ))}
          {/* Choices apply at once, so there is no Done: clicking outside or Escape closes, as in GitHub or Linear.
              The reset link appears only once something differs from the default. */}
          {highlighted && (
            <div className="mt-1 border-t border-line px-1.5 pt-1">
              <button type="button" className="flex min-h-8 w-full items-center rounded-lg px-2.5 text-left text-[13px] text-ink-2 hover:bg-sunken hover:text-ink" onClick={onReset}>{resetLabel}</button>
            </div>
          )}
        </div>,
        btn.current?.closest('dialog, [role=dialog], main, aside, nav, header') ?? document.body,
      )}
    </>
  );
}
