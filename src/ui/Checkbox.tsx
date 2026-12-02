import clsx from 'clsx';
import type { InputHTMLAttributes } from 'react';
import { IconCheck } from './icons';

/**
 * SRC checkbox: a real input (keyboard, labels and screen readers work as usual) drawn with the product's
 * own check icon. Navy when ticked, line-strong border when not, teal ring only for keyboard focus.
 */
export function Checkbox({ className, size = 16, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'size'> & { size?: number }) {
  return (
    <span className={clsx('relative inline-flex shrink-0', className)} style={{ width: size, height: size }}>
      <input type="checkbox" {...rest}
        className="peer size-full cursor-pointer appearance-none rounded-[4px] border-[1.5px] border-line-strong bg-surface transition-colors
          checked:border-navy checked:bg-navy hover:border-ink-3 checked:hover:border-navy
          focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-1" />
      <IconCheck size={size - 4} strokeWidth={2.5}
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white opacity-0 peer-checked:opacity-100" />
    </span>
  );
}
