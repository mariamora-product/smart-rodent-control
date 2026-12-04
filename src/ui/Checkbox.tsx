import clsx from 'clsx';
import type { InputHTMLAttributes } from 'react';

/**
 * SRC checkbox: a real input (keyboard, labels and screen readers work as usual) drawn with the product's
 * own check icon. Navy when ticked, line-strong border when not, teal ring only for keyboard focus.
 */
export function Checkbox({ className, size = 16, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'size'> & { size?: number }) {
  return (
    <span className={clsx('relative inline-flex shrink-0', className)} style={{ width: size, height: size }}>
      <input type="checkbox" {...rest}
        className="peer size-full cursor-pointer appearance-none rounded-[30%] border-[1.5px] border-ink-4 bg-surface transition-colors
          checked:border-navy checked:bg-navy hover:border-ink-3 checked:hover:border-navy
          focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-1" />
      <TickMark className="pointer-events-none absolute inset-0 size-full text-white opacity-0 peer-checked:opacity-100" />
    </span>
  );
}

/** The product's tick: a light, compact check with room around it. Same path at every size. */
export function TickMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false" className={className}>
      <path d="M4.6 8.3 6.9 10.6 11.4 5.6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A read-only tick box (checklists), drawn exactly like the Checkbox so both apps show steps the same way. */
export function TickBox({ done, size = 16 }: { done: boolean; size?: number }) {
  return (
    <span aria-hidden="true" style={{ width: size, height: size, borderRadius: Math.round(size * 0.3) }}
      className={done ? 'relative inline-flex shrink-0 bg-healthy text-white' : 'relative inline-flex shrink-0 border-[1.5px] border-ink-4 bg-surface'}>
      {done && <TickMark className="absolute inset-0 size-full" />}
    </span>
  );
}
