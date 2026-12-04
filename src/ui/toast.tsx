import clsx from 'clsx';
import { createStore, useStore } from '../lib/store';
import { IconCheck, IconX } from './icons';

interface Toast { id: number; text: string; tone: 'success' | 'info' | 'error'; action?: { label: string; href: string }; undo?: () => void }
const store = createStore<{ items: Toast[] }>(() => ({ items: [] }));
let seq = 1;

/** Every toast that reports a change can carry Undo: it puts the data back as it was just before that change. */
export function toast(text: string, opts: { tone?: Toast['tone']; action?: Toast['action']; undo?: () => void } = {}) {
  const t: Toast = { id: seq++, text, tone: opts.tone ?? 'success', action: opts.action, undo: opts.undo };
  store.set((s) => ({ items: [...s.items, t].slice(-3) }));
  // A little longer when there is something to undo, so there is time to reach the button.
  setTimeout(() => dismiss(t.id), opts.undo ? 8000 : 5000);
}
const dismiss = (id: number) => store.set((s) => ({ items: s.items.filter((x) => x.id !== id) }));

/** `className` replaces the default placement (the field app pins toasts just above its own bottom bar). */
export function Toaster({ placement = 'bottom', className }: { placement?: 'bottom' | 'top'; className?: string }) {
  const items = useStore(store, (s) => s.items);
  // On the navy toast the success mark uses Tea Green, the brand's colour for dark surfaces (as on the logo and avatar),
  // instead of the status emerald. Phones: toasts sit above the bottom tab bar.
  return (
    <div className={className ? clsx('pointer-events-none z-50 flex flex-col items-center gap-2', className) : clsx('pointer-events-none fixed left-1/2', placement === 'top' ? 'top-[calc(64px+env(safe-area-inset-top))]' : 'bottom-[calc(72px+env(safe-area-inset-bottom))] md:bottom-4', 'z-50 flex -translate-x-1/2 flex-col items-center gap-2 md:left-auto md:right-4 md:translate-x-0 md:items-end')} aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className="pointer-events-auto flex min-w-[280px] max-w-[420px] items-center gap-3 rounded-xl bg-navy px-3.5 py-2.5 text-[13px] text-white shadow-[var(--shadow-pop)]">
          <span className={clsx('flex size-5 shrink-0 items-center justify-center rounded-full', t.tone === 'error' ? 'bg-critical-fill text-navy' : 'bg-mint text-navy')}>
            {t.tone === 'error' ? <IconX size={12} /> : <IconCheck size={12} />}
          </span>
          <span className="flex-1">{t.text}</span>
          {/* Undo and close sit together as one group: no flex gap between them, and the close button's 44 px touch
              area overlaps the space instead of adding to it, so the two read as a pair. */}
          <span className="-my-3 -mr-3 flex shrink-0 items-center">
            {t.undo && (
              <button type="button" onClick={() => { t.undo!(); dismiss(t.id); toast('Undone', { tone: 'info' }); }}
                className="min-h-8 rounded-md px-1.5 font-medium text-mint hover:text-white">Undo</button>
            )}
            {t.action && (
              <a href={t.action.href} onClick={() => dismiss(t.id)} className="px-1.5 font-medium text-mint hover:text-white">{t.action.label}</a>
            )}
            <button aria-label="Dismiss" onClick={() => dismiss(t.id)} className={clsx('grid size-11 shrink-0 place-items-center text-[#8591a0] hover:text-white', (t.undo || t.action) && '-ml-2')}><IconX size={18} strokeWidth={2.2} /></button>
          </span>
        </div>
      ))}
    </div>
  );
}
