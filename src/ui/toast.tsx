import clsx from 'clsx';
import { createStore, useStore } from '../lib/store';
import { IconCheck, IconX } from './icons';

interface Toast { id: number; text: string; tone: 'success' | 'info' | 'error'; action?: { label: string; href: string } }
const store = createStore<{ items: Toast[] }>(() => ({ items: [] }));
let seq = 1;

export function toast(text: string, opts: { tone?: Toast['tone']; action?: Toast['action'] } = {}) {
  const t: Toast = { id: seq++, text, tone: opts.tone ?? 'success', action: opts.action };
  store.set((s) => ({ items: [...s.items, t].slice(-3) }));
  setTimeout(() => dismiss(t.id), 5000);
}
const dismiss = (id: number) => store.set((s) => ({ items: s.items.filter((x) => x.id !== id) }));

export function Toaster({ placement = 'bottom' }: { placement?: 'bottom' | 'top' }) {
  const items = useStore(store, (s) => s.items);
  // On the navy toast the success mark uses Tea Green, the brand's colour for dark surfaces (as on the logo and avatar),
  // instead of the status emerald. Phones: toasts sit above the bottom tab bar.
  return (
    <div className={clsx('pointer-events-none fixed left-1/2', placement === 'top' ? 'top-[calc(64px+env(safe-area-inset-top))]' : 'bottom-[calc(72px+env(safe-area-inset-bottom))] md:bottom-4', 'z-50 flex -translate-x-1/2 flex-col items-center gap-2 md:left-auto md:right-4 md:translate-x-0 md:items-end')} aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className="pointer-events-auto flex min-w-[280px] max-w-[420px] items-center gap-3 rounded-xl bg-navy px-3.5 py-2.5 text-[13px] text-white shadow-[var(--shadow-pop)]">
          <span className={clsx('flex size-5 shrink-0 items-center justify-center rounded-full', t.tone === 'error' ? 'bg-critical-fill text-navy' : t.tone === 'info' ? 'bg-brand' : 'bg-mint text-navy')}>
            {t.tone === 'error' ? <IconX size={12} /> : <IconCheck size={12} />}
          </span>
          <span className="flex-1">{t.text}</span>
          {t.action && (
            <a href={t.action.href} onClick={() => dismiss(t.id)} className="font-medium text-mint hover:text-white">{t.action.label}</a>
          )}
          <button aria-label="Dismiss" onClick={() => dismiss(t.id)} className="-my-3 -mr-3 grid size-11 shrink-0 place-items-center text-white/50 hover:text-white"><IconX size={14} /></button>
        </div>
      ))}
    </div>
  );
}
