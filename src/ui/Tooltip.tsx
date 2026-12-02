import { cloneElement, isValidElement, useId, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Explains a badge or label on hover and on keyboard focus.
 * - Rendered in a portal with fixed position, so scroll containers and tables never clip it.
 * - The trigger is focusable and points at the text with aria-describedby.
 * - Escape hides it, and the pointer can move onto it (WCAG 1.4.13).
 */
/** For buttons and links pass `interactive`: the child keeps its own focus and gets aria-describedby. */
export function Tooltip({ content, children, className, interactive }: { content: ReactNode; children: ReactNode; className?: string; interactive?: boolean }) {
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const hideTimer = useRef<number | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  const show = () => { window.clearTimeout(hideTimer.current); setOpen(true); };
  const hide = () => { hideTimer.current = window.setTimeout(() => setOpen(false), 80); };

  useLayoutEffect(() => {
    if (!open || !ref.current || !tipRef.current) return;
    const r = ref.current.getBoundingClientRect();
    const t = tipRef.current.getBoundingClientRect();
    // Prefer above the trigger, so the tip doesn't cover what you read next; fall back to below.
    const above = r.top - 8 - t.height > 8;
    const left = Math.min(Math.max(8, r.left + r.width / 2 - t.width / 2), window.innerWidth - t.width - 8);
    setPos({ left, top: above ? r.top - 8 - t.height : r.bottom + 8 });
  }, [open]);

  return (
    <span
      ref={ref}
      tabIndex={interactive ? undefined : 0}
      aria-describedby={!interactive && open ? id : undefined}
      className={className ?? 'inline-flex rounded-[7px] outline-offset-2'}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={() => setOpen(false)}
      onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
    >
      {interactive && isValidElement(children)
        ? cloneElement(children as ReactElement<{ 'aria-describedby'?: string }>, { 'aria-describedby': id })
        : children}
      {interactive && !open && <span id={id} hidden>{content}</span>}
      {open && createPortal(
        <span
          ref={tipRef}
          id={id}
          role="tooltip"
          onMouseEnter={show}
          onMouseLeave={hide}
          style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999 }}
          className="fixed z-[60] block max-w-[280px] rounded-lg border border-line bg-surface px-3 py-2 text-left text-[12.5px] font-normal leading-snug text-ink-2 shadow-[var(--shadow-pop)] [&_strong]:text-ink"
        >
          {content}
        </span>,
        // Stay inside the trigger's landmark so the text is part of that region.
        ref.current?.closest('dialog, [role=dialog], main, aside, nav, header') ?? document.body,
      )}
    </span>
  );
}
