import clsx from 'clsx';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { fromLocalInputValue, toLocalInputValue } from '../lib/time';
import { Select } from './Select';

/**
 * SRC date and time picker. Value is a datetime-local string in Antwerp time ("2026-12-03T09:00"),
 * so it drops in where <input type="datetime-local"> was. Sundays and past days can't be picked:
 * those are the same rules the work-order checks apply.
 */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const pad = (n: number) => String(n).padStart(2, '0');
const key = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
/** Day of week, Monday = 0, for a calendar date (no time zone involved). */
const dow = (y: number, m: number, d: number) => (new Date(Date.UTC(y, m, d)).getUTCDay() + 6) % 7;
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

const TIMES = Array.from({ length: 23 }, (_, i) => `${pad(7 + Math.floor(i / 2))}:${i % 2 ? '30' : '00'}`); // 07:00–18:00

export function formatDue(v: string) {
  if (!v) return '';
  const [date, time] = v.split('T');
  const [y, m, d] = date.split('-').map(Number);
  return `${WD[dow(y, m - 1, d)]} ${d} ${MONTHS[m - 1].slice(0, 3)} ${y} · ${time}`;
}

export function DateTimeField({ id, value, onChange, invalid, describedBy }: {
  id?: string; value: string; onChange: (v: string) => void; invalid?: boolean; describedBy?: string;
}) {
  const popId = useId();
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const today = toLocalInputValue(new Date().toISOString()).slice(0, 10);
  const [date, time = '09:00'] = (value || `${today}T09:00`).split('T');
  const [vy, vm] = date.split('-').map(Number);
  const [view, setView] = useState({ y: vy, m: vm - 1 });
  const [focusDay, setFocusDay] = useState(date);

  useEffect(() => { if (open) { setView({ y: vy, m: vm - 1 }); setFocusDay(date); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    if (!open || !btn.current || !pop.current) return;
    const r = btn.current.getBoundingClientRect();
    const h = pop.current.offsetHeight, w = pop.current.offsetWidth;
    const up = r.bottom + 8 + h > window.innerHeight && r.top - 8 - h > 0;
    setPos({ left: Math.min(Math.max(8, r.right - w), window.innerWidth - w - 8), top: up ? r.top - 8 - h : r.bottom + 8 });
  }, [open, view]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!btn.current?.contains(e.target as Node) && !pop.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  useEffect(() => {
    if (open) pop.current?.querySelector<HTMLButtonElement>(`[data-day="${focusDay}"]`)?.focus();
  }, [open, focusDay, view]);

  const blocked = (k: string) => k < today || dow(...(k.split('-').map((n, i) => (i === 1 ? Number(n) - 1 : Number(n))) as [number, number, number])) === 6;
  const choose = (k: string, t = time) => onChange(`${k}T${t}`);
  const shift = (k: string, days: number) => {
    const [y, m, d] = k.split('-').map(Number);
    const n = new Date(Date.UTC(y, m - 1, d + days));
    return key(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate());
  };
  const close = () => { setOpen(false); btn.current?.focus(); };

  const onGridKey = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (!step) return;
    e.preventDefault();
    const next = shift(focusDay, step);
    const [ny, nm] = next.split('-').map(Number);
    setView({ y: ny, m: nm - 1 });
    setFocusDay(next);
  };

  const first = dow(view.y, view.m, 1);
  const cells: (string | null)[] = [...Array(first).fill(null), ...Array.from({ length: daysIn(view.y, view.m) }, (_, i) => key(view.y, view.m, i + 1))];
  const times = TIMES.includes(time) ? TIMES : [...TIMES, time].sort();
  const quick = [
    { label: 'Today, 17:00', v: `${today}T17:00` },
    { label: 'Tomorrow, 12:00', v: `${shift(today, 1)}T12:00` },
    { label: 'In 2 days, 12:00', v: `${shift(today, 2)}T12:00` },
  ].filter((q) => !blocked(q.v.slice(0, 10)))
    .filter((q) => Date.parse(fromLocalInputValue(q.v)) > Date.now());

  return (
    <>
      <button
        ref={btn}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onClick={() => setOpen((o) => !o)}
        className={clsx(
          'flex h-9 w-full items-center gap-2 rounded-lg border bg-surface pl-3 pr-2.5 text-left text-[13.5px] transition-colors',
          invalid ? 'border-critical ring-3 ring-critical/15' : open ? 'border-brand ring-3 ring-brand/15' : 'border-line-strong hover:border-ink-4',
        )}
      >
        <span className={clsx('flex-1 truncate', !value && 'text-ink-3')}>{value ? formatDue(value) : 'Pick a date and time'}</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="text-ink-3" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
      </button>
      {open && createPortal(
        <div
          ref={pop}
          role="dialog"
          aria-label="Choose due date and time"
          id={popId}
          style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999 }}
          className="fixed z-[70] w-[300px] rounded-xl border border-line bg-surface p-3 text-ink shadow-[var(--shadow-pop)]"
          onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }}
        >
          {quick.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {quick.map((q) => (
                <button key={q.label} type="button" onClick={() => { onChange(q.v); close(); }}
                  className={clsx('h-7 rounded-full border px-2.5 text-[12px] font-medium', value === q.v ? 'border-brand bg-teal-soft text-[#06606a]' : 'border-line-strong text-ink-2 hover:bg-sunken')}>
                  {q.label}
                </button>
              ))}
            </div>
          )}
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label="Previous month" className="flex size-8 items-center justify-center rounded-lg text-ink-2 hover:bg-sunken"
              onClick={() => setView((v) => (v.m === 0 ? { y: v.y - 1, m: 11 } : { y: v.y, m: v.m - 1 }))}>‹</button>
            <span className="text-[13.5px] font-semibold" aria-live="polite">{MONTHS[view.m]} {view.y}</span>
            <button type="button" aria-label="Next month" className="flex size-8 items-center justify-center rounded-lg text-ink-2 hover:bg-sunken"
              onClick={() => setView((v) => (v.m === 11 ? { y: v.y + 1, m: 0 } : { y: v.y, m: v.m + 1 }))}>›</button>
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center" role="group" aria-label={`${MONTHS[view.m]} ${view.y}`} onKeyDown={onGridKey}>
            {WD.map((w) => <span key={w} aria-hidden="true" className={clsx('pb-1 text-[11px] font-medium', w === 'Sun' ? 'text-ink-4' : 'text-ink-3')}>{w.slice(0, 2)}</span>)}
            {cells.map((k, i) => {
              if (!k) return <span key={`e${i}`} />;
              const d = Number(k.slice(8));
              const off = blocked(k);
              const sel = k === date && !!value;
              const isToday = k === today;
              return (
                <button
                  key={k}
                  type="button"
                  data-day={k}
                  tabIndex={k === focusDay ? 0 : -1}
                  aria-disabled={off || undefined}
                  aria-pressed={sel}
                  aria-label={`${formatDue(`${k}T${time}`).split(' · ')[0]}${off ? (k < today ? ', in the past' : ', day off') : ''}`}
                  onClick={() => !off && (choose(k), setFocusDay(k))}
                  className={clsx(
                    'relative flex h-9 items-center justify-center rounded-lg text-[13px] tabular',
                    off ? 'cursor-not-allowed text-ink-4 line-through decoration-ink-4/60' : sel ? 'bg-navy font-semibold text-white' : 'hover:bg-teal-soft',
                    isToday && !sel && 'font-semibold text-brand-strong',
                  )}
                >
                  {d}
                  {isToday && <span aria-hidden="true" className={clsx('absolute bottom-1 size-1 rounded-full', sel ? 'bg-mint' : 'bg-brand')} />}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
            <span className="text-[12.5px] font-medium text-ink-2">Time</span>
            <Select aria-label="Due time" value={time} onChange={(e) => choose(date, e.target.value)} className="w-[110px]">
              {times.map((t) => <option key={t} value={t}>{t}</option>)}
            </Select>
            <button type="button" onClick={close} className="ml-auto h-8 rounded-lg bg-navy px-3 text-[13px] font-medium text-white hover:bg-navy/90">Done</button>
          </div>
          <p className="mt-2 text-[11.5px] text-ink-3">Antwerp time. Sundays are days off.</p>
        </div>,
        btn.current?.closest('dialog, [role=dialog], main, aside, nav, header') ?? document.body,
      )}
    </>
  );
}
