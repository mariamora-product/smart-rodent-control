import clsx from 'clsx';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ALERT_LABEL } from '../../domain/labels';
import { isOpenWorkOrder } from '../../domain/rules';
import { defaultChecklist } from '../../domain/checklists';
import { isDayOff, nextWorkingStart } from '../../domain/workdays';
import { downscaleImage } from '../../lib/image';
import type { BlockReason, HoldReason, PartRequest, Priority, RetryWhen, ReviewReason, SparePart } from '../../domain/types';
import { IS_FIELD_APP, Link, navigate, useRoute } from '../../lib/router';
import { useStore } from '../../lib/store';
import { addUpdate, updatesStore, type Push } from './updates';
import { fmtDateTime, fmtRelative, fmtTime, LOCAL_TZ } from '../../lib/time';
import { actions, undoPoint, DEPOT, BLOCK_LABEL, HOLD_LABEL, holdLabel, openPickupFor, REVIEW_LABEL, PART_LABEL, partsSummary, PARTS, partsReady, pendingParts, useOps } from '../../state/ops';
import { useNow, useStationView, useStationViews } from '../../state/selectors';
import { IconBattery, IconChevronLeft, IconChevronRight, IconCircleCheck, IconClipboard, IconClock, IconDroplet, IconCamera, IconHeadset, IconImage, IconMap, IconPin, IconPlus, IconBan, IconBell, IconCheck, IconLock, IconUser, IconUsers, IconWrench, IconX } from '../../ui/icons';
import { BackBar, Button, buttonClass, Card, Dialog, EmptyState, TabGlow, Metric, PriorityBadge, SectionTitle, Segmented, SeverityBadge, StatusBadge, Notice, Tag, Textarea, WorkOrderStatusBadge } from '../../ui/primitives';
import { TickBox } from '../../ui/Checkbox';
import { Select } from '../../ui/Select';
import { THRESHOLDS } from '../../domain/rules';
import { toast, Toaster } from '../../ui/toast';
import { AnimatedRat } from '../../ui/AnimatedRat';
import type { WorkOrder } from '../../domain/types';
import { WorkOrderActions } from '../interventions/WorkOrderActions';
import { FieldTestEvents } from './FieldDemo';

const MapView = lazy(() => import('../../map/MapView').then((m) => ({ default: m.MapView })));

const PRI_RANK: Record<Priority, number> = { urgent: 0, high: 1, normal: 2, low: 3 };
const SESSION_KEY = 'src-field-session';
/** The field app is personal: one signed-in operator. No real auth in the MVP. */
const FIELD_OPERATOR_ID = 'op-1';

// The demo opens already signed in (like an installed app with a saved session); the sign-in screen only shows
// after Sign out, until the next sign-in.
const SIGNED_OUT = 'signed-out';
function readSession(): string | null {
  try { const v = localStorage.getItem(SESSION_KEY); return v === SIGNED_OUT ? null : v ?? FIELD_OPERATOR_ID; } catch { return FIELD_OPERATOR_ID; }
}

/** Mobile-first operator view. Lives outside the desktop shell on purpose. */
export function FieldApp() {
  const { segments } = useRoute();
  const operators = useOps((s) => s.operators);
  const [session, setSession] = useState<string | null>(readSession);
  const signIn = () => { try { localStorage.setItem(SESSION_KEY, FIELD_OPERATOR_ID); } catch { /* in-memory only */ } setSession(FIELD_OPERATOR_ID); navigate('/field'); };
  const signOut = () => { try { localStorage.setItem(SESSION_KEY, SIGNED_OUT); } catch { /* ignore */ } setSession(null); navigate('/field'); };
  const op = operators.find((o) => o.id === session);
  const sub = segments[1];

  const deviceScale = useDeviceScale();
  // Every screen opens at its top (the scroll area is shared between screens, so it would keep the last position).
  const scroller = useRef<HTMLDivElement>(null);
  const screen = !op ? 'signin' : sub === 'profile' ? 'profile' : sub === 'map' ? 'map' : sub === 'updates' ? 'updates' : sub ? 'detail' : 'tasks';
  const tabs = screen === 'tasks' || screen === 'map' || screen === 'updates' || screen === 'profile';
  useEffect(() => { scroller.current?.scrollTo(0, 0); window.scrollTo(0, 0); }, [screen, sub]);

  return (
    <div className="flow-root min-h-dvh bg-canvas md:flex md:h-dvh md:items-center md:justify-center md:overflow-hidden md:bg-[#061527]">
      {/* On a computer the app runs inside an iPhone-sized device (always 390 × 844, scaled down to fit short
          windows), so it reads as the installed app it is. On a phone there is no frame: the app is the screen. */}
      {/* Scaled with a transform inside a box of the scaled size, not CSS zoom: some browsers (Safari) mis-place sticky
          headers inside zoomed content, which pushed the header over the first card. */}
      <div style={deviceScale < 1 ? { width: 412 * deviceScale, height: 866 * deviceScale } : undefined}>
      <div style={deviceScale < 1 ? { transform: `scale(${deviceScale})`, transformOrigin: 'top left' } : undefined} className="md:rounded-[54px] md:bg-[#05080d] md:p-[11px] md:shadow-[0_30px_80px_rgba(0,0,0,0.55)] md:ring-1 md:ring-white/12">
        <div className="relative mx-auto flex min-h-dvh max-w-[480px] flex-col bg-canvas md:h-[844px] md:min-h-0 md:w-[390px] md:overflow-hidden md:rounded-[43px]">
          <StatusBar dark={screen === 'signin' || screen === 'tasks'} />
          <div ref={scroller} className={clsx('flex flex-1 flex-col md:min-h-0 md:overflow-y-auto md:overscroll-contain', tabs && 'pb-[calc(60px+env(safe-area-inset-bottom))] md:pb-[82px]')}>
            {screen === 'signin' ? <SignIn onSignIn={signIn} />
              : screen === 'profile' ? <Profile opId={op!.id} onSignOut={signOut} />
              : screen === 'map' ? <FieldMap opId={op!.id} />
              : screen === 'updates' ? <UpdatesScreen />
              : screen === 'detail' ? <TaskDetail id={sub!} actor={op!.name} />
              : <TaskList opId={op!.id} opName={op!.name} />}
          </div>
          {tabs && <TabBar active={screen} />}
          {op && <PushBanner opId={op.id} />}
          {/* Toasts sit just above the bottom bar (tab bar, or the task's action bar), inside the phone on a computer:
              navy on the light content reads clearly, unlike on the navy header at the top. */}
          <Toaster className={clsx('fixed inset-x-3 md:absolute [&>*]:w-full [&>*]:max-w-none', tabs ? 'bottom-[calc(72px+env(safe-area-inset-bottom))] md:bottom-[96px]' : screen === 'detail' ? 'bottom-[calc(132px+env(safe-area-inset-bottom))] md:bottom-[148px]' : 'bottom-[calc(24px+env(safe-area-inset-bottom))]')} />
          <span aria-hidden className={clsx("pointer-events-none absolute bottom-2 left-1/2 z-30 hidden h-[5px] w-[134px] -translate-x-1/2 rounded-full md:block", tabs ? "bg-white/70" : "bg-ink/80")} />
        </div>
      </div>
      </div>
      {/* Demo navigation, outside the app itself: only on a computer, in the top corners. On a phone the app fills the
          screen like the real thing; the logo on the task list still leads back to the demo start. */}
      {!IS_FIELD_APP && (
        <nav aria-label="Demo" className="pointer-events-none fixed inset-x-0 top-0 hidden justify-between p-6 md:flex">
          <Link to="/start" className={DEMO_LINK}><IconChevronLeft size={15} />Demo start</Link>
          <Link to="/overview" className={DEMO_LINK}>Supervisor console<IconChevronRight size={15} /></Link>
        </nav>
      )}
    </div>
  );
}

/** Scale for the desktop phone frame (412 × 866 with bezel) so the whole device fits the window. */
function useDeviceScale() {
  const calc = () => (typeof window === 'undefined' || window.innerWidth < 768 ? 1 : Math.min(1, (window.innerHeight - 40) / 866, (window.innerWidth - 40) / 412));
  const [s, setS] = useState(calc);
  useEffect(() => { const on = () => setS(calc()); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on); }, []);
  return s;
}



/**
 * Phone-style push notifications for the few things that change the operator's day: a new task, parts ready, a task
 * sent back. Simulated from the shared state (the console in another tab, or the test events): no inbox, tap to open.
 */
function PushBanner({ opId }: { opId: string }) {
  const wos = useOps((s) => s.workOrders);
  const stations = useOps((s) => s.stations);
  const prev = useRef<Map<string, { ready: number; hold?: string; review: boolean }> | null>(null);
  const [queue, setQueue] = useState<Push[]>([]);
  const push = queue[0] ?? null;
  const { segments } = useRoute();
  const here = `/${segments.join('/')}`;
  const setPush = (p: Push) => { // eslint-disable-line prefer-const
    // Already looking at that task: no banner (as apps do), but it still goes in Updates, read.
    p = { ...p, id: Date.now() + Math.random() };
    if (p.to === here) { addUpdate(p, true); return; }
    addUpdate(p);
    setQueue((q) => [...q, p]); // several at once show one after another, like the OS
  };
  const dismiss = () => setQueue((q) => q.slice(1));
  const startY = useRef<number | null>(null);
  const swipe = {
    onTouchStart: (e: React.TouchEvent) => { startY.current = e.touches[0].clientY; },
    onTouchEnd: (e: React.TouchEvent) => { if (startY.current !== null && startY.current - e.changedTouches[0].clientY > 30) dismiss(); startY.current = null; },
  };
  // Inside the desktop phone frame the banner stands in for the OS notification (iOS look). On a real phone the
  // OS would draw its own; while the app is open we show the app's own in-app banner instead.
  const framed = typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches;
  useEffect(() => {
    const mine = wos.filter((w) => w.assignedTo === opId && isOpenWorkOrder(w));
    const now = new Map(mine.map((w) => [w.id, { ready: (w.partRequests ?? []).filter((r) => r.status === 'ready').length, hold: w.hold?.reason, review: !!w.review }]));
    const before = prev.current;
    prev.current = now;
    if (!before) return; // first render: nothing is news
    // Pickups first: 'parts ready to collect' is the news (the station task's own change follows from it).
    for (const w of mine) {
      const b = before.get(w.id);
      if (!b && w.kind === 'pickup') {
        const parent = wos.find((x) => x.id === w.parentId);
        const r = parent?.partRequests?.find((x) => x.id === w.partsRequestId);
        setPush({ id: Date.now(), title: 'Parts ready to collect', body: `${r ? partsSummary(r) : 'Your parts'} for ${w.parentId}. Collect them at the depot ${w.dueAt ? fmtRelativeDay(w.dueAt) : ''}.`.replace(' .', '.'), to: `/field/${w.id}` });
        continue;
      }
    }
    for (const w of mine) {
      const b = before.get(w.id);
      const st = stations.find((x) => x.id === w.stationId)?.name ?? w.stationId;
      if (!b) { if (w.kind !== 'pickup') setPush({ id: Date.now(), title: 'New task', body: `${w.title} · ${st}`, to: `/field/${w.id}` }); continue; }
      const now1 = now.get(w.id)!;
      // At the depot the pickup task's own push says it; delivered or in the van, this one does.
      if (now1.ready > b.ready && !mine.some((x) => x.kind === 'pickup' && x.parentId === w.id && !before.has(x.id))) {
        const r = [...(w.partRequests ?? [])].reverse().find((x) => x.status === 'ready');
        const where = r?.pickup === 'site' ? 'delivered to the station' : r?.pickup === 'van' ? 'in your van tomorrow' : 'ready at the depot';
        setPush({ id: Date.now(), title: 'Parts ready', body: `${r ? partsSummary(r) : 'Your parts'} for ${w.id}: ${where}.`, to: `/field/${w.id}` });
        continue;
      }
      // Only the supervisor's decisions are news; a parts hold ending follows the operator's own pickup.
      if ((b.review && !now1.review) || (b.hold && b.hold !== 'parts' && !now1.hold)) {
        setPush({ id: Date.now(), title: 'Back in your to-do', body: `${w.id} · ${w.title}`, to: `/field/${w.id}` });
        continue;
      }
    }
  }, [wos, opId, stations]);
  useEffect(() => { if (!push) return; const t = setTimeout(dismiss, 5000); return () => clearTimeout(t); }, [push]);
  if (!push) return null;
  if (!framed) {
    return (
      <button key={push.id} type="button" onClick={() => { navigate(push.to); dismiss(); }} aria-live="polite" {...swipe}
        className="fixed inset-x-3 top-[max(10px,env(safe-area-inset-top))] z-[60] flex items-start gap-3 rounded-xl bg-surface p-3 text-left text-ink shadow-[0_12px_32px_rgba(10,35,66,0.35)] ring-1 ring-line animate-[pushin_.35s_ease-out]">
        {/* In-app banner: the app's own card (white over the navy header, so it stands out), not an imitation of the OS. */}
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-navy text-mint"><IconBell size={16} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13.5px] font-semibold text-navy">{push.title}</span>
          <span className="block text-[13px] leading-snug text-ink-2">{push.body}</span>
        </span>
      </button>
    );
  }
  return (
    <button key={push.id} type="button" onClick={() => { navigate(push.to); dismiss(); }} aria-live="polite" {...swipe}
      className="fixed inset-x-2 top-[max(8px,env(safe-area-inset-top))] z-[60] flex items-start gap-3 rounded-[18px] bg-white/95 p-3 text-left shadow-[0_10px_30px_rgba(0,0,0,0.25)] ring-1 ring-black/5 backdrop-blur md:absolute md:top-[52px] animate-[pushin_.35s_ease-out]">
      {/* iOS always shows the app's icon here, so it stays; it is the app icon (navy, like the favicon), with the symbol
          filling the tile so the rat reads at this size. */}
      <span className="flex size-[38px] shrink-0 items-center justify-center rounded-[9px] bg-navy"><img src="./brand/symbol-mint.png" alt="" className="w-[76%]" /></span>
      <span className="min-w-0 flex-1">
        <span className="mb-[3px] flex items-baseline justify-between gap-3"><span className="text-[13px] font-semibold text-ink">{push.title}</span><span className="shrink-0 text-[11.5px] text-ink-3">now</span></span>
        <span className="block text-[13px] leading-snug text-ink-2">{push.body}</span>
      </span>
    </button>
  );
}

/** The operator's recent updates (today and yesterday) whose task still exists. */
function useRecentUpdates() {
  const items = useStore(updatesStore, (s) => s.items);
  const wos = useOps((s) => s.workOrders);
  const cutoff = Date.now() - 2 * 24 * 3_600_000;
  const recent = items.filter((u) => u.at >= cutoff && wos.some((w) => u.to.endsWith(`/${w.id}`)));
  return { recent, unread: recent.filter((u) => !u.read).length };
}

/**
 * Updates tab: what the supervisor sent (new tasks, parts ready, tasks sent back), today and yesterday. A tab, not a
 * bell in the header: it sits in thumb reach and the count shows on the tab, as in native apps. Opening it marks all read.
 */
function UpdatesScreen() {
  const { recent } = useRecentUpdates();
  // Mark read on open, but keep this visit's "new" dots so the operator still sees what was new.
  const [fresh] = useState(() => new Set(recent.filter((u) => !u.read).map((u) => u.id)));
  // Runs on every render while the tab is open, so a push that arrives here is read at once; it only writes when needed.
  useEffect(() => { if (updatesStore.get().items.some((u) => !u.read)) updatesStore.set((s) => ({ items: s.items.map((u) => (u.read ? u : { ...u, read: true })) })); });
  const today = new Date().toDateString();
  return (
    <>
      <header className="sticky top-0 z-10 border-b border-line bg-surface/95 px-4 pb-3 pt-2 backdrop-blur">
        <h1 className="text-[26px] font-bold tracking-[-0.02em] text-ink">Updates</h1>
        <p className="text-[13px] text-ink-3">From your supervisor, today and yesterday</p>
      </header>
      {recent.length === 0 ? (
        // Same empty state as the other tabs (illustration, title, one line), not a pale icon tile that disappears on the canvas.
        <div className="flex flex-1 flex-col justify-center">
          <EmptyState illustration={`${import.meta.env.BASE_URL ?? './'}illustrations/no-updates.svg`.replace('//illustrations', '/illustrations')}
            title="Nothing new" body="New tasks and parts ready show up here." />
        </div>
      ) : (
        <ul className="mx-4 mt-3 flex flex-col divide-y divide-line rounded-xl bg-surface px-3 shadow-[0_1px_2px_rgba(10,35,66,0.06)] ring-1 ring-line">
          {recent.map((u) => (
            <li key={u.id}>
              <Link to={u.to} className="flex min-h-16 w-full items-start gap-3 py-3 text-left active:bg-sunken">
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#eef2f7] text-navy"><IconBell size={16} /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[14.5px] font-medium text-ink">
                      {fresh.has(u.id) && <span aria-label="New" className="size-2 shrink-0 rounded-full bg-[#e5372f]" />}{u.title}
                    </span>
                    <span className="shrink-0 text-[12px] text-ink-3">{new Date(u.at).toDateString() === today ? fmtTime(new Date(u.at).toISOString()) : 'Yesterday'}</span>
                  </span>
                  <span className="block text-[13px] leading-snug text-ink-2">{u.body}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Desktop-only phone status bar: time, signal, wifi, battery, around the camera island. */
function StatusBar({ dark }: { dark: boolean }) {
  const now = useNow();
  return (
    <div aria-hidden className={clsx('relative hidden h-[50px] shrink-0 items-center justify-between px-8 pt-1 text-[15px] font-semibold md:flex', dark ? 'bg-navy text-white' : 'bg-surface text-ink')}>
      <span className="tabular w-14">{fmtTime(new Date(now).toISOString())}</span>
      <span className="absolute left-1/2 top-[11px] h-[30px] w-[108px] -translate-x-1/2 rounded-full bg-black" />
      <span className="flex items-center gap-1.5">
        <svg width="17" height="11" viewBox="0 0 17 11" fill="currentColor"><rect x="0" y="7" width="3" height="4" rx="1" /><rect x="4.5" y="5" width="3" height="6" rx="1" /><rect x="9" y="2.5" width="3" height="8.5" rx="1" /><rect x="13.5" y="0" width="3" height="11" rx="1" /></svg>
        <svg width="15" height="11" viewBox="0 0 15 11" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M1 4a9.5 9.5 0 0 1 13 0M3.3 6.4a6 6 0 0 1 8.4 0" /><circle cx="7.5" cy="9" r="1.1" fill="currentColor" stroke="none" /></svg>
        <svg width="25" height="12" viewBox="0 0 25 12" fill="none"><rect x="0.5" y="0.5" width="21" height="11" rx="3.2" stroke="currentColor" opacity="0.45" /><rect x="2" y="2" width="15" height="8" rx="2" fill="currentColor" /><path d="M23 4v4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.45" /></svg>
      </span>
    </div>
  );
}

/** The app's main sections, as an iOS-style tab bar. */
function TabBar({ active }: { active: 'tasks' | 'map' | 'updates' | 'profile' }) {
  const { unread } = useRecentUpdates();
  const items = [
    { id: 'tasks', to: '/field', label: 'Tasks', Icon: IconClipboard },
    { id: 'map', to: '/field/map', label: 'Map', Icon: IconMap },
    { id: 'updates', to: '/field/updates', label: 'Updates', Icon: IconBell },
    { id: 'profile', to: '/field/profile', label: 'Profile', Icon: IconUser },
  ] as const;
  return (
    // iOS tab bar convention (Apple HIG): the selected tab takes the tint colour on icon and label, same stroke on every tab;
    // the others stay muted outlines. Tint = mint, as in the sidebar.
    <nav aria-label="Field app" className="fixed inset-x-0 bottom-0 z-20 overflow-hidden border-t border-white/10 bg-navy pb-[env(safe-area-inset-bottom)] md:absolute md:pb-[22px]">
      <div className="relative isolate mx-auto flex max-w-[480px] px-1.5">
        {items.map(({ id, to, label, Icon }) => (
          <Link key={id} to={to} aria-current={active === id ? 'page' : undefined} aria-label={id === 'updates' && unread ? `Updates, ${unread} new` : undefined}
            className={clsx('relative mx-1.5 my-1.5 flex h-[52px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium transition-colors', active === id ? 'text-mint' : 'text-white/55 active:text-white/80')}>
            <TabGlow on={active === id} />
            {/* The sidebar's mint marker (3 px thick, a bit longer than in the sidebar so it reads on a horizontal bar), turned to sit on the bar's top edge. */}
            {active === id && <span aria-hidden="true" className="absolute -top-1.5 left-1/2 h-[3px] w-10 -translate-x-1/2 rounded-b-full bg-mint" />}
            {/* Solid colour, not white at 55 % alpha: with alpha, strokes that overlap (map folds, joins) show darker seams. */}
            <span className="relative">
              <Icon size={22} strokeWidth={2.1} className={active === id ? undefined : 'text-[#919caa]'} />
              {/* Unread count as an iOS tab badge: red with white text, on the icon's top-right corner. */}
              {id === 'updates' && unread > 0 && active !== id && (
                <span aria-hidden className="tabular absolute -right-2.5 -top-1.5 min-w-[18px] rounded-full bg-[#e5372f] px-1 text-center text-[11px] font-semibold leading-[18px] text-white ring-2 ring-navy">{unread}</span>
              )}
            </span>
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

/** Today's stops on the map. Tapping a station shows its task; the card opens it. */
function FieldMap({ opId }: { opId: string }) {
  const wos = useOps((s) => s.workOrders);
  const views = useStationViews();
  const now = useNow();
  // A depot pickup is a stop too: it sits at the depot, not at the station it's for.
  const stops = sortOpen(wos.filter((w) => w.assignedTo === opId && isOpenWorkOrder(w) && !w.hold && !w.review))
    .map((w) => {
      const st = views.find((v) => v.id === w.stationId);
      return { w, st: w.kind === 'pickup' && st ? { ...st, id: `depot-${w.id}`, name: DEPOT.name, lat: DEPOT.lat, lng: DEPOT.lng, status: 'healthy' as const } : st! };
    })
    .filter((x) => x.st);
  const [sel, setSel] = useState<string | undefined>(stops[0]?.st.id);
  const current = stops.find((x) => x.st.id === sel);
  const late = current?.w.dueAt && new Date(current.w.dueAt).getTime() < now;

  return (
    <>
      <header className="sticky top-0 z-10 border-b border-line bg-surface/95 px-4 pb-3 pt-2 backdrop-blur">
        <h1 className="text-[26px] font-bold tracking-[-0.02em] text-ink">Map</h1>
        <p className="text-[13px] text-ink-3">{stops.length === 0 ? 'No stops left' : `${stops.length} stop${stops.length === 1 ? '' : 's'} · tap one to see its task`}</p>
      </header>
      {stops.length === 0 ? (
        <EmptyState illustration={`${import.meta.env.BASE_URL ?? './'}illustrations/all-done.svg`.replace('//illustrations', '/illustrations')} title="You’re all done" body="New assignments from your supervisor will appear here." />
      ) : (
        <div className="relative min-h-[420px] flex-1">
          <Suspense fallback={<div className="absolute inset-0 animate-pulse bg-sunken" aria-busy="true" aria-label="Loading map" />}>
            <div className="absolute inset-0"><MapView stations={stops.map((x) => x.st)} records={[]} selectedId={sel} onSelect={setSel} fitKey={stops.map((x) => x.st.id).join(',')} bottomInset={170} /></div>
          </Suspense>
          {current && (
            <Link to={`/field/${current.w.id}?from=map`} className="absolute inset-x-3 bottom-3 z-10 block rounded-xl bg-surface p-3.5 shadow-[var(--shadow-pop)] active:bg-canvas">
              {/* Same card as the task list, floating over the map. */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold text-ink">{current.w.title}</p>
                  <p className="truncate text-[12.5px] text-ink-3"><span className="font-mono">{current.w.id}</span> · {current.st.name}</p>
                </div>
                <WorkOrderStatusBadge status={current.w.status} hold={!!current.w.hold} review={!!current.w.review} />
              </div>
              <div className="mt-2 flex items-center gap-3 text-[13px] text-ink-2">
                <PriorityBadge priority={current.w.priority} tip={false} />
                {/* Same content as the list card: no step count; the photo count when there are photos. */}
                {(current.w.photos?.length ?? 0) > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#dbe5f4] px-2 py-px text-[11.5px] font-semibold text-navy" aria-label={`${current.w.photos!.length} field photo${current.w.photos!.length > 1 ? 's' : ''}`}>
                    <IconImage size={14} strokeWidth={2} />{current.w.photos!.length}
                  </span>
                )}
                <span className={clsx('ml-auto shrink-0', late ? 'font-medium text-critical' : 'text-ink-3')}>
                  {current.w.dueAt ? `${late ? 'Overdue · ' : 'Due '}${fmtRelative(current.w.dueAt, now)}` : ''}
                </span>
              </div>
            </Link>
          )}
        </div>
      )}
    </>
  );
}

const DEMO_LINK = 'pointer-events-auto inline-flex h-9 items-center gap-1 rounded-full px-3.5 text-[13px] font-medium text-white/75 ring-1 ring-white/15 hover:bg-white/10 hover:text-white';

function SignIn({ onSignIn }: { onSignIn: () => void }) {
  return (
    <div className="flex flex-1 flex-col bg-navy px-6 pb-[max(24px,env(safe-area-inset-bottom))] pt-16 text-white">
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <span className="flex size-24 items-center justify-center rounded-[26px] bg-mint"><AnimatedRat tone="navy" className="w-[76%]" /></span>
        <h1 className="mt-6 text-[24px] font-semibold tracking-[-0.02em]">SRC Field</h1>
        <p className="mt-1.5 max-w-[260px] text-[14px] text-white/60">Your stations, tasks and checklists for today.</p>
      </div>
      {/* One way in: company single sign-on. No account card next to it (two buttons doing the same thing). */}
      <div className="flex flex-col gap-3">
        <button type="button" onClick={onSignIn} className={buttonClass('primary', 'touch', 'w-full !bg-mint !text-navy !shadow-none font-semibold active:!bg-mint/90')}>
          Sign in with work account
        </button>
        <p className="text-center text-[11.5px] text-white/65">Single sign-on through your organisation.</p>
      </div>
    </div>
  );
}

interface WeekStats {
  completed: number;
  stations: number;
  onTimePct: number | null;
  avgMinutes: number | null;
  perDay: { label: string; date: string; value: number; isToday: boolean }[];
}

/** Monday of the week containing `ms` (on a Sunday: the Mon–Sat just finished). */
function weekStartKey(ms: number) {
  const idx = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(new Intl.DateTimeFormat('en-GB', { timeZone: LOCAL_TZ, weekday: 'short' }).format(new Date(ms)));
  return ms - idx * 24 * 3_600_000;
}

function weekStats(done: WorkOrder[], mondayMs: number, now: number): WeekStats {
  const days = Array.from({ length: 6 }, (_, i) => mondayMs + i * 24 * 3_600_000);
  const keys = days.map((d) => dayKey(new Date(d).toISOString()));
  const inWeek = done.filter((w) => w.completedAt && keys.includes(dayKey(w.completedAt)));
  const withDue = inWeek.filter((w) => w.dueAt);
  const timed = inWeek.filter((w) => w.startedAt && w.completedAt);
  const today = dayKey(new Date(now).toISOString());
  return {
    completed: inWeek.length,
    stations: new Set(inWeek.map((w) => w.stationId)).size,
    onTimePct: withDue.length ? Math.round((withDue.filter((w) => w.completedAt! <= w.dueAt!).length / withDue.length) * 100) : null,
    avgMinutes: timed.length ? Math.round(timed.reduce((a, w) => a + (Date.parse(w.completedAt!) - Date.parse(w.startedAt!)) / 60_000, 0) / timed.length) : null,
    perDay: days.map((d, i) => ({
      label: new Intl.DateTimeFormat('en-GB', { timeZone: LOCAL_TZ, weekday: 'narrow' }).format(new Date(d)),
      date: keys[i],
      value: inWeek.filter((w) => dayKey(w.completedAt!) === keys[i]).length,
      isToday: keys[i] === today,
    })),
  };
}

function Profile({ opId, onSignOut }: { opId: string; onSignOut: () => void }) {
  const op = useOps((s) => s.operators.find((o) => o.id === opId))!;
  const wos = useOps((s) => s.workOrders);
  const now = useNow();
  const mine = wos.filter((w) => w.assignedTo === opId);
  const done = mine.filter((w) => w.status === 'completed' && !w.kind); // pickups aren't station work
  const open = mine.filter(isOpenWorkOrder).length;
  const monday = weekStartKey(now);
  const week = weekStats(done, monday, now);
  const last = weekStats(done, monday - 7 * 24 * 3_600_000, now);
  const max = Math.max(1, ...week.perDay.map((d) => d.value));
  const delta = week.completed - last.completed;
  const range = `${new Intl.DateTimeFormat('en-GB', { timeZone: LOCAL_TZ, day: 'numeric', month: 'short' }).format(new Date(monday))} – ${new Intl.DateTimeFormat('en-GB', { timeZone: LOCAL_TZ, day: 'numeric', month: 'short' }).format(new Date(monday + 5 * 24 * 3_600_000))}`;

  return (
    <>
      <header className="sticky top-0 z-10 border-b border-line bg-surface/95 px-4 pb-3 pt-2 backdrop-blur">
        <h1 className="text-[26px] font-bold tracking-[-0.02em] text-ink">Profile</h1>
      </header>
      <main className="flex flex-1 flex-col gap-3 px-3 py-4">
        <Card as="section" className="flex items-center gap-4 p-4">
          <span className="flex size-14 shrink-0 items-center justify-center mint-on-light rounded-full text-[18px] font-semibold">{op.initials}</span>
          <div className="min-w-0">
            <p className="text-[17px] font-semibold">{op.name}</p>
            <p className="text-[13px] text-ink-3">Field operator · {open} open task{open === 1 ? '' : 's'}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {op.zone.map((z) => <Tag key={z}>{z}</Tag>)}
            </div>
          </div>
        </Card>

        {/* This week — for the operator, not a ranking */}
        <Card as="section" className="p-4">
          <div className="flex items-baseline justify-between">
            <SectionTitle>This week</SectionTitle>
            <span className="text-[12.5px] text-ink-3">{range}</span>
          </div>
          {week.completed === 0 ? (
            <p className="mt-3 text-[13.5px] text-ink-3">No completed tasks yet this week. They’ll show up here as you close them.</p>
          ) : (
            <>
              <div className="mt-3 flex items-end gap-3">
                <p className="tabular text-[34px] font-semibold leading-none tracking-[-0.02em] text-navy">{week.completed}</p>
                <p className="pb-1 text-[13px] text-ink-2">
                  tasks completed
                  {last.completed > 0 && (
                    <span className={clsx('ml-1.5 font-medium', delta >= 0 ? 'text-healthy' : 'text-ink-3')}>
                      {delta >= 0 ? '+' : '−'}{Math.abs(delta)} vs last week
                    </span>
                  )}
                </p>
              </div>
              <div className="mt-4 flex items-end gap-2" role="img"
                aria-label={`Tasks completed per day: ${week.perDay.map((d) => `${d.date} ${d.value}`).join(', ')}`}>
                {week.perDay.map((d) => (
                  <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
                    <span className="tabular h-4 text-[11px] text-ink-3">{d.value || ''}</span>
                    <div className="flex h-16 w-full items-end">
                      <div className={clsx('w-full rounded-t-md bg-gradient-to-b', d.isToday ? 'from-[#2b7176] to-chart-strong' : 'from-[#4a989c] to-chart')}
                        style={{ height: `${Math.max(d.value ? 8 : 4, (d.value / max) * 100)}%` }} />
                    </div>
                    <span className={clsx('text-[11.5px]', d.isToday ? 'font-semibold text-navy' : 'text-ink-3')}>{d.label}</span>
                  </div>
                ))}
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3 text-center">
                <div><dt className="text-[11.5px] text-ink-3">Stations</dt><dd className="tabular text-[17px] font-semibold">{week.stations}</dd></div>
                <div><dt className="text-[11.5px] text-ink-3">On time</dt><dd className="tabular text-[17px] font-semibold">{week.onTimePct === null ? '—' : `${week.onTimePct}%`}</dd></div>
                <div><dt className="text-[11.5px] text-ink-3">Avg. on site</dt><dd className="tabular text-[17px] font-semibold">{week.avgMinutes === null ? '—' : `${week.avgMinutes} min`}</dd></div>
              </dl>
            </>
          )}
          <p className="mt-3 text-[11.5px] text-ink-3">Only you see these numbers. Mon–Sat; Sundays are days off.</p>
        </Card>

        <Button variant="primary" size="touch" onClick={onSignOut} className="mt-1 w-full">Sign out</Button>
      </main>
    </>
  );
}

const dayKey = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: LOCAL_TZ }).format(new Date(iso));
const todayLabel = () => new Intl.DateTimeFormat('en-GB', { timeZone: LOCAL_TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());

function sortOpen(list: WorkOrder[]) {
  // Blocked tasks the operator will retry another time go last, so 'Continue' points at work that can happen now.
  return [...list].sort((a, b) =>
    Number(!!a.blocked) - Number(!!b.blocked) ||
    Number(b.status === 'in_progress') - Number(a.status === 'in_progress') ||
    PRI_RANK[a.priority] - PRI_RANK[b.priority] ||
    (a.dueAt ?? '').localeCompare(b.dueAt ?? ''));
}

function TaskList({ opId, opName }: { opId: string; opName: string }) {
  const wos = useOps((s) => s.workOrders);
  const stations = useOps((s) => s.stations);
  const now = useNow();
  const [tab, setTab] = useState<'todo' | 'done'>('todo');
  const mine = wos.filter((w) => w.assignedTo === opId);
  // Tasks sent for review (can't be done) wait on the supervisor: they leave the operator's list.
  const allOpen = sortOpen(mine.filter((w) => isOpenWorkOrder(w) && !w.review));
  // On-hold tasks are still open but can't be worked today: they leave the counts and sit in their own group.
  const open = allOpen.filter((w) => !w.hold);
  const held = allOpen.filter((w) => w.hold);
  const today = dayKey(new Date(now).toISOString());
  const doneToday = mine.filter((w) => w.status === 'completed' && w.completedAt && dayKey(w.completedAt) === today);
  const overdue = open.filter((w) => w.dueAt && new Date(w.dueAt).getTime() < now).length;
  const next = open[0];
  const dayOff = isDayOff(now);
  const resumeLabel = new Intl.DateTimeFormat('en-GB', { timeZone: LOCAL_TZ, weekday: 'long', day: 'numeric', month: 'short' }).format(new Date(nextWorkingStart(now)));
  const nextStation = next?.kind === 'pickup' ? { name: DEPOT.name } : stations.find((s) => s.id === next?.stationId);
  const totalToday = open.length + doneToday.length;
  const list = tab === 'todo' ? [...open, ...held] : mine.filter((w) => w.status === 'completed').sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));

  return (
    <>
      <header className="sticky top-0 z-10 bg-navy px-4 pb-4 pt-4 text-white">
        <div className="flex items-center gap-2.5">
          {/* The logo leads back to the demo's start screen (in the standalone field.html there is nothing above it). */}
          {IS_FIELD_APP ? (
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-mint"><img src="./brand/symbol-navy.png" alt="" className="w-[78%]" /></span>
          ) : (
            <Link to="/start" aria-label="Back to the demo start" className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-mint hover:opacity-90"><img src="./brand/symbol-navy.png" alt="" className="w-[78%]" /></Link>
          )}
          <div className="flex-1 leading-tight">
            <p className="text-[15px] font-semibold">Hi, {opName.split(' ')[0]}</p>
            <p className="text-[12px] text-white/60">{todayLabel()}{dayOff && ' · Day off'}</p>
          </div>
          {/* Demo only: the console's test-events flask, for trying the field side on its own. */}
          <FieldTestEvents opId={opId} />
        </div>

        {/* Today: one ring for progress (the only mint), the two counts beside it, and a line saying what's next. */}
        <div className="mt-4 flex items-center gap-4">
          <ProgressRing done={doneToday.length} total={totalToday} />
          <div className="flex flex-1 flex-col gap-2">
            <DayStat icon={<IconClipboard size={15} />} label="To do" value={open.length} />
            <DayStat icon={<IconClock size={15} />} label="Overdue" value={overdue} warn={overdue > 0} />
          </div>
        </div>
        <p className="mt-3 text-[13px] text-white/85">{dayLine(doneToday.length, totalToday, dayOff)}</p>
        <p className="mt-0.5 text-[11.5px] text-white/65">Up to date · {fmtTime(new Date(now).toISOString())}</p>
      </header>

      <main className="flex-1 px-3 py-3">
        {dayOff && (
          <Notice tone="info" className="mb-3">
            <span className="font-semibold">Sunday is your day off.</span> Your tasks pick up again on {resumeLabel}.
          </Notice>
        )}
        {next && tab === 'todo' && (
          <Link to={`/field/${next.id}`} className="mb-3 block rounded-xl bg-[#dbe5f4] p-3.5 ring-1 ring-[#b8cae4] active:bg-[#cfdcef]">
            <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-navy/70">{dayOff ? `First up · ${resumeLabel}` : next.status === 'in_progress' ? 'Continue' : 'Next up'}</p>
            <p className="mt-1 text-[16px] font-semibold leading-snug text-navy">{next.title}</p>
            <p className="mt-0.5 flex items-center gap-1 text-[13px] text-ink-2"><IconPin size={13} />{nextStation?.name}</p>
            <span className={buttonClass('primary', 'touch', 'mt-3 w-full')}>
              {next.status === 'in_progress' ? 'Open task' : 'Go to task'}
            </span>
          </Link>
        )}
        <div className="mb-2">
          <Segmented touch label="Task list" value={tab} onChange={setTab}
            options={[{ value: 'todo', label: 'To do', count: open.length }, { value: 'done', label: 'Completed' }]} />
        </div>
        {(tab === 'todo' ? open.length === 0 && held.length === 0 : list.length === 0) ? (
          <EmptyState {...(tab === 'todo' ? { illustration: `${import.meta.env.BASE_URL ?? './'}illustrations/all-done.svg`.replace('//illustrations', '/illustrations') } : { icon: <IconClipboard /> })} title={tab === 'todo' ? 'You’re all done' : 'No completed tasks yet'}
            body={tab === 'todo' ? 'New assignments from your supervisor will appear here.' : undefined} />
        ) : (
          <ul className="flex flex-col gap-2">
            {list.map((w, i) => {
              const st = stations.find((x) => x.id === w.stationId);
              const firstHeld = tab === 'todo' && w.hold && i === open.length;
              const late = isOpenWorkOrder(w) && w.dueAt && new Date(w.dueAt).getTime() < now;
              return (
                <li key={w.id}>
                  {firstHeld && <p className="mb-2 mt-3 px-1 text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-3">On hold · {held.length}</p>}
                  <Link to={`/field/${w.id}`} className={clsx('flex items-center gap-3 rounded-xl bg-surface p-3.5 shadow-[var(--shadow-card)] active:bg-sunken')}>
                    {/* Same card as the console's work-order list: title and status; ID and station; priority and due. */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-[15px] font-semibold text-ink">{w.title}</p>
                          <p className="flex items-center gap-1.5 truncate text-[12.5px] text-ink-3"><span className="font-mono">{w.id}</span> · {w.kind === 'pickup' ? DEPOT.name : st?.name}</p>
                        </div>
                        {w.status !== 'completed' && (
                          <span className="flex shrink-0 flex-col items-end gap-1">
                            <WorkOrderStatusBadge status={w.status} hold={!!w.hold} review={!!w.review} />
                            {partsReady(w) && !w.hold && <span className="flex items-center gap-1 whitespace-nowrap text-[12px] font-medium text-healthy"><IconWrench size={13} />Parts ready</span>}
                          </span>
                        )}
                      </div>
                      <div className="mt-2 flex items-center gap-3 text-[13px] text-ink-2">
                        {/* Completed: priority no longer matters to the operator; a green check says "done" (the tab already says
                            Completed, so no status badge on every card). */}
                        {w.status === 'completed' ? (
                          <>
                            <span className="inline-flex items-center gap-1.5 font-medium text-healthy">
                              <IconCircleCheck size={16} strokeWidth={2} />{w.completedAt ? `Done ${fmtRelative(w.completedAt, now)}` : 'Done'}
                            </span>
                            {(w.photos?.length ?? 0) > 0 && (
                              <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-[#dbe5f4] px-2 py-px text-[11.5px] font-semibold text-navy" aria-label={`${w.photos!.length} field photo${w.photos!.length > 1 ? 's' : ''}`}>
                                <IconImage size={14} strokeWidth={2} />{w.photos!.length}
                              </span>
                            )}
                          </>
                        ) : (
                          <>
                            <PriorityBadge priority={w.priority} tip={false} />
                            {/* Same photo count as the console's work-order list, in every state. */}
                            {(w.photos?.length ?? 0) > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#dbe5f4] px-2 py-px text-[11.5px] font-semibold text-navy" aria-label={`${w.photos!.length} field photo${w.photos!.length > 1 ? 's' : ''}`}>
                                <IconImage size={14} strokeWidth={2} />{w.photos!.length}
                              </span>
                            )}
                            {/* On hold, the due time means nothing (the work can't be done yet): the reason takes its place. */}
                            {w.hold ? (
                              <span className="ml-auto shrink-0 font-medium text-attention">{holdLabel(w, wos)}</span>
                            ) : w.blocked ? (
                              // Blocked today: why, and when the operator said they'd retry.
                              <span className={clsx('ml-auto shrink-0 font-medium', w.blocked.reason === 'unsafe' ? 'text-critical' : 'text-attention')}>
                                {BLOCK_LABEL[w.blocked.reason]} · {w.blocked.retry === 'next_day' ? 'next working day' : 'later today'}
                              </span>
                            ) : (
                              <span className={clsx('ml-auto shrink-0', late ? 'font-medium text-critical' : 'text-ink-3')}>
                                {w.dueAt ? `${late ? 'Overdue · ' : 'Due '}${fmtRelative(w.dueAt, now)}` : 'No due date'}
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </>
  );
}

function DayStat({ icon, label, value, warn }: { icon: React.ReactNode; label: string; value: number; warn?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl bg-white/[0.07] px-3 py-2">
      <span className={clsx('flex size-7 items-center justify-center rounded-lg', warn ? 'bg-coral-300/20 text-coral-300' : 'bg-white/10 text-[#c8cdd4]')}>{icon}</span>
      <span className="text-[13px] text-white/70">{label}</span>
      <span className={clsx('tabular ml-auto text-[18px] font-semibold', warn ? 'text-coral-300' : 'text-white')}>{value}</span>
    </div>
  );
}

function ProgressRing({ done, total }: { done: number; total: number }) {
  const r = 34, c = 2 * Math.PI * r, target = total ? done / total : 0;
  // On opening the app the ring fills from empty to today's progress (instant with reduced motion).
  const [pct, setPct] = useState(0);
  useEffect(() => { const id = requestAnimationFrame(() => setPct(target)); return () => cancelAnimationFrame(id); }, [target]);
  return (
    <div className="relative size-[84px] shrink-0" role="progressbar" aria-label="Today's progress" aria-valuenow={done} aria-valuemin={0} aria-valuemax={total}>
      <svg width="84" height="84" viewBox="0 0 84 84" className="-rotate-90" aria-hidden="true">
        {/* Deeper mint at the start of the arc, brand mint where it ends: depth without leaving the palette. */}
        <defs><linearGradient id="ring-fill" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8FD3C0" /><stop offset="1" stopColor="var(--color-mint)" /></linearGradient></defs>
        <circle cx="42" cy="42" r={r} fill="none" stroke="rgb(255 255 255 / 0.12)" strokeWidth="8" />
        {target > 0 && <circle cx="42" cy="42" r={r} fill="none" stroke="url(#ring-fill)" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${Math.max(0.01, c * pct)} ${c}`} className="transition-[stroke-dasharray] duration-[1100ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none" />}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="tabular text-[22px] font-semibold">{done}/{total}</span>
        <span className="mt-1 text-[11px] text-white/60">done</span>
      </div>
    </div>
  );
}

/** One human line about the day. (What's next is already the Continue card right below.) */
function dayLine(done: number, total: number, dayOff: boolean) {
  if (dayOff) return 'Day off. Enjoy it.';
  if (total === 0) return 'No tasks today.';
  if (done >= total) return 'All done for today. Nice work.';
  const left = total - done;
  const rest = `${left} task${left === 1 ? '' : 's'} left today.`;
  if (done === 0) return `Ready when you are. ${rest}`;
  return `${done * 2 === total ? 'Halfway there.' : done * 2 > total ? 'Almost there.' : 'Good start.'} ${rest}`;
}

/** A parts pickup: where, what, and one action. Collected sends the station task back to the to-do. */
function PickupDetail({ wo, actor }: { wo: WorkOrder; actor: string }) {
  const parent = useOps((s) => s.workOrders.find((w) => w.id === wo.parentId));
  const req = parent?.partRequests?.find((r) => r.id === wo.partsRequestId);
  const station = useOps((s) => s.stations.find((x) => x.id === parent?.stationId));
  const closed = wo.status === 'completed' || wo.status === 'cancelled';
  const collect = () => {
    const undo = undoPoint();
    const r = actions.collectParts(wo.id, actor);
    if (!r.ok) return toast(r.error, { tone: 'error' });
    navigate(parent ? `/field/${parent.id}` : '/field');
    toast(`Parts collected · ${parent?.title ?? 'the task'} is ready to finish`, { undo });
  };
  return (
    <>
      <BackBar persistent label="Tasks" onBack={() => navigate('/field')}><span className="pr-2 font-mono text-[12px] text-ink-3">{wo.id}</span></BackBar>
      <main className="flex flex-1 flex-col gap-3 px-3 py-3">
        <Card as="section" className="p-4">
          <div className="flex items-center gap-2"><WorkOrderStatusBadge status={wo.status} /><span className="text-[12.5px] text-ink-3">Parts pickup</span></div>
          <h1 className="mt-2 text-[19px] font-semibold leading-tight tracking-[-0.015em]">{wo.title}</h1>
          {parent && <p className="mt-1 text-[13px] text-ink-3">For <Link to={`/field/${parent.id}`} className="font-medium text-navy underline underline-offset-2">{parent.title}</Link>{station ? ` · ${station.name}` : ''}</p>}
        </Card>
        <Card as="section" className="p-4">
          <SectionTitle>Where</SectionTitle>
          <p className="mt-2 text-[15px] font-semibold">{DEPOT.name}</p>
          <p className="text-[13px] text-ink-3">Open {DEPOT.hours}</p>
          <a href={`https://www.google.com/maps/search/?api=1&query=${DEPOT.lat},${DEPOT.lng}`} target="_blank" rel="noreferrer" className={buttonClass('secondary', 'touch', 'mt-3 w-full')}>
            <IconPin size={16} />Navigate in Maps
          </a>
        </Card>
        {req && (
          <Card as="section" className="p-4">
            <SectionTitle>What to collect</SectionTitle>
            <ul className="mt-2 flex flex-col gap-1.5">
              {req.items.map((i) => (
                <li key={i.part} className="flex items-center gap-2.5 text-[14.5px]">
                  <span className="tabular inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-sunken px-1.5 text-[12.5px] font-semibold text-ink-2">{i.qty}×</span>{PART_LABEL[i.part]}
                </li>
              ))}
            </ul>
          </Card>
        )}
        <div className="flex-1" />
        {!closed ? (
          <section className="sticky bottom-0 -mx-3 border-t border-line bg-surface px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 md:pb-[24px]">
            <Button variant="primary" size="touch" className="w-full" onClick={collect}><IconCheck size={16} />Collected</Button>
          </section>
        ) : (
          <Notice tone="success"><p className="font-semibold">Collected {wo.completedAt && fmtTime(wo.completedAt)}</p></Notice>
        )}
      </main>
    </>
  );
}

function TaskDetail({ id, actor }: { id: string; actor: string }) {
  const fromMap = useRoute().params.get('from') === 'map';
  const wo = useOps((s) => s.workOrders.find((w) => w.id === id));
  const alert = useOps((s) => s.alerts.find((a) => a.id === wo?.alertId));
  const st = useStationView(wo?.stationId);
  const now = useNow();
  const all = useOps((s) => s.workOrders);
  const [holding, setHolding] = useState(false);
  const opId = useOps((s) => s.operators.find((o) => o.name === actor)?.id);
  const mine = all.filter((w) => w.assignedTo === opId);
  if (wo?.kind === 'pickup') return <PickupDetail wo={wo} actor={actor} />;
  if (!wo || !st) return <EmptyState illustration={`${import.meta.env.BASE_URL ?? './'}illustrations/empty-box.svg`.replace('//illustrations', '/illustrations')} title="Task not found" action={<Link to="/field" className="font-medium text-brand-strong">Back to my tasks</Link>} />;
  const maps = `https://www.google.com/maps/search/?api=1&query=${st.lat},${st.lng}`;
  const checklist = wo.checklist ?? defaultChecklist(alert?.type);
  const left = checklist.filter((c) => !c.done).length;
  const onHold = !!wo.hold;
  const inReview = !!wo.review;
  const active = wo.status === 'in_progress' && !onHold && !inReview;
  // Waiting for parts only blocks Complete: on site, the rest of the checklist, photos and condition stay open.
  const partsWait = wo.hold?.reason === 'parts';
  const working = active || (wo.status === 'in_progress' && partsWait && !inReview);
  const pickup = partsWait ? openPickupFor(wo, all) : undefined;
  const closed = wo.status === 'completed' || wo.status === 'cancelled';
  const canTick = working || (wo.status === 'assigned' && !inReview);
  // Step through the same list the operator came from: today's open tasks, or the completed ones.
  const siblings = closed
    ? mine.filter((w) => w.status === 'completed').sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))
    : sortOpen(mine.filter(isOpenWorkOrder)).sort((a, b) => +!!a.hold - +!!b.hold);
  const pos = siblings.findIndex((w) => w.id === wo.id);
  const nextOpen = sortOpen(mine.filter((w) => isOpenWorkOrder(w) && !w.hold && !w.review && w.id !== wo.id))[0];
  const resume = () => { const undo = undoPoint(); actions.resumeWorkOrder(wo.id, actor); toast(`${wo.id} back in your to-do`, { undo }); };
  const go = (w?: WorkOrder) => w && navigate(`/field/${w.id}${fromMap ? '?from=map' : ''}`);

  return (
    <>
      <BackBar persistent label={fromMap ? 'Map' : 'Tasks'} onBack={() => navigate(fromMap ? '/field/map' : '/field')}>
        {pos >= 0 && siblings.length > 1 ? (
          <nav aria-label="Other tasks" className="flex items-center">
            <button type="button" aria-label="Previous task" disabled={pos === 0} onClick={() => go(siblings[pos - 1])}
              className="flex size-11 items-center justify-center rounded-lg text-navy active:bg-canvas disabled:text-ink-4"><IconChevronLeft size={20} /></button>
            <span className="tabular min-w-[44px] text-center text-[12.5px] text-ink-3">{pos + 1} of {siblings.length}</span>
            <button type="button" aria-label="Next task" disabled={pos === siblings.length - 1} onClick={() => go(siblings[pos + 1])}
              className="flex size-11 items-center justify-center rounded-lg text-navy active:bg-canvas disabled:text-ink-4"><IconChevronRight size={20} /></button>
          </nav>
        ) : <span className="pr-2 font-mono text-[12px] text-ink-3">{wo.id}</span>}
      </BackBar>
      <main className="flex flex-1 flex-col gap-3 px-3 py-3">
        <Card as="section" className="p-4">
          <div className="flex items-center gap-2"><WorkOrderStatusBadge status={wo.status} hold={!!wo.hold} review={!!wo.review} /><PriorityBadge priority={wo.priority} tip={false} /></div>
          <h1 className="mt-2 text-[19px] font-semibold leading-tight tracking-[-0.015em]">{wo.title}</h1>
          <p className="mt-1 text-[13px] text-ink-3"><span className="font-mono">{wo.id}</span>{wo.dueAt && !closed && <> · Due {fmtDateTime(wo.dueAt)} · {fmtRelative(wo.dueAt, now)}</>}</p>
          {alert && (
            <div className="mt-3 flex items-start gap-2.5 rounded-lg bg-canvas px-3 py-2.5 text-[13px]">
              <SeverityBadge severity={alert.severity} tip={false} />
              <div className="min-w-0"><p className="font-medium text-ink">{ALERT_LABEL[alert.type]}</p><p className="text-ink-2">{alert.reason}</p></div>
            </div>
          )}
          {(wo.notes.length > 0 || !closed) && (
            <div className="mt-3">
              <SectionTitle>Notes</SectionTitle>
              {wo.notes.length > 0 && <ol className="mt-1.5 flex flex-col gap-2">
                {wo.notes.map((n, i) => (
                  <li key={i} className="flex gap-2.5 text-[13.5px] text-ink">
                    {/* Same markers as the console: a headset for the supervisor, initials for operators. */}
                    {n.by === 'Supervisor'
                      ? <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-navy text-white" aria-hidden><IconHeadset size={13} /></span>
                      : <span className="inline-flex size-6 shrink-0 items-center justify-center mint-on-light rounded-full text-[10.5px] font-semibold text-navy" aria-hidden>{n.by.split(' ').map((w) => w[0]).join('').slice(0, 2)}</span>}
                    <div className="min-w-0 pt-0.5">
                      <span className="block text-[12px] text-ink-3">{n.by} · {fmtDateTime(n.at)}</span>
                      <p className="mt-0.5">{n.text}</p>
                    </div>
                  </li>
                ))}
              </ol>}
              {/* The operator can write back to the supervisor; it lands in the console's Notes & activity. */}
              {!closed && <NoteComposer woId={wo.id} actor={actor} />}
            </div>
          )}
        </Card>

        <Card as="section" className="p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[15px] font-semibold">{st.name}</p>
              <p className="text-[13px] text-ink-3">{st.id} · {st.area === st.district ? st.district : `${st.area}, ${st.district}`}</p>
            </div>
            <StatusBadge status={st.status} tip={false} />
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-2">
            <Metric icon={<IconDroplet size={13} />} label="Bait" value={`${st.baitPct}%`} warn={st.baitPct <= THRESHOLDS.baitAttentionPct} />
            <Metric icon={<IconBattery size={13} />} label="Battery" value={`${st.batteryPct}%`} warn={st.batteryPct <= THRESHOLDS.batteryAttentionPct} />
          </dl>
          {/* One action: Maps itself already offers sharing the location, so there's no Share button here. */}
          <a href={maps} target="_blank" rel="noreferrer" className={buttonClass('secondary', 'touch', 'mt-3 w-full')}>
            <IconPin size={16} />Navigate in Maps
          </a>
        </Card>

        {/* Checklist */}
        <Card as="section" className="p-4">
          <div className="flex items-center justify-between">
            <SectionTitle>Checklist</SectionTitle>
            <span className={clsx('tabular text-[12.5px] font-medium', left === 0 ? 'text-healthy' : 'text-ink-3')}>{checklist.length - left}/{checklist.length}</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sunken" aria-hidden="true">
            <div className="h-full rounded-full bg-healthy-fill transition-[width]" style={{ width: `${((checklist.length - left) / checklist.length) * 100}%` }} />
          </div>
          {wo.status === 'assigned' && <p className="mt-3 text-[13px] text-ink-3">Ticking the first step starts the work.</p>}
          <ul className="mt-2 flex flex-col">
            {checklist.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  disabled={!canTick}
                  aria-pressed={c.done}
                  onClick={() => {
                    // Ticking a step means the operator is on site: an assigned task starts on the first tick, so the
                    // checklist never looks broken. Start work stays as the explicit way in.
                    // Silent: the badge turning to In progress is feedback enough; unticking undoes the step itself.
                    if (wo.status === 'assigned') {
                      const r = actions.transitionWorkOrder(wo.id, 'in_progress', { by: actor });
                      if (!r.ok) { toast(r.error, { tone: 'error' }); return; }
                    }
                    actions.toggleChecklistItem(wo.id, c.id, actor);
                  }}
                  className={clsx('flex min-h-12 w-full items-center gap-3 rounded-lg px-1 py-2 text-left text-[14.5px]', canTick && 'active:bg-sunken', !active && !c.done && 'text-ink-2')}
                >
                  <TickBox done={c.done} size={22} />
                  <span className={clsx('flex-1', c.done && 'text-ink-2')}>{c.label}</span>
                  {c.done && c.doneAt && <span className="tabular text-[11.5px] text-ink-3">{fmtTime(c.doneAt)}</span>}
                </button>
              </li>
            ))}
          </ul>
        </Card>

        {holding && <ProblemSheet wo={wo} actor={actor} onClose={() => setHolding(false)} />}
        {/* Assess, then document: condition (and any parts request) right after the checklist, photos last. */}
        <ConditionSection wo={wo} actor={actor} editable={working} />
        <PhotoSection wo={wo} actor={actor} editable={working} />

        {!closed ? (
          <section className="sticky bottom-0 -mx-3 border-t border-line bg-surface px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 md:pb-[24px]">
            {inReview ? (
              <div className="flex flex-col gap-2">
                <Notice tone="warning">
                  <p className="font-medium">Sent to your supervisor · {REVIEW_LABEL[wo.review!.reason]}</p>
                  <p className="mt-0.5 text-ink-2">They’ll close it or send it back to you.</p>
                </Notice>
                <Button variant="primary" size="touch" className="w-full" onClick={() => navigate(nextOpen ? `/field/${nextOpen.id}` : '/field')}>
                  {nextOpen ? 'Next task' : 'Back to tasks'}{nextOpen && <IconChevronRight size={16} />}
                </Button>
              </div>
            ) : onHold ? (
              <div className="flex flex-col gap-2">
                <Notice tone="warning">
                  <p className="font-medium">On hold · {pickup ? `Waiting on ${pickup.id}` : HOLD_LABEL[wo.hold!.reason]}</p>
                  <p className="mt-0.5 text-ink-2">
                    {pickup ? `Collect the parts at the depot ${fmtRelativeDay(pickup.dueAt ?? new Date().toISOString())}. This task comes back to your to-do when you mark them collected.`
                      : partsWait ? 'The depot is preparing the parts. You’ll get a pickup task for the next working day, and this task comes back once you’ve collected them.' : 'Your supervisor can see why and can send it back to you.'}
                  </p>
                </Notice>
                {/* Opening a held task on purpose usually means "can I carry on?": resuming leads when the blocker can
                    clear on site. Waiting for parts can't be resumed by the operator alone, so there Next task leads. */}
                {wo.hold!.reason === 'parts' ? (
                  <>
                    {/* The parts are ready at the depot: the next step is the pickup, so it leads. */}
                    {pickup ? (
                      <Link to={`/field/${pickup.id}`} className={buttonClass('primary', 'touch', 'w-full')}>Open pickup task · {pickup.id}<IconChevronRight size={16} /></Link>
                    ) : (
                      <Button variant="primary" size="touch" className="w-full" onClick={() => navigate(nextOpen ? `/field/${nextOpen.id}` : '/field')}>
                        {nextOpen ? 'Next task' : 'Back to tasks'}{nextOpen && <IconChevronRight size={16} />}
                      </Button>
                    )}
                    {/* No "I have the parts now": the hold ends on its own (Collected on the pickup, or the supervisor
                        marking them ready at the station or in the van). If the parts turn out not to be needed, Cancel
                        request in Station condition ends it too. */}
                  </>
                ) : (
                  <div className="flex gap-2">
                    <Button variant="primary" size="touch" className="flex-1" onClick={resume}>Resume task</Button>
                    <Button size="touch" className="flex-1" onClick={() => navigate(nextOpen ? `/field/${nextOpen.id}` : '/field')}>{nextOpen ? 'Next task' : 'Back to tasks'}</Button>
                  </div>
                )}
              </div>
            ) : (
              <WorkOrderActions key={wo.id} wo={wo} actor={actor} compact onLater={() => navigate('/field')} onProblem={() => setHolding(true)}
                completeBlocker={left > 0 ? `${left} step${left > 1 ? 's' : ''} left to complete` : null} />
            )}
          </section>
        ) : (
          <Notice tone="success">
            <p className="font-semibold">Completed {wo.completedAt && fmtRelative(wo.completedAt, now)}</p>
            {wo.notes.at(-1) && <p className="mt-1 text-ink-2">{wo.notes.at(-1)!.text}</p>}
          </Notice>
        )}
      </main>
    </>
  );
}

type Problem = 'no_access' | 'out_of_time' | 'parts' | 'help' | 'cant';

// One flat list, one line each: the operator reads five short answers, not groups and explanations.
// Each step then says what happens next.
const PROBLEMS: { id: Problem; title: string; icon: typeof IconClock }[] = [
  { id: 'no_access', title: 'Can’t get to it', icon: IconLock },
  { id: 'out_of_time', title: 'Out of time today', icon: IconClock },
  { id: 'parts', title: 'Need parts', icon: IconWrench },
  { id: 'help', title: 'Need help or equipment', icon: IconUsers },
  { id: 'cant', title: 'Can’t be done', icon: IconBan },
];

/**
 * "Can't complete it?": what actually stops the work, grouped by what happens next. One tap picks the case; the
 * second step asks only what that case needs (nothing at all for Out of time). Breaks need none of this: Continue later.
 */
function ProblemSheet({ wo, actor, onClose }: { wo: WorkOrder; actor: string; onClose: () => void }) {
  const [step, setStep] = useState<Problem | null>(null);
  const [retry, setRetry] = useState<RetryWhen>('next_day');
  const [blockWhy, setBlockWhy] = useState<'no_access' | 'unsafe'>('no_access');
  const [why, setWhy] = useState<ReviewReason>('missing');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const photos = useOps((s) => s.workOrders.find((w) => w.id === wo.id)?.photos?.length ?? 0);
  const done = (msg: string, undo: () => void) => { onClose(); navigate('/field'); toast(msg, { undo }); };
  const start = () => (wo.status === 'assigned' ? actions.transitionWorkOrder(wo.id, 'in_progress', { by: actor }) : { ok: true as const, value: undefined });

  const block = (reason: BlockReason, when: RetryWhen) => {
    const undo = undoPoint();
    const r = actions.blockWorkOrder(wo.id, reason, when, note, actor);
    if (!r.ok) return setError(r.error);
    done(when === 'next_day' ? `${wo.id} moved to the next working day` : `${wo.id} moved to later today`, undo);
  };
  const hold = (reason: HoldReason) => {
    if (reason === 'help' && !note.trim()) return setError('Say what you need.');
    const undo = undoPoint();
    const s0 = start(); if (!s0.ok) return setError(s0.error);
    const r = actions.holdWorkOrder(wo.id, reason, note, actor);
    if (!r.ok) return setError(r.error);
    done(reason === 'parts' ? `${wo.id} waiting for parts` : `${wo.id} sent to your supervisor`, undo);
  };
  const review = () => {
    if (!note.trim()) return setError('Say what you found, for your supervisor.');
    const undo = undoPoint();
    const r = actions.requestReview(wo.id, why, note, actor);
    if (!r.ok) return setError(r.error);
    done(`${wo.id} sent to your supervisor`, undo);
  };
  const toPicker = () => {
    // Parts: straight to the picker in Station condition, where the operator logs them from the van or asks the depot.
    const s0 = start(); if (!s0.ok) return setError(s0.error);
    actions.setStationOk(wo.id, false);
    onClose();
    setTimeout(() => document.getElementById(`condition-${wo.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };
  const onPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    try { const url = await downscaleImage(f); const r = actions.addPhoto(wo.id, url, actor); if (!r.ok) toast(r.error, { tone: 'error' }); } catch (err) { toast((err as Error).message, { tone: 'error' }); }
  };
  const back = <Button onClick={() => { setStep(null); setNote(''); setError(null); }}>Back</Button>;
  const noteField = (placeholder: string) => (
    <Textarea aria-label="Note for your supervisor" rows={2} className="mt-3" value={note} onChange={(e) => { setNote(e.target.value); setError(null); }} placeholder={placeholder} />
  );
  const err = error && <p role="alert" className="mt-2 text-[12.5px] text-critical">{error}</p>;

  if (step === 'no_access') {
    const chip = (on: boolean) => clsx('min-h-11 rounded-full border px-4 text-[14px]', on ? 'border-navy bg-navy font-medium text-white' : 'border-line-strong text-ink');
    return (
      <Dialog open onClose={onClose} title="Can’t get to it" description="The task stays yours and moves to when you’ll try again."
        footer={<>{back}<Button variant="primary" onClick={() => block(blockWhy, retry)}>Save</Button></>}>
        <div role="radiogroup" aria-label="Why" className="flex flex-wrap gap-2">
          {(['no_access', 'unsafe'] as const).map((b) => (
            <button key={b} type="button" role="radio" aria-checked={blockWhy === b} onClick={() => setBlockWhy(b)} className={chip(blockWhy === b)}>
              {b === 'no_access' ? 'Blocked or locked' : 'Not safe'}
            </button>
          ))}
        </div>
        <p className="mb-2 mt-4 text-[12.5px] font-semibold uppercase tracking-[0.06em] text-ink-3">Try again</p>
        <div role="radiogroup" aria-label="Try again" className="flex flex-wrap gap-2">
          {(['later_today', 'next_day'] as const).map((b) => (
            <button key={b} type="button" role="radio" aria-checked={retry === b} onClick={() => setRetry(b)} className={chip(retry === b)}>{b === 'later_today' ? 'Later today' : 'Next working day'}</button>
          ))}
        </div>
        {noteField(blockWhy === 'unsafe' ? 'What’s the risk? (optional)' : 'Gate locked, car parked on it… (optional)')}
        {blockWhy === 'unsafe' && <p className="mt-2 text-[12.5px] text-ink-3">Your supervisor sees it flagged. Don’t take any risks.</p>}
        {err}
      </Dialog>
    );
  }
  if (step === 'help') {
    return (
      <Dialog open onClose={onClose} title="Need help or equipment" description="Your supervisor arranges it and sends the task back to you."
        footer={<>{back}<Button variant="primary" onClick={() => hold('help')}>Send to supervisor</Button></>}>
        {noteField('What do you need? Ladder, boat, a second pair of hands… (required)')}
        {err}
      </Dialog>
    );
  }
  if (step === 'cant') {
    return (
      <Dialog open onClose={onClose} title="Can’t be done" description="Your supervisor decides what happens next: close it or send it back to you."
        footer={<>{back}<Button variant="primary" onClick={review}>Send to supervisor</Button></>}>
        <div role="radiogroup" aria-label="What did you find?" className="flex flex-col gap-2">
          {(['missing', 'destroyed', 'not_needed', 'other'] as const).map((r) => (
            <button key={r} type="button" role="radio" aria-checked={why === r} onClick={() => setWhy(r)}
              className={clsx('flex min-h-12 items-center gap-3 rounded-lg border px-3 text-left text-[14.5px]', why === r ? 'border-navy bg-[#eef2f7] font-medium text-navy' : 'border-line-strong text-ink')}>
              <span className={clsx('flex size-5 shrink-0 items-center justify-center rounded-full border-2', why === r ? 'border-navy' : 'border-ink-4')}>{why === r && <span className="size-2.5 rounded-full bg-navy" />}</span>
              {REVIEW_LABEL[r]}
            </button>
          ))}
        </div>
        {noteField('What you found (required)')}
        <Button size="touch" className="mt-3 w-full" onClick={() => photoInput.current?.click()} disabled={photos >= 3}>
          <IconCamera size={16} />{photos ? `Add a photo (${photos} added)` : 'Add a photo (recommended)'}
        </Button>
        <input ref={photoInput} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} onChange={onPhoto} />
        {err}
      </Dialog>
    );
  }

  return (
    <Dialog open onClose={onClose} title="What’s stopping you?">
      <ul className="flex flex-col divide-y divide-line">
        {PROBLEMS.map((it) => (
          <li key={it.id}>
            <button type="button" onClick={() => (it.id === 'out_of_time' ? block('out_of_time', 'next_day') : it.id === 'parts' ? toPicker() : setStep(it.id))}
              className="flex min-h-13 w-full items-center gap-3 rounded-lg py-2 text-left active:bg-sunken">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#eef2f7] text-navy"><it.icon size={17} /></span>
              <span className="min-w-0 flex-1 text-[15px] font-medium text-ink">{it.title}</span>
              {it.id === 'out_of_time'
                ? <span className="shrink-0 text-[12.5px] text-ink-3">Next working day</span>
                : <IconChevronRight size={16} className="shrink-0 text-ink-4" />}
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

/** "this morning" / "tomorrow morning" / "Monday morning": when a depot pickup is due, as the operator says it. */
function fmtRelativeDay(iso: string) {
  const day = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: LOCAL_TZ }).format(new Date(ms));
  const t = Date.parse(iso);
  if (day(t) === day(Date.now())) return 'today';
  if (day(t) === day(Date.now() + 86_400_000)) return 'tomorrow morning';
  return `${new Intl.DateTimeFormat('en-GB', { timeZone: LOCAL_TZ, weekday: 'long' }).format(new Date(t))} morning`;
}

/**
 * A parts request as a status row inside Station condition: what was asked for, one item per line, and where it
 * stands (waiting / ready to collect). No tinted box or link pair: the hold itself lives in the footer (Can't finish).
 */
function PartsStatus({ req, onCancel, pickupLink = true }: { req: PartRequest; onCancel?: () => void; pickupLink?: boolean }) {
  const ready = req.status === 'ready';
  const pickupTask = useOps((s) => s.workOrders.find((w) => w.kind === 'pickup' && w.partsRequestId === req.id));
  return (
    <div className="mt-2 border-t border-line pt-3">
      <div className="flex items-center gap-3">
        <span className={clsx('flex size-9 shrink-0 items-center justify-center rounded-lg', ready ? 'bg-healthy-soft text-healthy' : 'bg-[#dbe5f4] text-navy')}><IconWrench size={17} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-[14.5px] font-semibold text-ink">{ready ? 'Ready at the depot' : 'Requested from the depot'}</p>
          <p className="text-[12.5px] text-ink-3">{ready ? `Collect them ${pickupTask?.dueAt ? fmtRelativeDay(pickupTask.dueAt) : 'at the depot'}` : `Sent ${fmtTime(req.at)} · being prepared`}</p>
        </div>
      </div>
      <ul className="mt-2.5 flex flex-col gap-1.5 pl-12">
        {req.items.map((i) => (
          <li key={i.part} className="flex items-center gap-2.5 text-[14px] text-ink">
            <span className="tabular inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-sunken px-1.5 text-[12.5px] font-semibold text-ink-2">{i.qty}×</span>
            {PART_LABEL[i.part]}
          </li>
        ))}
      </ul>
      {ready && (req.pickup ?? 'depot') === 'depot' && (
        <div className="mt-3 rounded-lg bg-canvas px-3 py-2.5">
          <p className="text-[13.5px] font-medium text-ink">{DEPOT.name}</p>
          <p className="text-[12.5px] text-ink-3">Open {DEPOT.hours}</p>
          {pickupTask && pickupTask.status !== 'completed' ? (pickupLink &&
            <Link to={`/field/${pickupTask.id}`} className={buttonClass('secondary', 'touch', 'mt-2.5 w-full')}>Open pickup task · {pickupTask.id}</Link>
          ) : pickupTask ? <p className="mt-1.5 text-[12.5px] font-medium text-healthy">Collected</p> : null}
        </div>
      )}
      {/* A real touch button (full width, 44 px), not a text link: it is easy to hit with a thumb and reads as an action. */}
      {onCancel && <Button size="touch" className="mt-3 w-full" onClick={onCancel}>Cancel request</Button>}
    </div>
  );
}

/**
 * Station condition: one question first ("Is the station in good condition?"). Only a "No" opens the spare parts.
 * The usual case: the operator fits them from the van and logs what they used (restocking, client report), and the
 * task carries on. Only parts the van doesn't carry are requested from the depot: the task then waits, and the
 * operator collects them first thing next working day.
 */
function ConditionSection({ wo, actor, editable }: { wo: WorkOrder; actor: string; editable: boolean }) {
  const pending = pendingParts(wo);
  const ready = [...(wo.partRequests ?? [])].reverse().find((r) => r.status === 'ready');
  const used = wo.partsUsed ?? [];
  const empty = () => Object.fromEntries(PARTS.map((p) => [p, 0])) as Record<SparePart, number>;
  const [qty, setQty] = useState(empty);
  const [more, setMore] = useState(false);
  if (!editable && wo.stationOk === undefined && !pending && !ready && used.length === 0) return null;
  const total = Object.values(qty).reduce((a, b) => a + b, 0);
  const picked = PARTS.map((p) => ({ part: p, qty: qty[p] }));
  const bump = (p: SparePart, d: number) => setQty((q) => ({ ...q, [p]: Math.max(0, Math.min(9, q[p] + d)) }));
  const fitted = () => {
    const undo = undoPoint();
    const r = actions.useParts(wo.id, picked, actor);
    if (!r.ok) { toast(r.error, { tone: 'error' }); return; }
    setQty(empty()); setMore(false);
    toast(`Logged ${total} part${total > 1 ? 's' : ''} from your van`, { undo });
  };
  const request = () => {
    const undo = undoPoint();
    const r = actions.requestParts(wo.id, picked, actor);
    if (!r.ok) { toast(r.error, { tone: 'error' }); return; }
    setQty(empty()); setMore(false);
    toast(`Requested from the depot · ${wo.id} moves to the next working day`, { undo });
  };
  // Most stations are fine: the answer starts at Yes, and the operator only changes it when something is wrong.
  const answer = wo.stationOk === false ? 'no' : 'yes';
  // Something already recorded (fitted, requested or ready): show it, with "more" one tap away instead of the picker.
  const recorded = used.length > 0 || !!ready;
  const showPicker = editable && wo.stationOk === false && !pending && (!recorded || more);
  return (
    <Card as="section" id={`condition-${wo.id}`} className="scroll-mt-16 p-4">
      <SectionTitle>Station condition</SectionTitle>
      <div className="mt-2 flex min-h-12 items-center justify-between gap-3">
        <span className="text-[14.5px]">Is the station in good condition?</span>
        {editable && !pending && !ready && used.length === 0 ? (
          <Select aria-label="Is the station in good condition?" value={answer} className="!h-10 w-[120px] shrink-0 text-[14px]"
            onChange={(e) => actions.setStationOk(wo.id, e.target.value === 'yes')}>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </Select>
        ) : (
          <span className={clsx('shrink-0 text-[14px]', wo.stationOk === false ? 'font-medium text-attention' : 'text-ink-2')}>
            {answer === 'yes' ? 'Yes' : 'No'}
          </span>
        )}
      </div>
      {used.length > 0 && (
        <div className="mt-2 border-t border-line pt-3">
          <div className="flex items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-healthy-soft text-healthy"><IconWrench size={17} /></span>
            <div className="min-w-0 flex-1">
              <p className="text-[14.5px] font-semibold text-ink">Fitted from your van</p>
              <p className="text-[12.5px] text-ink-3">Logged {fmtTime(used[used.length - 1].at)} · the depot restocks your van</p>
            </div>
          </div>
          <ul className="mt-2.5 flex flex-col gap-1.5 pl-12">
            {used.flatMap((u) => u.items).map((i, n) => (
              <li key={n} className="flex items-center gap-2.5 text-[14px] text-ink">
                <span className="tabular inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-sunken px-1.5 text-[12.5px] font-semibold text-ink-2">{i.qty}×</span>
                {PART_LABEL[i.part]}
              </li>
            ))}
          </ul>
        </div>
      )}
      {pending && (
        <PartsStatus req={pending} onCancel={editable ? () => { const undo = undoPoint(); actions.cancelPartRequest(wo.id, pending.id, actor); toast('Parts request cancelled', { undo }); } : undefined} />
      )}
      {!pending && ready && <PartsStatus req={ready} pickupLink={!wo.hold} />}
      {showPicker ? (
        <div className="mt-2 border-t border-line pt-3">
          <p className="text-[13px] text-ink-3">{recorded ? 'Which other parts?' : 'Which parts does it need?'}</p>
          <ul className="mt-1 flex flex-col divide-y divide-line">
            {PARTS.map((p) => (
              <li key={p} className="flex min-h-12 items-center justify-between gap-3">
                <span className={clsx('text-[14.5px]', qty[p] > 0 ? 'font-medium text-ink' : 'text-ink-2')}>{PART_LABEL[p]}</span>
                <span className="inline-flex items-center">
                  <button type="button" aria-label={`One less ${PART_LABEL[p]}`} disabled={qty[p] === 0} onClick={() => bump(p, -1)}
                    className="flex size-11 items-center justify-center rounded-lg text-[20px] text-ink-2 active:bg-sunken disabled:opacity-30">−</button>
                  <span className="tabular w-6 text-center text-[15px] font-semibold" aria-live="polite">{qty[p]}</span>
                  <button type="button" aria-label={`One more ${PART_LABEL[p]}`} onClick={() => bump(p, 1)}
                    className="flex size-11 items-center justify-center rounded-lg text-[20px] text-ink-2 active:bg-sunken">+</button>
                </span>
              </li>
            ))}
          </ul>
          {/* The usual case leads: fitted from the van. Asking the depot is the exception, so it's the secondary action. */}
          <Button variant="primary" size="touch" className="mt-2 w-full" disabled={total === 0} onClick={fitted}>
            {total === 0 ? 'Fitted from my van' : `Fitted ${total} from my van`}
          </Button>
          <Button size="touch" className="mt-2 w-full" disabled={total === 0} onClick={request}>Not in the van · request from depot</Button>
          {recorded && <button type="button" onClick={() => { setMore(false); setQty(empty()); }} className="mt-1 min-h-11 w-full rounded-lg text-[14px] font-medium text-navy active:bg-sunken">Cancel</button>}
        </div>
      ) : editable && wo.stationOk === false && !pending && recorded ? (
        <Button size="touch" className="mt-3 w-full" onClick={() => setMore(true)}><IconWrench size={16} />More parts</Button>
      ) : null}
    </Card>
  );
}

function NoteComposer({ woId, actor }: { woId: string; actor: string }) {
  const [text, setText] = useState('');
  const send = (form?: HTMLFormElement) => { const undo = undoPoint(); const sent = text; if (actions.addNote(woId, text, actor).ok) { setText(''); const t = form?.querySelector('textarea'); if (t) t.style.height = ''; toast('Note sent to your supervisor', { undo: () => { undo(); setText(sent); } }); } };
  // Same pattern as the console's notes: a full-width field, then a labelled send button under it.
  // It's a work note, not a chat, and the full width leaves room to write; secondary so it never
  // competes with the task's own primary action (Start / Complete) pinned at the bottom.
  return (
    <form className="mt-3 flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); send(e.currentTarget); }}>
      <Textarea aria-label="Note for your supervisor" rows={2} value={text}
        onChange={(e) => { setText(e.target.value); const t = e.target; t.style.height = 'auto'; t.style.height = `${Math.min(t.scrollHeight, 160)}px`; }}
        placeholder="Add a note for your supervisor"
        className="!min-h-[72px] resize-none !py-[11px] text-[15px] leading-[1.4]" />
      {text.trim() && <Button type="submit" variant="secondary" size="touch" className="w-full">Send to supervisor</Button>}
    </form>
  );
}

/** Full-screen photo viewer: black backdrop, photo fitted to the screen, close and previous/next (also swipe). */
function PhotoViewer({ photos, index, onIndex, onClose }: { photos: NonNullable<WorkOrder['photos']>; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const startX = useRef<number | null>(null);
  const p = photos[index];
  const go = (d: number) => onIndex((index + d + photos.length) % photos.length);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  return (
    <div role="dialog" aria-modal="true" aria-label={`Photo ${index + 1} of ${photos.length}`} className="fixed inset-0 z-50 flex flex-col bg-black text-white"
      onTouchStart={(e) => { startX.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => { if (startX.current === null || photos.length < 2) return; const dx = e.changedTouches[0].clientX - startX.current; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); startX.current = null; }}>
      <div className="flex items-center justify-between px-2 pt-[max(8px,env(safe-area-inset-top))]">
        <span className="px-2 text-[13px] text-[#c8cdd4]">{p.by} · {fmtTime(p.at)}{photos.length > 1 ? ` · ${index + 1} of ${photos.length}` : ''}</span>
        <button type="button" onClick={onClose} aria-label="Close photo" className="flex size-11 items-center justify-center rounded-full active:bg-white/10"><IconX size={22} /></button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center">
        <img src={p.dataUrl} alt={`Photo taken ${fmtTime(p.at)}`} className="max-h-full max-w-full object-contain" />
        {photos.length > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label="Previous photo" className="absolute left-1 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 active:bg-white/10"><IconChevronLeft size={22} /></button>
            <button type="button" onClick={() => go(1)} aria-label="Next photo" className="absolute right-1 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 active:bg-white/10"><IconChevronRight size={22} /></button>
          </>
        )}
      </div>
      <div className="pb-[max(16px,env(safe-area-inset-bottom))]" />
    </div>
  );
}

function PhotoSection({ wo, actor, editable }: { wo: WorkOrder; actor: string; editable: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<number | null>(null);
  const photos = wo.photos ?? [];
  if (!editable && photos.length === 0) return null;

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setBusy(true);
    try {
      const url = await downscaleImage(f);
      const r = actions.addPhoto(wo.id, url, actor);
      // No toast: the new photo appearing is the confirmation. (Removing still offers Undo.)
      if (!r.ok) toast(r.error, { tone: 'error' });
    } catch (err) {
      toast((err as Error).message, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card as="section" className="p-4">
      <div className="flex items-center justify-between">
        <SectionTitle>Photos</SectionTitle>
        <span className="text-[12.5px] text-ink-3">{photos.length}/3</span>
      </div>
      {editable && <p className="mt-0.5 text-[12.5px] text-ink-3">Add a photo of the station after the work, as evidence.</p>}
      <div className="mt-3 grid grid-cols-3 gap-2">
        {photos.map((p, i) => (
          <figure key={p.id} className="relative aspect-square overflow-hidden rounded-lg bg-sunken">
            {/* Tap to see it full screen. */}
            <button type="button" onClick={() => setView(i)} aria-label={`Open photo ${i + 1} of ${photos.length}`} className="block size-full active:opacity-90">
              <img src={p.dataUrl} alt={`Photo taken ${fmtTime(p.at)}`} className="size-full object-cover" />
            </button>
            {editable && (
              // 44 px touch target around a 28 px visual dot.
              <button type="button" aria-label="Remove photo" onClick={() => { const undo = undoPoint(); actions.removePhoto(wo.id, p.id); toast('Photo removed', { undo }); }}
                className="absolute right-0 top-0 flex size-11 items-start justify-end p-1">
                <span className="flex size-7 items-center justify-center rounded-full bg-navy/80 text-white"><IconX size={14} /></span>
              </button>
            )}
          </figure>
        ))}
        {editable && photos.length < 3 && (
          <button type="button" onClick={() => input.current?.click()} disabled={busy}
            className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-ink-4 bg-canvas text-[12.5px] font-medium text-navy active:bg-sunken">
            {/* The usual pattern: a camera with a plus, then the label. Camera = take a photo (the console shows attached photos as images). */}
            {!busy && <span className="relative"><IconCamera size={24} className="text-navy" /><span className="absolute -right-1.5 -top-1 flex size-3.5 items-center justify-center rounded-full bg-navy text-white"><IconPlus size={10} strokeWidth={3} /></span></span>}
            {busy ? 'Adding…' : 'Add photo'}
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} onChange={onFile} />
      {view !== null && photos[view] && <PhotoViewer photos={photos} index={view} onIndex={setView} onClose={() => setView(null)} />}
    </Card>
  );
}
