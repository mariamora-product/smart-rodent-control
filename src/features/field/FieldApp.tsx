import clsx from 'clsx';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ALERT_LABEL } from '../../domain/labels';
import { isOpenWorkOrder } from '../../domain/rules';
import { defaultChecklist } from '../../domain/checklists';
import { isDayOff, nextWorkingStart } from '../../domain/workdays';
import { downscaleImage } from '../../lib/image';
import type { Priority } from '../../domain/types';
import { IS_FIELD_APP, Link, navigate, useRoute } from '../../lib/router';
import { fmtDateTime, fmtRelative, fmtTime, LOCAL_TZ } from '../../lib/time';
import { actions, useOps } from '../../state/ops';
import { useNow, useStationView, useStationViews } from '../../state/selectors';
import { IconBattery, IconChevronLeft, IconCheck, IconChevronRight, IconClipboard, IconClock, IconDroplet, IconCamera, IconHeadset, IconMap, IconPin, IconPlus, IconShare, IconUser, IconX } from '../../ui/icons';
import { EmptyState, PriorityBadge, Segmented, SeverityBadge, StatusBadge, WorkOrderStatusBadge } from '../../ui/primitives';
import { toast } from '../../ui/toast';
import { AnimatedRat } from '../../ui/AnimatedRat';
import type { WorkOrder } from '../../domain/types';
import { WorkOrderActions } from '../interventions/WorkOrderActions';

const MapView = lazy(() => import('../../map/MapView').then((m) => ({ default: m.MapView })));

const PRI_RANK: Record<Priority, number> = { urgent: 0, high: 1, normal: 2, low: 3 };
const SESSION_KEY = 'src-field-session';
/** The field app is personal: one signed-in operator. No real auth in the MVP. */
const FIELD_OPERATOR_ID = 'op-1';

function readSession(): string | null {
  try { return localStorage.getItem(SESSION_KEY); } catch { return null; }
}

/** Mobile-first operator view. Lives outside the desktop shell on purpose. */
export function FieldApp() {
  const { segments } = useRoute();
  const operators = useOps((s) => s.operators);
  const [session, setSession] = useState<string | null>(readSession);
  const signIn = () => { try { localStorage.setItem(SESSION_KEY, FIELD_OPERATOR_ID); } catch { /* in-memory only */ } setSession(FIELD_OPERATOR_ID); navigate('/field'); };
  const signOut = () => { try { localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ } setSession(null); navigate('/field'); };
  const op = operators.find((o) => o.id === session);
  const sub = segments[1];

  const deviceScale = useDeviceScale();
  const screen = !op ? 'signin' : sub === 'profile' ? 'profile' : sub === 'map' ? 'map' : sub ? 'detail' : 'tasks';
  const tabs = screen === 'tasks' || screen === 'map' || screen === 'profile';

  return (
    <div className="flow-root min-h-dvh bg-canvas md:flex md:h-dvh md:items-center md:justify-center md:overflow-hidden md:bg-[#061527]">
      {/* On a computer the app runs inside an iPhone-sized device (always 390 × 844, scaled down to fit short
          windows), so it reads as the installed app it is. On a phone there is no frame: the app is the screen. */}
      <div style={deviceScale < 1 ? { zoom: deviceScale } : undefined} className="md:rounded-[54px] md:bg-[#05080d] md:p-[11px] md:shadow-[0_30px_80px_rgba(0,0,0,0.55)] md:ring-1 md:ring-white/12">
        <div className="relative mx-auto flex min-h-dvh max-w-[480px] flex-col bg-canvas md:h-[844px] md:min-h-0 md:w-[390px] md:overflow-hidden md:rounded-[43px]">
          <StatusBar dark={screen === 'signin' || screen === 'tasks'} />
          <div className={clsx('flex flex-1 flex-col md:min-h-0 md:overflow-y-auto md:overscroll-contain', tabs && 'pb-[calc(60px+env(safe-area-inset-bottom))] md:pb-[82px]')}>
            {screen === 'signin' ? <SignIn onSignIn={signIn} name={operators.find((o) => o.id === FIELD_OPERATOR_ID)?.name ?? ''} />
              : screen === 'profile' ? <Profile opId={op!.id} onSignOut={signOut} />
              : screen === 'map' ? <FieldMap opId={op!.id} />
              : screen === 'detail' ? <TaskDetail id={sub!} actor={op!.name} />
              : <TaskList opId={op!.id} opName={op!.name} initials={op!.initials} />}
          </div>
          {tabs && <TabBar active={screen} />}
          <span aria-hidden className={clsx("pointer-events-none absolute bottom-2 left-1/2 z-30 hidden h-[5px] w-[134px] -translate-x-1/2 rounded-full md:block", tabs ? "bg-white/70" : "bg-ink/80")} />
        </div>
      </div>
      {/* Demo navigation, outside the app itself: under it on a phone, in the top corners on a computer. */}
      {!IS_FIELD_APP && (
        <nav aria-label="Demo" className={clsx("flex justify-center gap-2 px-4 pb-6 pt-3 md:pointer-events-none md:fixed md:inset-x-0 md:top-0 md:justify-between md:p-6", tabs && "mb-[calc(56px+env(safe-area-inset-bottom))] md:mb-0")}>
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
function TabBar({ active }: { active: 'tasks' | 'map' | 'profile' }) {
  const items = [
    { id: 'tasks', to: '/field', label: 'Tasks', Icon: IconClipboard },
    { id: 'map', to: '/field/map', label: 'Map', Icon: IconMap },
    { id: 'profile', to: '/field/profile', label: 'Profile', Icon: IconUser },
  ] as const;
  return (
    // iOS tab bar convention (Apple HIG): the selected tab takes the tint colour on icon and label, with a filled icon;
    // the others stay muted outlines. Tint = mint, as in the sidebar.
    <nav aria-label="Field app" className="fixed inset-x-0 bottom-0 z-20 border-t border-white/10 bg-navy pb-[env(safe-area-inset-bottom)] md:absolute md:pb-[22px]">
      <div className="mx-auto flex max-w-[480px] px-1.5">
        {items.map(({ id, to, label, Icon }) => (
          <Link key={id} to={to} aria-current={active === id ? 'page' : undefined}
            className={clsx('relative mx-1.5 my-1.5 flex h-[52px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium transition-colors', active === id ? 'text-mint' : 'text-white/55 active:text-white/80')}>
            {/* The sidebar's mint marker at exactly its size (24 × 3 px), turned to sit on the bar's top edge. */}
            {active === id && <span aria-hidden="true" className="absolute -top-1.5 left-1/2 h-[3px] w-6 -translate-x-1/2 rounded-b-full bg-mint" />}
            <Icon size={22} {...(active === id ? { fill: 'currentColor', fillOpacity: 0.22, strokeWidth: 2 } : {})} />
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
  const stops = sortOpen(wos.filter((w) => w.assignedTo === opId && isOpenWorkOrder(w)))
    .map((w) => ({ w, st: views.find((v) => v.id === w.stationId)! }))
    .filter((x) => x.st);
  const [sel, setSel] = useState<string | undefined>(stops[0]?.st.id);
  const current = stops.find((x) => x.st.id === sel);
  const late = current?.w.dueAt && new Date(current.w.dueAt).getTime() < now;

  return (
    <>
      <header className="sticky top-0 z-10 border-b border-line bg-surface/95 px-4 pb-3 pt-2 backdrop-blur">
        <h1 className="text-[26px] font-bold tracking-[-0.02em] text-ink">Map</h1>
        <p className="text-[13px] text-ink-3">{stops.length === 0 ? 'No stops left today' : `${stops.length} stop${stops.length === 1 ? '' : 's'} today · tap one to see its task`}</p>
      </header>
      {stops.length === 0 ? (
        <EmptyState illustration={`${import.meta.env.BASE_URL ?? './'}illustrations/all-done.svg`.replace('//illustrations', '/illustrations')} title="You’re all done" body="New assignments from your supervisor will appear here." />
      ) : (
        <div className="relative min-h-[420px] flex-1">
          <Suspense fallback={<div className="absolute inset-0 animate-pulse bg-sunken" aria-busy="true" aria-label="Loading map" />}>
            <div className="absolute inset-0"><MapView stations={stops.map((x) => x.st)} records={[]} selectedId={sel} onSelect={setSel} fitKey={stops.map((x) => x.st.id).join(',')} /></div>
          </Suspense>
          {current && (
            <Link to={`/field/${current.w.id}?from=map`} className="absolute inset-x-3 bottom-3 z-10 block rounded-xl bg-surface p-3.5 shadow-[var(--shadow-pop)] active:bg-canvas">
              {/* Same card as the task list, floating over the map. */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold text-ink">{current.w.title}</p>
                  <p className="truncate text-[12.5px] text-ink-3"><span className="font-mono">{current.w.id}</span> · {current.st.name}</p>
                </div>
                <WorkOrderStatusBadge status={current.w.status} />
              </div>
              <div className="mt-2 flex items-center gap-3 text-[13px] text-ink-2">
                <PriorityBadge priority={current.w.priority} tip={false} />
                {current.w.checklist && <span className="text-ink-3">{current.w.checklist.filter((c) => c.done).length}/{current.w.checklist.length} steps</span>}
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

const DEMO_LINK = 'pointer-events-auto inline-flex h-9 items-center gap-1 rounded-full px-3.5 text-[13px] font-medium text-ink-2 ring-1 ring-line-strong hover:bg-surface md:text-white/75 md:ring-white/15 md:hover:bg-white/10 md:hover:text-white';

function SignIn({ onSignIn, name }: { onSignIn: () => void; name: string }) {
  return (
    <div className="flex flex-1 flex-col bg-navy px-6 pb-[max(24px,env(safe-area-inset-bottom))] pt-16 text-white">
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <span className="flex size-24 items-center justify-center rounded-[26px] bg-mint"><AnimatedRat tone="navy" className="w-[76%]" /></span>
        <h1 className="mt-6 text-[24px] font-semibold tracking-[-0.02em]">SRC Field</h1>
        <p className="mt-1.5 max-w-[260px] text-[14px] text-white/60">Your stations, tasks and checklists for today.</p>
      </div>
      <div className="flex flex-col gap-3">
        <button type="button" onClick={onSignIn}
          className="flex items-center gap-3 rounded-2xl bg-white/[0.07] p-3.5 text-left ring-1 ring-white/10 active:bg-white/10">
          <span className="flex size-11 items-center justify-center rounded-full bg-mint text-[14px] font-semibold text-navy">{name.split(' ').map((p) => p[0]).join('')}</span>
          <span className="flex-1 leading-tight">
            <span className="block text-[15px] font-medium">{name}</span>
            <span className="text-[12.5px] text-white/55">Field operator · Antwerpen</span>
          </span>
          <IconChevronRight className="text-white/40" size={18} />
        </button>
        <button type="button" onClick={onSignIn} className="h-12 rounded-xl bg-mint text-[15px] font-semibold text-navy active:bg-mint/90">
          Sign in with work account
        </button>
        <p className="text-center text-[11.5px] text-white/40">Single sign-on through your organisation.</p>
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
  const done = mine.filter((w) => w.status === 'completed');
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
        <section className="flex items-center gap-4 rounded-xl bg-surface p-4 shadow-[var(--shadow-card)]">
          <span className="flex size-14 shrink-0 items-center justify-center mint-on-light rounded-full text-[18px] font-semibold">{op.initials}</span>
          <div className="min-w-0">
            <p className="text-[17px] font-semibold">{op.name}</p>
            <p className="text-[13px] text-ink-3">Field operator · {open} open task{open === 1 ? '' : 's'}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {op.zone.map((z) => <span key={z} className="rounded-md bg-sunken px-2 py-0.5 text-[12px] font-medium text-ink-2">{z}</span>)}
            </div>
          </div>
        </section>

        {/* This week — for the operator, not a ranking */}
        <section className="rounded-xl bg-surface p-4 shadow-[var(--shadow-card)]">
          <div className="flex items-baseline justify-between">
            <p className="text-[15px] font-semibold">This week</p>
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
                      <div className={clsx('w-full rounded-t-md', d.isToday ? 'bg-navy' : 'bg-[#c7d5e8]')}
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
        </section>

        <button type="button" onClick={onSignOut}
          className="mt-1 h-12 rounded-xl bg-surface text-[15px] font-medium text-critical shadow-[var(--shadow-card)] active:bg-sunken">
          {/* iOS convention (Settings, App Store): Sign out is a plain grouped row in red, no icon. */}
          Sign out
        </button>
      </main>
    </>
  );
}

const dayKey = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: LOCAL_TZ }).format(new Date(iso));
const todayLabel = () => new Intl.DateTimeFormat('en-GB', { timeZone: LOCAL_TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());

function sortOpen(list: WorkOrder[]) {
  return [...list].sort((a, b) =>
    Number(b.status === 'in_progress') - Number(a.status === 'in_progress') ||
    PRI_RANK[a.priority] - PRI_RANK[b.priority] ||
    (a.dueAt ?? '').localeCompare(b.dueAt ?? ''));
}

function TaskList({ opId, opName, initials }: { opId: string; opName: string; initials: string }) {
  const wos = useOps((s) => s.workOrders);
  const stations = useOps((s) => s.stations);
  const now = useNow();
  const [tab, setTab] = useState<'todo' | 'done'>('todo');
  const mine = wos.filter((w) => w.assignedTo === opId);
  const open = sortOpen(mine.filter(isOpenWorkOrder));
  const today = dayKey(new Date(now).toISOString());
  const doneToday = mine.filter((w) => w.status === 'completed' && w.completedAt && dayKey(w.completedAt) === today);
  const overdue = open.filter((w) => w.dueAt && new Date(w.dueAt).getTime() < now).length;
  const next = open[0];
  const dayOff = isDayOff(now);
  const resumeLabel = new Intl.DateTimeFormat('en-GB', { timeZone: LOCAL_TZ, weekday: 'long', day: 'numeric', month: 'short' }).format(new Date(nextWorkingStart(now)));
  const nextStation = stations.find((s) => s.id === next?.stationId);
  const totalToday = open.length + doneToday.length;
  const list = tab === 'todo' ? open : mine.filter((w) => w.status === 'completed').sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));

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
          <Link to="/field/profile" aria-label="Your profile"
            className="flex size-11 items-center justify-center rounded-full bg-mint text-[13px] font-semibold text-navy ring-2 ring-mint/25 active:opacity-80">{initials}</Link>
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
        <p className="mt-0.5 text-[11.5px] text-white/50">Up to date · {fmtTime(new Date(now).toISOString())}</p>
      </header>

      <main className="flex-1 px-3 py-3">
        {dayOff && (
          <p className="mint-on-light mb-3 rounded-xl px-3.5 py-3 text-[13.5px]">
            <span className="font-semibold">Sunday is your day off.</span> Your tasks pick up again on {resumeLabel}.
          </p>
        )}
        {next && tab === 'todo' && (
          <Link to={`/field/${next.id}`} className="mb-3 block rounded-xl bg-[#dbe5f4] p-3.5 ring-1 ring-[#b8cae4] active:bg-[#cfdcef]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-navy/70">{dayOff ? `First up · ${resumeLabel}` : next.status === 'in_progress' ? 'Continue' : 'Next up'}</p>
            <p className="mt-1 text-[16px] font-semibold leading-snug text-navy">{next.title}</p>
            <p className="mt-0.5 flex items-center gap-1 text-[13px] text-ink-2"><IconPin size={13} />{nextStation?.name}</p>
            <span className="mt-3 flex h-10 items-center justify-center rounded-lg bg-navy text-[14px] font-medium text-white">
              {next.status === 'in_progress' ? 'Open task' : 'Go to task'}
            </span>
          </Link>
        )}
        <div className="mb-2">
          <Segmented touch label="Task list" value={tab} onChange={setTab}
            options={[{ value: 'todo', label: 'To do', count: open.length }, { value: 'done', label: 'Completed' }]} />
        </div>
        {list.length === 0 ? (
          <EmptyState {...(tab === 'todo' ? { illustration: `${import.meta.env.BASE_URL ?? './'}illustrations/all-done.svg`.replace('//illustrations', '/illustrations') } : { icon: <IconClipboard /> })} title={tab === 'todo' ? 'You’re all done' : 'No completed tasks yet'}
            body={tab === 'todo' ? 'New assignments from your supervisor will appear here.' : undefined} />
        ) : (
          <ul className="flex flex-col gap-2">
            {list.map((w) => {
              const st = stations.find((x) => x.id === w.stationId);
              const late = isOpenWorkOrder(w) && w.dueAt && new Date(w.dueAt).getTime() < now;
              const cl = w.checklist;
              return (
                <li key={w.id}>
                  <Link to={`/field/${w.id}`} className={clsx('flex items-center gap-3 rounded-xl bg-surface p-3.5 shadow-[var(--shadow-card)] active:bg-sunken')}>
                    {/* Same card as the console's work-order list: title and status; ID and station; priority and due. */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-[15px] font-semibold text-ink">{w.title}</p>
                          <p className="flex items-center gap-1.5 truncate text-[12.5px] text-ink-3"><span className="font-mono">{w.id}</span> · {st?.name}</p>
                        </div>
                        {w.status !== 'completed' && <WorkOrderStatusBadge status={w.status} />}
                      </div>
                      <div className="mt-2 flex items-center gap-3 text-[13px] text-ink-2">
                        <PriorityBadge priority={w.priority} tip={false} />
                        {cl && w.status !== 'completed' && <span className="text-ink-3">{cl.filter((c) => c.done).length}/{cl.length} steps</span>}
                        <span className={clsx('ml-auto shrink-0', late ? 'font-medium text-critical' : 'text-ink-3')}>
                          {w.status === 'completed' && w.completedAt ? `Done ${fmtRelative(w.completedAt, now)}`
                            : w.dueAt ? `${late ? 'Overdue · ' : 'Due '}${fmtRelative(w.dueAt, now)}` : 'No due date'}
                        </span>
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
      <span className={clsx('flex size-7 items-center justify-center rounded-lg', warn ? 'bg-critical-fill/20 text-critical-fill' : 'bg-white/10 text-white/75')}>{icon}</span>
      <span className="text-[13px] text-white/70">{label}</span>
      <span className={clsx('tabular ml-auto text-[18px] font-semibold', warn ? 'text-critical-fill' : 'text-white')}>{value}</span>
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

function TaskDetail({ id, actor }: { id: string; actor: string }) {
  const fromMap = useRoute().params.get('from') === 'map';
  const wo = useOps((s) => s.workOrders.find((w) => w.id === id));
  const alert = useOps((s) => s.alerts.find((a) => a.id === wo?.alertId));
  const st = useStationView(wo?.stationId);
  const now = useNow();
  if (!wo || !st) return <EmptyState illustration={`${import.meta.env.BASE_URL ?? './'}illustrations/empty-box.svg`.replace('//illustrations', '/illustrations')} title="Task not found" action={<Link to="/field" className="font-medium text-brand-strong">Back to my tasks</Link>} />;
  const maps = `https://www.google.com/maps/search/?api=1&query=${st.lat},${st.lng}`;
  const checklist = wo.checklist ?? defaultChecklist(alert?.type);
  const left = checklist.filter((c) => !c.done).length;
  const active = wo.status === 'in_progress';
  const closed = wo.status === 'completed' || wo.status === 'cancelled';

  return (
    <>
      <header className="sticky top-0 z-10 flex items-center gap-2 border-b border-line bg-surface/95 px-2 py-2 backdrop-blur">
        <Link to={fromMap ? '/field/map' : '/field'} className="inline-flex h-11 items-center gap-1 rounded-lg pl-1 pr-3 text-[14px] font-medium text-navy active:bg-canvas"><IconChevronLeft size={20} />{fromMap ? 'Map' : 'Tasks'}</Link>
        <span className="ml-auto pr-2 font-mono text-[12px] text-ink-3">{wo.id}</span>
      </header>
      <main className="flex flex-1 flex-col gap-3 px-3 py-3">
        <section className="rounded-xl bg-surface p-4 shadow-[var(--shadow-card)]">
          <div className="flex items-center gap-2"><WorkOrderStatusBadge status={wo.status} /><PriorityBadge priority={wo.priority} tip={false} /></div>
          <h1 className="mt-2 text-[19px] font-semibold leading-tight tracking-[-0.015em]">{wo.title}</h1>
          {wo.dueAt && !closed && <p className="mt-1 text-[13px] text-ink-3">Due {fmtDateTime(wo.dueAt)} · {fmtRelative(wo.dueAt, now)}</p>}
          {alert && (
            <div className="mt-3 flex items-start gap-2.5 rounded-lg bg-canvas px-3 py-2.5 text-[13px]">
              <SeverityBadge severity={alert.severity} tip={false} />
              <div className="min-w-0"><p className="font-medium text-ink">{ALERT_LABEL[alert.type]}</p><p className="text-ink-2">{alert.reason}</p></div>
            </div>
          )}
          {(wo.notes.length > 0 || !closed) && (
            <div className="mt-3">
              <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-3">Notes</p>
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
        </section>

        <section className="rounded-xl bg-surface p-4 shadow-[var(--shadow-card)]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[15px] font-semibold">{st.name}</p>
              <p className="text-[13px] text-ink-3">{st.id} · {st.area === st.district ? st.district : `${st.area}, ${st.district}`}</p>
            </div>
            <StatusBadge status={st.status} tip={false} />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-[13px]">
            <div className="rounded-lg bg-canvas px-3 py-2"><span className="flex items-center gap-1 text-[12px] text-ink-3"><IconDroplet size={13} />Bait</span><span className="tabular text-[17px] font-semibold">{st.baitPct}%</span></div>
            <div className="rounded-lg bg-canvas px-3 py-2"><span className="flex items-center gap-1 text-[12px] text-ink-3"><IconBattery size={13} />Battery</span><span className="tabular text-[17px] font-semibold">{st.batteryPct}%</span></div>
          </div>
          {/* Navigate, or pass the location on (a colleague, a contractor, the building manager). */}
          <div className="mt-3 flex gap-2">
            <a href={maps} target="_blank" rel="noreferrer" className="flex h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-line-strong text-[14px] font-medium text-ink active:bg-sunken">
              <IconPin size={16} />Navigate in Maps
            </a>
            <button type="button" onClick={() => shareLocation(st.name, st.id, maps)}
              className="flex h-11 items-center justify-center gap-2 rounded-lg border border-line-strong px-4 text-[14px] font-medium text-ink active:bg-sunken">
              <IconShare size={16} />Share
            </button>
          </div>
        </section>

        {/* Checklist */}
        <section className="rounded-xl bg-surface p-4 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between">
            <p className="text-[15px] font-semibold">Checklist</p>
            <span className={clsx('tabular text-[12.5px] font-medium', left === 0 ? 'text-navy' : 'text-ink-3')}>{checklist.length - left}/{checklist.length}</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sunken" aria-hidden="true">
            <div className="h-full rounded-full bg-navy transition-[width]" style={{ width: `${((checklist.length - left) / checklist.length) * 100}%` }} />
          </div>
          {!active && !closed && <p className="mt-3 text-[13px] text-ink-3">Start work to tick off steps on site.</p>}
          <ul className="mt-2 flex flex-col">
            {checklist.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  disabled={!active}
                  aria-pressed={c.done}
                  onClick={() => actions.toggleChecklistItem(wo.id, c.id, actor)}
                  className={clsx('flex min-h-12 w-full items-center gap-3 rounded-lg px-1 py-2 text-left text-[14.5px]', active && 'active:bg-sunken', !active && !c.done && 'text-ink-3')}
                >
                  <span className={clsx('flex size-6 shrink-0 items-center justify-center rounded-md border-2 transition-colors',
                    c.done ? 'border-navy bg-navy text-white' : 'border-line-strong bg-surface')}>
                    {c.done && <IconCheck size={14} strokeWidth={2.5} />}
                  </span>
                  <span className={clsx('flex-1', c.done && 'text-ink-2')}>{c.label}</span>
                  {c.done && c.doneAt && <span className="tabular text-[11.5px] text-ink-4">{fmtTime(c.doneAt)}</span>}
                </button>
              </li>
            ))}
          </ul>
        </section>

        <PhotoSection wo={wo} actor={actor} editable={active} />

        {!closed ? (
          <section className="sticky bottom-0 -mx-3 border-t border-line bg-surface/95 px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
            <WorkOrderActions key={wo.id} wo={wo} actor={actor} compact
              completeBlocker={left > 0 ? `Finish the checklist first (${left} step${left > 1 ? 's' : ''} left).` : null} />
          </section>
        ) : (
          <section className="rounded-xl bg-healthy-soft p-4 text-[13.5px] text-healthy">
            <p className="font-semibold">Completed {wo.completedAt && fmtRelative(wo.completedAt, now)}</p>
            {wo.notes.at(-1) && <p className="mt-1 text-ink-2">{wo.notes.at(-1)!.text}</p>}
          </section>
        )}
      </main>
    </>
  );
}

/** Native share sheet on phones; elsewhere the link is copied. */
async function shareLocation(name: string, id: string, url: string) {
  const text = `${name} (${id})`;
  try {
    if (navigator.share) { await navigator.share({ title: name, text, url }); return; }
    await navigator.clipboard.writeText(`${text}: ${url}`);
    toast('Location link copied');
  } catch (e) {
    if ((e as Error).name !== 'AbortError') toast('Couldn’t share the location', { tone: 'error' });
  }
}

function NoteComposer({ woId, actor }: { woId: string; actor: string }) {
  const [text, setText] = useState('');
  const send = () => { if (actions.addNote(woId, text, actor).ok) { setText(''); toast('Note sent to your supervisor'); } };
  return (
    <form className="mt-3 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <textarea aria-label="Note for your supervisor" rows={1} value={text} onChange={(e) => setText(e.target.value)}
        placeholder="Add a note for your supervisor"
        className="min-h-11 flex-1 resize-none rounded-xl border border-line-strong bg-surface px-3 py-2.5 text-[15px] text-ink placeholder:text-ink-4 focus:border-navy focus:outline-none" />
      <button type="submit" disabled={!text.trim()} aria-label="Send note"
        className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-navy text-white disabled:bg-sunken disabled:text-ink-4">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" /></svg>
      </button>
    </form>
  );
}

function PhotoSection({ wo, actor, editable }: { wo: WorkOrder; actor: string; editable: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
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
      if (!r.ok) toast(r.error, { tone: 'error' });
    } catch (err) {
      toast((err as Error).message, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-xl bg-surface p-4 shadow-[var(--shadow-card)]">
      <div className="flex items-center justify-between">
        <p className="text-[15px] font-semibold">Photos</p>
        <span className="text-[12.5px] text-ink-3">{photos.length}/3</span>
      </div>
      {editable && <p className="mt-0.5 text-[12.5px] text-ink-3">Add a photo of the station after the work, as evidence.</p>}
      <div className="mt-3 grid grid-cols-3 gap-2">
        {photos.map((p) => (
          <figure key={p.id} className="relative aspect-square overflow-hidden rounded-lg bg-sunken">
            <img src={p.dataUrl} alt={`Photo taken ${fmtTime(p.at)}`} className="size-full object-cover" />
            {editable && (
              <button type="button" aria-label="Remove photo" onClick={() => actions.removePhoto(wo.id, p.id)}
                className="absolute right-1 top-1 flex size-7 items-center justify-center rounded-full bg-navy/80 text-white"><IconX size={14} /></button>
            )}
          </figure>
        ))}
        {editable && photos.length < 3 && (
          <button type="button" onClick={() => input.current?.click()} disabled={busy}
            className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-line-strong bg-canvas text-[12.5px] font-medium text-navy active:bg-sunken">
            {/* The usual pattern: a camera with a plus, then the label. Camera = take a photo (the console shows attached photos as images). */}
            {!busy && <span className="relative"><IconCamera size={24} className="text-navy" /><span className="absolute -right-1.5 -top-1 flex size-3.5 items-center justify-center rounded-full bg-navy text-white"><IconPlus size={10} strokeWidth={3} /></span></span>}
            {busy ? 'Adding…' : 'Add photo'}
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} onChange={onFile} />
    </section>
  );
}
