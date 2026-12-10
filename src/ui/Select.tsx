import clsx from 'clsx';
import {
  Children, isValidElement, useEffect, useId, useLayoutEffect, useRef, useState,
  type ChangeEvent, type ReactElement, type ReactNode, type SelectHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';

type Opt = { value: string; label: string; disabled?: boolean };

/** Reads <option> children (also inside arrays and fragments) into plain options. */
function readOptions(children: ReactNode): Opt[] {
  const out: Opt[] = [];
  const walk = (n: ReactNode) => Children.forEach(n, (c) => {
    if (!isValidElement(c)) return;
    const el = c as ReactElement<{ value?: string; children?: ReactNode; disabled?: boolean }>;
    if (el.type === 'option') {
      const label = Children.toArray(el.props.children).join('');
      out.push({ value: String(el.props.value ?? label), label, disabled: el.props.disabled });
    } else walk(el.props.children);
  });
  walk(children);
  return out;
}

const Check = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" aria-hidden="true"><path d="m5 12 5 5 9-10" /></svg>
);
const Chevron = ({ open }: { open: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className={clsx('shrink-0 text-ink-3 transition-transform', open && 'rotate-180')}><path d="m6 9 6 6 6-6" /></svg>
);

/**
 * SRC select: same API as a native <select> with <option> children, drawn in the product's style.
 * Keyboard: Enter/Space/↓ opens, ↑/↓/Home/End move, typing jumps to a match, Enter picks, Escape closes.
 */
export function Select({ value, onChange, children, className, id, disabled, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  const opts = readOptions(children);
  const listId = useId();
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const touchList = open && !!btn.current?.closest('.field-app');
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; top: number; width: number; maxH: number } | null>(null);
  const typed = useRef({ text: '', at: 0 });
  const current = opts.findIndex((o) => o.value === String(value ?? ''));
  const selected = opts[current] ?? opts[0];

  const pick = (i: number) => {
    const o = opts[i];
    if (!o || o.disabled) return;
    onChange?.({ target: { value: o.value }, currentTarget: { value: o.value } } as unknown as ChangeEvent<HTMLSelectElement>);
    setOpen(false);
    btn.current?.focus();
  };
  const move = (from: number, dir: 1 | -1) => {
    for (let i = from + dir; i >= 0 && i < opts.length; i += dir) if (!opts[i].disabled) return i;
    return from;
  };
  const show = () => { setActive(Math.max(0, current)); setOpen(true); };

  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    const up = below < 220 && above > below;
    const maxH = Math.min(320, up ? above : below);
    // Fixed width; if it would run past the viewport, align it to the button's right edge (and never off-screen).
    const width = Math.min(Math.max(r.width, 200), window.innerWidth - 16);
    const left = r.left + width > window.innerWidth - 8 ? Math.max(8, Math.min(r.right, window.innerWidth - 8) - width) : r.left;
    setPos({ left, width, top: up ? r.top - 6 - Math.min(maxH, opts.length * 36 + 8) : r.bottom + 6, maxH });
  }, [open, opts.length]);

  useEffect(() => {
    if (!open) return;
    list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!btn.current?.contains(e.target as Node) && !list.current?.contains(e.target as Node)) setOpen(false);
    };
    const close = () => setOpen(false);
    document.addEventListener('pointerdown', away);
    window.addEventListener('resize', close);
    return () => { document.removeEventListener('pointerdown', away); window.removeEventListener('resize', close); };
  }, [open]);

  const onKey = (e: React.KeyboardEvent) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show(); }
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => move(a, 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => move(a, -1)); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(move(-1, 1)); }
    else if (e.key === 'End') { e.preventDefault(); setActive(move(opts.length, -1)); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(active); }
    else if (e.key === 'Tab') setOpen(false);
    else if (e.key.length === 1) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.at < 600 ? typed.current.text : '') + e.key.toLowerCase(), at: now };
      const i = opts.findIndex((o) => !o.disabled && o.label.toLowerCase().startsWith(typed.current.text));
      if (i >= 0) setActive(i);
    }
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        id={id}
        disabled={disabled}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-label={rest['aria-label']}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKey}
        className={clsx(
          'flex h-9 items-center gap-2 rounded-lg border bg-surface pl-3 pr-2 text-left text-[13.5px] text-ink transition-colors touchy:h-11',
          open ? 'border-brand ring-3 ring-brand/15' : 'border-ink-4 hover:border-ink-3',
          'disabled:cursor-not-allowed disabled:opacity-60',
          !/\bw-/.test(className ?? '') && 'w-full', className,
        )}
      >
        <span className="min-w-0 flex-1 truncate">{selected?.label}</span>
        <Chevron open={open} />
      </button>
      {open && createPortal(
        <ul
          ref={list}
          id={listId}
          role="listbox"
          aria-label={rest['aria-label']}
          tabIndex={-1}
          style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999, width: pos?.width, maxHeight: pos?.maxH }}
          className="scrollbar-thin fixed z-[70] overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-[var(--shadow-pop)]"
        >
          {opts.map((o, i) => (
            <li
              key={o.value + i}
              id={`${listId}-${i}`}
              data-i={i}
              role="option"
              aria-selected={i === current}
              aria-disabled={o.disabled || undefined}
              onPointerEnter={() => !o.disabled && setActive(i)}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => pick(i)}
              className={clsx(
                'flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13.5px] touchy:min-h-11',
                // The list is portalled out of the field app, so it carries the field's touch size itself.
                touchList && 'min-h-11',
                o.disabled ? 'cursor-not-allowed text-ink-4' : i === active ? 'bg-sunken text-ink' : 'text-ink',
                i === current && 'font-medium',
              )}
            >
              <span className="min-w-0 flex-1">{o.label}</span>
              <span className={clsx('text-navy', i !== current && 'invisible')}><Check /></span>
            </li>
          ))}
        </ul>,
        btn.current?.closest('dialog, [role=dialog], main, aside, nav, header') ?? document.body,
      )}
    </>
  );
}
