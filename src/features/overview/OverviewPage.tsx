import { Checkbox } from '../../ui/Checkbox';
import clsx from 'clsx';
import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '../../app/AppShell';
import { ALERT_LABEL } from '../../domain/labels';
import { STATUS_ORDER, isOpenWorkOrder } from '../../domain/rules';
import { DISTRICTS, type District, type StationStatus } from '../../domain/types';
import { Link, navigate, useRoute } from '../../lib/router';
import { fmtRelative } from '../../lib/time';
import { lazy, Suspense } from 'react';
const MapView = lazy(() => import('../../map/MapView').then((m) => ({ default: m.MapView })));
import { useVmm } from '../../data/vmm';
import { useOps } from '../../state/ops';
import { useAttentionQueue, useNow, useStationViews } from '../../state/selectors';
import { IconAlert, IconChevronRight, IconClipboard, IconClock, IconDatabase, IconStation } from '../../ui/icons';
import { BackBar, Button, EmptyState, CountPill, SectionTitle, Segmented, Select, SeverityBadge, SourceTag, STATUS_META, StatusGlyph, WO_STATUS_META } from '../../ui/primitives';
import { StationDetail } from '../stations/StationDetail';
import { CreateInterventionDialog, type CreateTarget } from '../interventions/CreateInterventionDialog';

/** An alert with no work order after this long gets flagged in the queue. */
const STALE_HOURS = 24;

const SEV_STRIPE = {
  critical: 'before:bg-critical',
  high: 'before:bg-critical-fill',
  medium: 'before:bg-attention-fill',
  low: 'before:bg-line-strong',
} as const;

export function OverviewPage() {
  const { params } = useRoute();
  const selected = params.get('station') ?? undefined;
  const views = useStationViews();
  const queue = useAttentionQueue();
  const wos = useOps((s) => s.workOrders);
  const now = useNow();
  const [district, setDistrict] = useState<'all' | District>('all');
  const [statuses, setStatuses] = useState<Set<StationStatus>>(new Set());
  const [queueScrolled, setQueueScrolled] = useState(false);
  const [showRecords, setShowRecords] = useState(true);
  // Phones and small tablets show one pane at a time; the attention queue first, since it is what you act on.
  const [pane, setPane] = useState<'list' | 'map'>('list');
  useEffect(() => { if (pane === 'map') requestAnimationFrame(() => window.dispatchEvent(new Event('resize'))); }, [pane]);
  // Phones: the map is created the first time its tab opens. Created inside a hidden pane it had no size, and
  // MapLibre never drew it (a blank map). Wider screens show it from the start.
  const [mapShown, setMapShown] = useState(() => pane === 'map' || window.matchMedia('(min-width: 768px)').matches);
  useEffect(() => { if (pane === 'map') setMapShown(true); }, [pane]);
  const [create, setCreate] = useState<CreateTarget | null>(null);
  // The legend covers part of the map: folded by default on smaller screens.
  const [legendOpen, setLegendOpen] = useState(() => typeof window === 'undefined' || window.matchMedia('(min-width: 1024px)').matches);
  const vmm = useVmm();
  const records = vmm.state === 'ready' ? vmm.data.antwerp : [];

  const inDistrict = (b: District) => district === 'all' || b === district;
  const visible = useMemo(
    () => views.filter((s) => inDistrict(s.district) && (statuses.size === 0 || statuses.has(s.status))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [views, district, statuses],
  );
  const visibleIds = new Set(visible.map((v) => v.id));
  const scopedQueue = queue.filter((q) => visibleIds.has(q.station.id));

  const counts = useMemo(() => {
    const c: Record<StationStatus, number> = { offline: 0, critical: 0, attention: 0, healthy: 0 };
    views.filter((s) => inDistrict(s.district)).forEach((s) => c[s.status]++);
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [views, district]);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const scopedWos = wos.filter((w) => isOpenWorkOrder(w) && visibleIds.has(w.stationId));
  const unassigned = scopedWos.filter((w) => !w.assignedTo).length;
  const onHold = scopedWos.filter((w) => w.hold).length;
  const toReview = scopedWos.filter((w) => w.review).length;
  const overdue = scopedWos.filter((w) => w.dueAt && new Date(w.dueAt).getTime() < now).length;
  const untriaged = scopedQueue.filter((q) => !q.workOrder).length;

  const select = (id?: string) => navigate(id ? `/overview?station=${id}` : '/overview');

  // Move through the queue without closing the station panel: buttons, or J / K.
  const queueStations = [...new Set(scopedQueue.map((q) => q.station.id))];
  const pos = selected ? queueStations.indexOf(selected) : -1;
  const step = (d: 1 | -1) => {
    if (!queueStations.length) return;
    const i = pos < 0 ? 0 : (pos + d + queueStations.length) % queueStations.length;
    select(queueStations[i]);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || t.closest('input, textarea, select, [contenteditable="true"], dialog')) return;
      if (e.key === 'Escape' && selected) select();
      if (e.key === 'j') step(1);
      if (e.key === 'k') step(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const toggle = (s: StationStatus) => setStatuses((p) => { const n = new Set(p); n.has(s) ? n.delete(s) : n.add(s); return n; });

  return (
    <>
      <PageHeader
        title="Overview"
        meta="City of Antwerp · times in Antwerp local time"
        actions={
          <Select aria-label="District" value={district} onChange={(e) => setDistrict(e.target.value as 'all' | District)} className="h-8 w-[170px]">
            <option value="all">All districts</option>
            {DISTRICTS.map((d) => <option key={d} value={d}>{d}</option>)}
          </Select>
        }
      />

      {/* KPI strip — every number names its source */}
      <div className="grid shrink-0 grid-cols-2 gap-2 border-b border-line bg-canvas p-2 sm:gap-3 sm:p-3 xl:grid-cols-4">
        <Kpi to="/stations" icon={<IconStation size={17} />} accent="teal" label="Stations" source="simulated" value={total} detail={
          <div className="mt-2.5 flex h-1.5 gap-[2px] overflow-hidden rounded-full" aria-hidden="true">
            {STATUS_ORDER.slice().reverse().map((s) => <span key={s} style={{ width: `${(counts[s] / Math.max(1, total)) * 100}%`, background: STATUS_META[s].hex }} />)}
          </div>
        } foot={`${counts.healthy} healthy · ${counts.attention + counts.critical} need attention · ${counts.offline} offline`} />
        <Kpi to="/interventions?tab=dispatch" icon={<IconAlert size={17} />} accent="amber" label="Open alerts" source="simulated" value={scopedQueue.length} tone={untriaged ? 'warn' : undefined}
          foot={untriaged ? `${untriaged} without a work order` : 'All alerts have a work order'} />
        <Kpi to="/interventions?tab=open" icon={<IconClipboard size={17} />} accent="navy" label="Open work orders" source="derived" value={scopedWos.length}
          foot={[toReview && `${toReview} to review`, unassigned && `${unassigned} unassigned`, overdue && `${overdue} overdue`, onHold && `${onHold} on hold`].filter(Boolean).join(' · ') || 'All assigned and on time'} tone={overdue ? 'warn' : undefined} />
        <Kpi to="/analytics" icon={<IconDatabase size={17} />} accent="mint" label="Public records" source="official" value={vmm.state === 'ready' ? records.length : null}
          foot={vmm.state === 'ready'
            ? <>{district === 'all' ? '' : 'Citywide · '}{records[0]?.date.slice(0, 4)}–{records.at(-1)?.date.slice(0, 4)}{district === 'all' ? ' · mostly watercourses' : ''}</>
            : <span className="inline-flex items-center gap-1"><IconDatabase size={12} />{vmm.state === 'loading' ? 'Loading VMM snapshot…' : 'Couldn’t load VMM snapshot'}</span>} />
      </div>

      {/* Phones: the same view switch as everywhere else (Segmented), with the queue count as a pill. */}
      <div className="shrink-0 border-b border-line bg-surface p-2 md:hidden [&>*]:flex [&>*]:w-full [&_button]:flex-1">
        <Segmented touch label="View" value={pane} onChange={setPane}
          options={[{ value: 'list', label: 'Needs attention', count: scopedQueue.length }, { value: 'map', label: 'Map' }]} />
      </div>

      <div className="flex flex-1 flex-col lg:min-h-0 lg:flex-row">
        <div className={clsx('relative h-[calc(100dvh-280px)] min-h-[380px] min-w-0 shrink-0 md:block md:h-[440px] lg:h-auto lg:min-h-0 lg:flex-1 lg:shrink', pane === 'map' ? 'block' : 'hidden')}>
          <label className="sr-only focus-within:not-sr-only focus-within:absolute focus-within:left-3 focus-within:top-3 focus-within:z-20 focus-within:flex focus-within:flex-col focus-within:gap-1 focus-within:rounded-xl focus-within:bg-surface focus-within:p-2.5 focus-within:text-[12px] focus-within:font-medium focus-within:shadow-[var(--shadow-pop)]">
            Go to a station on the map
            <Select aria-label="Go to a station on the map" className="h-8 w-[340px]" value={selected ?? ''} onChange={(e) => select(e.target.value || undefined)}>
              <option value="">Choose a station ({visible.length})</option>
              {[...visible].sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || a.name.localeCompare(b.name)).map((v) => (
                <option key={v.id} value={v.id}>{STATUS_META[v.status].label}: {v.name} ({v.id})</option>
              ))}
            </Select>
          </label>
          {mapShown && <Suspense fallback={<div className="h-full w-full animate-pulse bg-sunken" aria-busy="true" aria-label="Loading map" />}><MapView stations={visible} records={showRecords ? records : []} selectedId={selected} onSelect={select} fitKey={`${district}|${[...statuses].sort().join(',')}`} /></Suspense>}
          {/* Legend + status filter in one control */}
          <div className="absolute left-3 top-3 max-w-[calc(100%-64px)] rounded-xl bg-surface/95 sm:bottom-3 sm:top-auto p-2.5 shadow-[var(--shadow-pop)] backdrop-blur" role="group" aria-label="Station status legend and filter">
            <div className={clsx('flex items-center justify-between gap-4 px-1', legendOpen && 'mb-1.5')}>
              <button className="-my-1 flex min-h-9 items-center gap-1.5 pr-2 text-[12px] font-semibold text-ink-2 sm:min-h-0 sm:text-[11.5px]" aria-expanded={legendOpen} onClick={() => setLegendOpen((v) => !v)}>
                <IconChevronRight className={clsx('transition-transform', legendOpen && 'rotate-90')} size={13} />
                Smart stations
              </button>
              <SourceTag source="simulated" />
            </div>
            {!legendOpen && statuses.size > 0 && (
              <div className="flex items-center gap-2 px-1 pt-1.5 text-[12px]">
                <span className="text-ink-2">Only {[...statuses].sort((x, y) => STATUS_ORDER.indexOf(x) - STATUS_ORDER.indexOf(y)).map((x) => STATUS_META[x].label.toLowerCase()).join(', ')}</span>
                <button className="ml-auto font-medium text-brand-strong hover:underline" onClick={() => setStatuses(new Set())}>Show all</button>
              </div>
            )}
            {legendOpen && <>
            <div className="flex flex-col">
              {STATUS_ORDER.map((s) => {
                const on = statuses.size === 0 || statuses.has(s);
                return (
                  <label key={s}
                    className={clsx('flex h-9 cursor-pointer items-center gap-2 rounded-md px-1.5 text-[13px] hover:bg-sunken sm:h-7 sm:text-[12.5px]', on ? 'text-ink' : 'text-ink-4')}>
                    {/* A checkbox per status makes it obvious the legend also filters the map. None ticked = all shown. */}
                    <Checkbox size={14} checked={statuses.has(s)} onChange={() => toggle(s)} aria-label={`Show only ${STATUS_META[s].label.toLowerCase()}`} />
                    <span className={on ? '' : 'opacity-40'}><StatusGlyph status={s} size={11} /></span>
                    {STATUS_META[s].label}
                    <span className="tabular ml-auto pl-4 text-ink-3">{counts[s]}</span>
                  </label>
                );
              })}
            </div>
            {statuses.size > 0 && (
              <button className="mt-1 w-full rounded-md px-1.5 py-1 text-left text-[12px] font-medium text-brand-strong hover:bg-brand-soft" onClick={() => setStatuses(new Set())}>Show all statuses</button>
            )}
            <div className="mt-2 border-t border-line pt-2">
              <label className="flex h-9 cursor-pointer items-center gap-2 rounded-md px-1.5 text-[13px] hover:bg-sunken sm:h-7 sm:text-[12.5px]">
                <Checkbox size={14} checked={showRecords} onChange={(e) => setShowRecords(e.target.checked)} />
                <svg width="11" height="11" viewBox="0 0 11 11" aria-hidden="true"><rect x="1.5" y="1.5" width="8" height="8" rx="1" fill="white" stroke="#0a2342" strokeWidth="2" /></svg>
                Public rat records
                <span className="tabular ml-auto pl-4 text-ink-3">{vmm.state === 'ready' ? records.length : '…'}</span>
              </label>
              <div className="flex items-center justify-between gap-3 px-1.5 pt-0.5">
                <span className="text-[11px] text-ink-3">Trapper records, not rat counts</span>
                <SourceTag source="official" />
              </div>
            </div>
            <div className="mt-2 flex items-center gap-2 border-t border-line px-1.5 pt-2 text-[12.5px]">
              <svg width="14" height="11" viewBox="0 0 14 11" aria-hidden="true"><rect x="1" y="1" width="12" height="9" rx="1.5" fill="none" stroke="#087e8b" strokeWidth="1.75" /></svg>
              City of Antwerp: the area SRC covers
            </div>
            </>}
          </div>
        </div>

        <aside aria-label={selected ? 'Station details' : 'Attention queue'} className={clsx('flex-col border-line bg-surface lg:flex lg:w-[440px] lg:shrink-0 lg:border-l', selected ? 'fixed inset-0 z-40 flex lg:static lg:z-auto' : clsx('md:flex md:border-t lg:border-t-0', pane === 'list' ? 'flex' : 'hidden'))}>
          {selected ? (
            <>
              <BackBar label={pane === 'map' ? 'Map' : 'Needs attention'} onBack={() => select()}>
                {pos >= 0 && <>
                  <button type="button" aria-label="Previous alert" onClick={() => step(-1)} className="inline-flex size-10 items-center justify-center rounded-lg text-ink-2 active:bg-canvas">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
                  </button>
                  <span className="tabular text-[12.5px] text-ink-3">{pos + 1} / {queueStations.length}</span>
                  <button type="button" aria-label="Next alert" onClick={() => step(1)} className="inline-flex size-10 items-center justify-center rounded-lg text-ink-2 active:bg-canvas">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
                  </button>
                </>}
              </BackBar>
              {pos >= 0 && (
                <nav aria-label="Move through the attention queue" className="hidden lg:flex items-center justify-between gap-2 border-b border-line bg-surface px-3 py-1.5 text-[12.5px]">
                  <Button size="sm" variant="ghost" onClick={() => step(-1)} aria-keyshortcuts="k">‹ Previous</Button>
                  <span className="tabular text-ink-3">Alert {pos + 1} of {queueStations.length}<span className="hidden lg:inline"> · <kbd className="font-sans">J</kbd>/<kbd className="font-sans">K</kbd></span></span>
                  <Button size="sm" variant="ghost" onClick={() => step(1)} aria-keyshortcuts="j">Next ›</Button>
                </nav>
              )}
              <div className="min-h-0 flex-1"><StationDetail stationId={selected} onClose={() => select()} /></div>
            </>
          ) : (
            <>
              {/* The header lifts with a soft shadow only once the list scrolls under it. */}
              <div className={clsx('relative z-10 border-b border-line bg-surface px-5 py-3.5 transition-shadow duration-200 lg:block', queueScrolled && 'shadow-[0_6px_12px_-6px_rgba(10,35,66,0.16)]', 'hidden md:block')}>
                <SectionTitle level={2}>
                  <span className="inline-flex items-center gap-2">Needs attention
                    <CountPill n={scopedQueue.length} aria-label={`${scopedQueue.length} open`} />
                  </span>
                </SectionTitle>
                <p className="mt-1 text-[12px] text-ink-3">Without a work order first, then by severity and age.</p>
              </div>
              <div className="scrollbar-thin lg:flex-1 lg:overflow-y-auto lg:overscroll-contain" onScroll={(e) => setQueueScrolled(e.currentTarget.scrollTop > 0)}>
                {scopedQueue.length === 0 ? (
                  <EmptyState illustration={`${import.meta.env.BASE_URL ?? './'}illustrations/happy-rat.svg`.replace('//illustrations', '/illustrations')} title="All clear" body="No stations need your attention right now." />
                ) : (
                  <ul className="divide-y divide-line">
                    {scopedQueue.map(({ alert, station, workOrder }) => {
                      const stale = !workOrder && now - new Date(alert.createdAt).getTime() > STALE_HOURS * 3_600_000;
                      return (
                        <li key={alert.id} className={clsx('relative transition-colors hover:bg-canvas', 'before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-full', SEV_STRIPE[alert.severity])}>
                          <button onClick={() => select(station.id)} className="flex w-full items-start gap-3 py-3 pl-5 pr-5 text-left">
                            <span className="mt-1"><StatusGlyph status={station.status} size={11} /></span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-2">
                                <span className="truncate text-[13.5px] font-medium">{ALERT_LABEL[alert.type]}</span>
                                <SeverityBadge severity={alert.severity} tip={false} />
                              </span>
                              <span className="block truncate text-[12.5px] text-ink-2">{station.name} · <span className="font-mono text-[11.5px] text-ink-3">{station.id}</span></span>
                              <span className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-ink-3">
                                {fmtRelative(alert.createdAt, now)}
                                {/* One badge per row (severity). The state line is plain text; only the overdue warning gets an icon (clock). */}
                                {workOrder ? <span className="text-ink-2">Work order {WO_STATUS_META[workOrder.status].label.toLowerCase()}</span>
                                  : stale ? // A warning about the wait, not a category: coloured text with a clock, so it never reads as a second severity badge.
                                    <span className="inline-flex items-center gap-1 font-medium text-attention"><IconClock size={13} />Over {STALE_HOURS} h, no work order</span>
                                  : <span>No work order</span>}
                              </span>
                            </span>
                            <IconChevronRight className="mt-1 text-ink-4" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </>
          )}
        </aside>
      </div>
      <CreateInterventionDialog target={create} onClose={() => setCreate(null)} />
    </>
  );
}

// Proposal A: every icon tile uses the soft tint of its hue with the dark tone of the same hue.
const ACCENT = {
  teal: 'bg-teal-soft text-[#06606a]',
  amber: 'bg-attention-soft text-attention',
  navy: 'bg-[#e4e9f0] text-navy',
  mint: 'bg-[#e3f9ea] text-[#1f6b3f]',
} as const;

function Kpi({ label, value, foot, source, detail, tone, icon, accent, to }: {
  to: string; label: string; value: number | null; foot: React.ReactNode; source: 'simulated' | 'official' | 'derived';
  detail?: React.ReactNode; tone?: 'warn'; icon: React.ReactNode; accent: keyof typeof ACCENT;
}) {
  return (
    <Link to={to} className="group relative flex min-w-0 flex-col rounded-xl bg-surface px-3 py-3 shadow-[var(--shadow-card)] outline-offset-2 ring-1 ring-transparent transition-[box-shadow,background-color] hover:bg-[#fbfcfd] hover:ring-brand/25 sm:px-4 sm:py-3.5">
      <div className="flex items-start gap-3">
        {/* Phones: the icon tile sits in the top-right corner; wider screens keep it beside the label. */}
        <span className={clsx('absolute right-3 top-3 flex size-7 shrink-0 items-center justify-center rounded-lg sm:static sm:size-9', ACCENT[accent])}>{icon}</span>
        <div className="min-w-0 flex-1">
          {/* Hover: a soft teal edge and an arrow say "this opens", without lifting the card. */}
          <span className="flex items-center gap-1 pr-8 text-[12.5px] font-medium text-ink-2 sm:pr-0">
            <span className="truncate">{label}</span>
            <IconChevronRight size={13} className="shrink-0 -translate-x-1 text-brand opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100" />
          </span>
          {/* Source sits beside the number, so the title never has to share its line and wrap. */}
          <div className="flex items-center justify-between gap-2">
            <span className={clsx('tabular text-[22px] sm:text-[26px] font-semibold leading-tight tracking-[-0.02em] text-navy', value === null && 'text-ink-4', tone === 'warn' && '!text-attention')}>
              {value === null ? '—' : value}
            </span>
            <span className="hidden sm:inline"><SourceTag source={source} tip={false} /></span>
          </div>
        </div>
      </div>
      {/* Wider screens: the bar and context line start under the label, not under the icon, so the card reads as one column. */}
      <div className="sm:pl-12">
        {/* Cards without a bar keep its space on wider screens, so every card's context line starts at the same height. */}
        {detail ?? <div aria-hidden="true" className="hidden h-1.5 sm:mt-2.5 sm:block" />}
        <div className="mt-1.5 text-pretty text-[12px] leading-snug text-ink-3">{foot}</div>
      </div>
      {/* Phones: the source tag moves under the context line, where the narrow card has room for it. */}
      <div className="mt-auto pt-2 sm:hidden"><SourceTag source={source} tip={false} /></div>
    </Link>
  );
}
