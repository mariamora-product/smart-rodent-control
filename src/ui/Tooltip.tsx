import { cloneElement, isValidElement, useId, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Explains a badge, label or action on hover and on keyboard focus.
 * - Optional title line, then the explanation, with a small arrow pointing at the trigger.
 * - Opens above the trigger when there's room, so it doesn't cover what you read next.
 * - Rendered in a portal inside the trigger's landmark, with fixed position, so nothing clips it.
 * - The trigger is focusable and points at the text with aria-describedby; Escape hides it,
 *   and the pointer can move onto it (WCAG 1.4.13).
 * For buttons and links pass `interactive`: the child keeps its own focus and gets aria-describedby.
 */
export function Tooltip({ title, content, children, className, interactive }: {
  title?: ReactNode; content: ReactNode; children: ReactNode; className?: string; interactive?: boolean;
}) {
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const hideTimer = useRef<number | undefined>(undefined);
  const showTimer = useRef<number | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; arrow: number; above: boolean } | null>(null);

  // A short delay on hover avoids tips flashing while the pointer crosses the page; focus opens at once.
  const show = (delay = 0) => {
    window.clearTimeout(hideTimer.current);
    window.clearTimeout(showTimer.current);
    showTimer.current = window.setTimeout(() => setOpen(true), delay);
  };
  const hide = () => {
    window.clearTimeout(showTimer.current);
    hideTimer.current = window.setTimeout(() => setOpen(false), 80);
  };

  useLayoutEffect(() => {
    if (!open) { setPos(null); return; }
    if (!ref.current || !tipRef.current) return;
    const r = ref.current.getBoundingClientRect();
    const t = tipRef.current.getBoundingClientRect();
    const above = r.top - 10 - t.height > 8;
    const left = Math.min(Math.max(8, r.left + r.width / 2 - t.width / 2), window.innerWidth - t.width - 8);
    const arrow = Math.min(Math.max(14, r.left + r.width / 2 - left), t.width - 14);
    setPos({ left, top: above ? r.top - 10 - t.height : r.bottom + 10, arrow, above });
  }, [open]);

  const body = (
    <>
      {title && <span className="mb-1 block text-[12.5px] font-semibold text-ink">{title}</span>}
      <span className="block">{content}</span>
    </>
  );

  return (
    <span
      ref={ref}
      tabIndex={interactive ? undefined : 0}
      aria-describedby={!interactive && open ? id : undefined}
      className={className ?? 'inline-flex rounded-[7px] outline-offset-2'}
      onMouseEnter={() => show(250)}
      onMouseLeave={hide}
      onFocus={() => show(0)}
      onBlur={() => { window.clearTimeout(showTimer.current); setOpen(false); }}
      onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
    >
      {interactive && isValidElement(children)
        ? cloneElement(children as ReactElement<{ 'aria-describedby'?: string }>, { 'aria-describedby': id })
        : children}
      {interactive && !open && <span id={id} hidden>{body}</span>}
      {open && createPortal(
        <span
          ref={tipRef}
          id={id}
          role="tooltip"
          onMouseEnter={() => show(0)}
          onMouseLeave={hide}
          style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999 }}
          className="tip-in fixed z-[60] block w-max max-w-[260px] rounded-[10px] border border-line bg-surface px-3.5 py-2.5 text-left text-[12.5px] font-normal leading-[1.45] text-ink-3 shadow-[0_1px_2px_rgba(10,35,66,0.06),0_10px_28px_rgba(10,35,66,0.12)]"
        >
          {body}
          {pos && (
            <span
              aria-hidden="true"
              style={{ left: pos.arrow - 5 }}
              className={pos.above
                ? 'absolute -bottom-[6px] size-[10px] rotate-45 border-b border-r border-line bg-surface'
                : 'absolute -top-[6px] size-[10px] rotate-45 border-l border-t border-line bg-surface'}
            />
          )}
        </span>,
        ref.current?.closest('dialog, [role=dialog], main, aside, nav, header') ?? document.body,
      )}
    </span>
  );
}
