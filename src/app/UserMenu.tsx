import clsx from 'clsx';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { IconUser } from '../ui/icons';

const I = (d: ReactNode) => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
const ITEMS: { label: string; icon: ReactNode }[] = [
  { label: 'Profile', icon: <IconUser size={16} /> },
  { label: 'Notification settings', icon: I(<><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></>) },
  { label: 'Team and districts', icon: I(<><circle cx="9" cy="7" r="4" /><path d="M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M16 3.13a4 4 0 0 1 0 7.75M21 21v-2a4 4 0 0 0-3-3.85" /></>) },
  { label: 'Language', icon: I(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>) },
];

/** The user's menu. In the MVP these are placeholders, so each item says "Soon" and is disabled,
 *  rather than looking clickable and doing nothing. */
export function UserMenu({ variant }: { variant: 'sidebar' | 'topbar' }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent | TouchEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', down); document.addEventListener('touchstart', down); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('touchstart', down); document.removeEventListener('keydown', key); };
  }, [open]);

  const sidebar = variant === 'sidebar';
  return (
    <div ref={root} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}
        className={clsx('flex items-center gap-2.5 rounded-lg text-left', sidebar ? 'w-full p-1 hover:bg-white/10 lg:px-1.5' : 'p-0.5 touchy:p-1.5')}>
        <span className={clsx('inline-flex size-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold', sidebar ? 'bg-mint text-navy ring-2 ring-mint/25' : 'bg-navy text-mint')}>AS</span>
        {sidebar && (
          <span className="sr-only leading-tight lg:not-sr-only">
            <span className="block text-[12.5px] font-medium">Alex Santos</span>
            <span className="text-[11.5px] text-white/65">Pest control supervisor</span>
          </span>
        )}
        {!sidebar && <span className="sr-only">Alex Santos, pest control supervisor</span>}
        <span className="sr-only">. Open account menu</span>
      </button>
      {open && (
        <div role="menu" aria-label="Account"
          className={clsx('absolute z-50 w-[248px] rounded-xl border border-line bg-surface p-1.5 text-ink shadow-[var(--shadow-pop)]',
            sidebar ? 'bottom-full left-0 mb-2' : 'right-0 top-full mt-2')}>
          <div className="px-2.5 pb-2 pt-1.5">
            <p className="text-[13px] font-semibold">Alex Santos</p>
            <p className="text-[12px] text-ink-3">Pest control supervisor · Antwerp</p>
          </div>
          <div className="border-t border-line pt-1">
            {ITEMS.map((it) => (
              <div key={it.label} role="menuitem" aria-disabled="true" className="flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-ink-3">
                <span className="text-ink-4">{it.icon}</span>
                {it.label}
                <span className="ml-auto rounded-full bg-sunken px-1.5 py-0.5 text-[10.5px] font-semibold text-ink-3">Soon</span>
              </div>
            ))}
          </div>
          <div className="mt-1 border-t border-line pt-1">
            {/* In the demo, signing out goes back to the start screen to pick the other view. */}
            <a role="menuitem" href="#/start" className="flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-ink hover:bg-canvas">
              <span className="text-ink-3">{I(<><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></>)}</span>
              Sign out
              <span className="ml-auto text-[11.5px] text-ink-3">Demo start</span>
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
