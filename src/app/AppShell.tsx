import clsx from 'clsx';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useRoute } from '../lib/router';
import { useOps } from '../state/ops';
import { isOpenWorkOrder } from '../domain/rules';
import {
  IconChart, IconClipboard, IconFlask, IconInfo, IconMap, IconStation,
} from '../ui/icons';
import { DemoControls } from './DemoControls';
import { AnimatedRat } from '../ui/AnimatedRat';

export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={clsx('inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-navy', className)} aria-hidden="true">
      <img src="./brand/symbol-mint.png" alt="" className="w-[78%]" />
    </span>
  );
}

const NAV = [
  { to: '/overview', label: 'Overview', icon: IconMap, match: 'overview', badge: false },
  { to: '/stations', label: 'Stations', icon: IconStation, match: 'stations' },
  { to: '/interventions', label: 'Interventions', icon: IconClipboard, match: 'interventions', badge: true },
  { to: '/analytics', label: 'Analytics', icon: IconChart, match: 'analytics', badge: false },
  { to: '/about', label: 'About', icon: IconInfo, match: 'about' },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { segments } = useRoute();
  const openWos = useOps((s) => s.workOrders.filter(isOpenWorkOrder).length);

  return (
    <div className="flex h-dvh">
      <a href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-navy focus:px-3 focus:py-2 focus:text-[13px] focus:font-medium focus:text-white">
        Skip to content
      </a>
      {/* Icons only on tablet (md), full labels from lg */}
      <aside className="relative hidden w-[68px] shrink-0 flex-col overflow-hidden bg-navy text-white md:flex lg:w-[240px]">
        {/* Soft brand glow, purely decorative */}
        <div aria-hidden="true" className="pointer-events-none absolute -left-24 -top-24 size-72 rounded-full bg-[radial-gradient(circle,rgb(8_126_139/0.45),transparent_65%)]" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 -right-24 size-72 rounded-full bg-[radial-gradient(circle,rgb(199_255_218/0.10),transparent_65%)]" />
        <Link to="/overview" aria-label="Smart Rodent Control, go to Overview" className="relative flex h-16 items-center gap-2.5 rounded-lg px-4 outline-offset-[-4px] hover:opacity-90">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-mint"><AnimatedRat tone="navy" className="w-[76%]" /></span>
          <div className="hidden leading-tight lg:block">
            <div className="whitespace-nowrap text-[13.5px] font-semibold tracking-[-0.01em]">Smart Rodent Control</div>
            <div className="text-[11px] text-mint/70">Operations · Antwerp</div>
          </div>
        </Link>
        <nav aria-label="Primary" className="relative flex flex-col items-center gap-1.5 px-3 pt-3 lg:items-stretch lg:gap-0.5">
          <p className="hidden px-2.5 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-white/35 lg:block">Workspace</p>
          {NAV.map((n) => {
            const active = segments[0] === n.match;
            const Icon = n.icon;
            return (
              <Link
                key={n.to}
                to={n.to}
                aria-current={active ? 'page' : undefined}
                title={n.label}
                className={clsx(
                  // Tablet: a square icon button with the counter on its corner. Desktop: full-width row with label.
                  'group relative flex size-10 items-center justify-center rounded-lg text-[13.5px] font-medium transition-colors lg:h-9 lg:w-auto lg:justify-start lg:gap-2.5 lg:px-2.5',
                  active ? 'bg-white/10 text-white' : 'text-white/65 hover:bg-white/5 hover:text-white',
                )}
              >
                {active && <span aria-hidden="true" className="absolute -left-3 top-1.5 hidden h-6 w-[3px] rounded-r-full bg-mint lg:block" />}
                <Icon className={active ? 'text-mint' : 'text-white/45 group-hover:text-white/80'} />
                <span className="sr-only lg:not-sr-only">{n.label}</span>
                {n.badge && openWos > 0 && (
                  <span className="tabular absolute -right-1.5 -top-1.5 min-w-[18px] rounded-full bg-mint px-1 text-center text-[11px] font-semibold leading-[18px] text-navy ring-2 ring-navy lg:static lg:ml-auto lg:min-w-0 lg:px-1.5 lg:leading-normal lg:ring-0">{openWos}</span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="relative mt-auto flex flex-col gap-2.5 p-3">
          <TestEvents inSidebar />
          <div className="flex items-center gap-2.5 px-1 pt-1">
            <span className="inline-flex size-8 items-center justify-center rounded-full bg-mint text-[11px] font-semibold text-navy ring-2 ring-mint/25">AS</span>
            <span className="hidden leading-tight lg:inline">
              <span className="block text-[12.5px] font-medium">Alex Santos</span>
              <span className="text-[11.5px] text-white/50">Pest control supervisor</span>
            </span>
          </div>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col overflow-y-auto lg:overflow-hidden">
        <MobileNav />
        <main id="main" tabIndex={-1} className="flex min-h-0 flex-1 flex-col outline-none">{children}</main>
      </div>
    </div>
  );
}

function MobileNav() {
  const { segments } = useRoute();
  return (
    <nav aria-label="Primary" className="flex h-12 shrink-0 items-center gap-1 overflow-x-auto border-b border-line bg-surface px-2 md:hidden">
      <BrandMark className="mr-1 size-6" />
      {NAV.map((n) => (
        <Link key={n.to} to={n.to} aria-current={segments[0] === n.match ? 'page' : undefined}
          className={clsx('h-8 whitespace-nowrap rounded-md px-2.5 text-[13px] leading-8 font-medium', segments[0] === n.match ? 'bg-brand-soft text-navy' : 'text-ink-2')}>
          {n.label}
        </Link>
      ))}
    </nav>
  );
}

/** Test events are a demo tool, not page content: they live at the foot of the sidebar
 *  (and in the header only on phones, where there is no sidebar). */
function TestEvents({ inSidebar }: { inSidebar?: boolean }) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  return (
    <div className={inSidebar ? undefined : 'relative'}>
      <button
        ref={btnRef}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Test events"
        className={clsx(
          'inline-flex h-9 items-center gap-1.5 rounded-lg border border-dashed px-3 text-[13px] font-medium transition-colors',
          inSidebar
            ? clsx('w-full justify-center border-white/25 text-white/75 hover:bg-white/5 hover:text-white', open && 'bg-white/10 text-white')
            : clsx('border-brand/60 text-[#06606a] hover:bg-teal-soft', open && 'border-brand bg-teal-soft'),
        )}
      >
        {/* Icon only where the button has no room for its label (icon sidebar on tablet). */}
        <IconFlask className={inSidebar ? 'shrink-0 lg:hidden' : 'hidden'} />
        <span className={inSidebar ? 'sr-only lg:not-sr-only' : undefined}>Test events</span>
      </button>
      {open && <DemoControls className={inSidebar ? 'fixed bottom-16 left-[76px] lg:left-[248px]' : undefined} onClose={() => { setOpen(false); btnRef.current?.focus(); }} />}
    </div>
  );
}

/** Page header with title, optional meta and actions. */
export function PageHeader({ title, meta, actions }: { title: string; meta?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-surface px-5 py-2.5">
      <div className="min-w-0">
        <h1 className="text-[17px] font-semibold tracking-[-0.015em]">{title}</h1>
        {meta && <div className="text-[12.5px] text-ink-3">{meta}</div>}
      </div>
      <div className="ml-auto flex items-center gap-2">
        {actions}
        <div className="md:hidden"><TestEvents /></div>
      </div>
    </header>
  );
}
