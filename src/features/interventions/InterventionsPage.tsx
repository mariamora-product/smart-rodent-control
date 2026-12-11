import clsx from 'clsx';
import { Tooltip } from '../../ui/Tooltip';
import { HELP } from '../../ui/help';
import { useEffect, useMemo, useState } from 'react';
import type { Severity } from '../../domain/types';
const SEVERITY_LABEL: Record<Severity, string> = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' };
import { PageHeader } from '../../app/AppShell';
import { ALERT_LABEL } from '../../domain/labels';
import { isOpenWorkOrder } from '../../domain/rules';
import type { Priority, WorkOrder, WorkOrderStatus } from '../../domain/types';
import { FilterMenu } from '../../ui/FilterMenu';
import { Link, navigate, useRoute } from '../../lib/router';
import { fmtDateTime, fmtRelative, fmtTime } from '../../lib/time';
import { actions, undoPoint, DEPOT, BLOCK_LABEL, holdLabel, REVIEW_LABEL, partsSummary, pendingParts, useOps } from '../../state/ops';
import { useAttentionQueue, useNow } from '../../state/selectors';
import { CreateInterventionDialog, type CreateTarget } from './CreateInterventionDialog';
import { LOCAL_TZ } from '../../lib/time';
import { IconClock, IconHeadset, IconImage, IconPin, IconSearch, IconWrench, IconX } from '../../ui/icons';
import {
  Avatar, BackBar, Button, buttonClass, Notice, Dialog, EmptyState, IconButton, Input, PriorityBadge, SectionTitle, Segmented, SeverityBadge, SourceTag, StatusBadge, Textarea, WO_STATUS_META, WorkOrderStatusBadge,
} from '../../ui/primitives';
import { useStationView } from '../../state/selectors';
import { WorkOrderActions } from './WorkOrderActions';
import { TickBox } from '../../ui/Checkbox';
import { toast } from '../../ui/toast';

type View = 'dispatch' | 'orders';
const STATUS_ORDER_WO: WorkOrderStatus[] = ['new', 'assigned', 'in_progress', 'completed', 'cancelled'];
const OPEN_STATUSES: WorkOrderStatus[] = ['new', 'assigned', 'in_progress'];
const dayKey = (t: string | number) => new Intl.DateTimeFormat('en-CA', { timeZone: LOCAL_TZ }).format(new Date(t));
const PRI_RANK: Record<Priority, number> = { urgent: 0, high: 1, normal: 2, low: 3 };

export function InterventionsPage() {
  const { segments, params } = useRoute();
  const selected = segments[1];
  const wos = useOps((s) => s.workOrders);
  const stations = useOps((s) => s.stations);
  const operators = useOps((s) => s.operators);
  const now = useNow();
  const queue = useAttentionQueue();
  const allToDispatch = useMemo(() => queue.filter((x) => !x.workOrder), [queue]);
  // Two views in pipeline order: alerts that still need a work order (the supervisor's first job, so the default),
  // then the work orders being tracked. A work-order link or ?tab=orders/open opens the second.
  const [view, setView] = useState<View>(() => (selected || ['orders', 'open'].includes(params.get('tab') ?? '') ? 'orders' : 'dispatch'));
  // Opening a work order (from a toast, the map or a link) shows it next to the work-order list.
  useEffect(() => { if (selected) setView('orders'); }, [selected]);
  const [q, setQ] = useState('');
  const [statuses, setStatuses] = useState<Set<string>>(() => new Set(OPEN_STATUSES));
  const [who, setWho] = useState<Set<string>>(() => new Set());
  const [due, setDue] = useState<Set<string>>(() => new Set());
  // Needs dispatch gets the same toolbar shape (filter row + search) as Work orders, so switching views never moves the list.
  const [sev, setSev] = useState<Set<string>>(() => new Set());
  const toDispatch = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return allToDispatch.filter(({ alert, station }) =>
      (sev.size === 0 || sev.has(alert.severity)) &&
      (!needle || [station.name, station.id, ALERT_LABEL[alert.type], alert.reason].some((t) => t.toLowerCase().includes(needle))));
  }, [allToDispatch, sev, q]);
  const resetFilters = () => { setStatuses(new Set(OPEN_STATUSES)); setWho(new Set()); setDue(new Set()); };
  const onlyOpen = statuses.size > 0 && [...statuses].every((x) => (OPEN_STATUSES as string[]).includes(x));
  const [create, setCreate] = useState<CreateTarget | null>(null);

  // Open load per operator, so the supervisor sees who has room before assigning.
  const load = useMemo(() => operators.map((o) => {
    const mine = wos.filter((w) => w.assignedTo === o.id && isOpenWorkOrder(w));
    return { op: o, open: mine.length, overdue: mine.filter((w) => w.dueAt && new Date(w.dueAt).getTime() < now).length };
  }), [operators, wos, now]);
  const unassigned = useMemo(() => wos.filter((w) => !w.assignedTo && isOpenWorkOrder(w)).length, [wos]);

  const counts = useMemo(() => ({
    dispatch: allToDispatch.length,
    open: wos.filter(isOpenWorkOrder).length,
    byStatus: Object.fromEntries(STATUS_ORDER_WO.map((st) => [st, wos.filter((w) => w.status === st).length])) as Record<WorkOrderStatus, number>,
    overdue: wos.filter((w) => isOpenWorkOrder(w) && !!w.dueAt && Date.parse(w.dueAt) < now).length,
    today: wos.filter((w) => isOpenWorkOrder(w) && !!w.dueAt && dayKey(w.dueAt) === dayKey(now)).length,
  }), [wos, toDispatch, now]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const stName = (id: string) => stations.find((s) => s.id === id)?.name ?? '';
    return wos
      .filter((w) => statuses.size === 0 || statuses.has(w.status))
      .filter((w) => who.size === 0 || who.has(w.assignedTo ?? 'unassigned'))
      .filter((w) => due.size === 0 || (isOpenWorkOrder(w) && !!w.dueAt && ((due.has('overdue') && Date.parse(w.dueAt) < now) || (due.has('today') && dayKey(w.dueAt) === dayKey(now)))))
      .filter((w) => !needle || `${w.id} ${w.title} ${w.stationId} ${stName(w.stationId)}`.toLowerCase().includes(needle))
      .sort((a, b) =>
        onlyOpen
          ? +!!b.review - +!!a.review || PRI_RANK[a.priority] - PRI_RANK[b.priority] || (a.dueAt ?? '9').localeCompare(b.dueAt ?? '9')
          : (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt));
  }, [wos, stations, statuses, who, q, due, now, onlyOpen]);

  const op = (id?: string) => operators.find((o) => o.id === id);

  return (
    <>
      <PageHeader title="Interventions" meta={`${counts.dispatch} alerts to dispatch · ${counts.open} open work orders`} />
      <div className="flex min-h-0 flex-1">
        <div className="@container flex min-w-0 flex-1 flex-col">
          {/* Fixed toolbar height: switching views or filters never moves the table. */}
          <div className="flex min-h-[57px] flex-wrap items-center gap-2 @[36rem]:flex-nowrap border-b border-line bg-surface px-3 py-2.5 sm:px-5">
            <div className="w-full @[36rem]:w-auto @[36rem]:shrink-0 [&>*]:w-full @[36rem]:[&>*]:w-auto [&_button]:flex-1 [&_button]:whitespace-nowrap">
            <Segmented label="View" value={view} onChange={setView} options={[
              { value: 'dispatch', label: 'Needs dispatch', count: counts.dispatch },
              { value: 'orders', label: 'Work orders', count: counts.open },
            ]} />
            </div>
            {view === 'orders' && (() => {
              const statusSec = { id: 'status', title: 'Status', selected: statuses, onChange: setStatuses,
                options: STATUS_ORDER_WO.map((st) => ({ value: st, text: WO_STATUS_META[st].label, label: WO_STATUS_META[st].label, count: counts.byStatus[st] })) };
              const whoSec = { id: 'operator', title: 'Operator', selected: who, onChange: setWho,
                options: [
                  ...load.map(({ op: o, open, overdue }) => ({ value: o.id, text: o.name, label: o.name, count: `${open} open${overdue ? ` · ${overdue} late` : ''}` })),
                  ...(unassigned > 0 ? [{ value: 'unassigned', text: 'Unassigned', label: 'Unassigned', count: `${unassigned} open` }] : []),
                ] };
              const dueSec = { id: 'due', title: 'Due', selected: due, onChange: setDue,
                options: [
                  { value: 'overdue', text: 'Overdue', label: 'Overdue', count: counts.overdue },
                  { value: 'today', text: 'Due today', label: 'Due today', count: counts.today },
                ] };
              const statusDefault = onlyOpen && statuses.size === OPEN_STATUSES.length;
              const changed = (statusDefault ? 0 : 1) + (who.size ? 1 : 0) + (due.size ? 1 : 0);
              return (
              <>
              {/* Narrow panes: one combined Filters button; wide panes keep three named filters. The bar never wraps on tablet/desktop, so both views keep one row. */}
              <div className="flex w-full items-center gap-2 @[36rem]:contents">
                <div className="relative min-w-0 flex-1 @[36rem]:order-last @[36rem]:ml-auto @[36rem]:w-[240px] @[36rem]:min-w-[150px] @[36rem]:flex-initial">
                  <IconSearch className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-4" />
                  <Input aria-label="Search work orders" placeholder="Search WO, station" value={q} onChange={(e) => setQ(e.target.value)} className="h-10 pl-8 sm:h-8" />
                </div>
                <div className="shrink-0 @[62rem]:hidden">
                  <FilterMenu label="Filters" isDefault={changed === 0} summary={changed === 0 ? 'Open' : `${changed} set`}
                    resetLabel="Reset to open work" onReset={resetFilters} sections={[statusSec, whoSec, dueSec]} />
                </div>
              </div>
              <div className="hidden shrink-0 items-center gap-2 @[62rem]:flex">
                {/* One filter per dimension, each saying what it is set to. */}
                <FilterMenu label="Status" isDefault={statusDefault}
                  summary={statusDefault ? 'Open' : statuses.size === 0 || statuses.size === STATUS_ORDER_WO.length ? 'All' : statuses.size === 1 ? WO_STATUS_META[[...statuses][0] as WorkOrderStatus].label : `${statuses.size} selected`}
                  resetLabel="Reset to open" onReset={() => setStatuses(new Set(OPEN_STATUSES))} sections={[statusSec]} />
                <FilterMenu label="Operator" isDefault={who.size === 0}
                  summary={who.size === 0 ? 'Anyone' : who.size === 1 ? ([...who][0] === 'unassigned' ? 'Unassigned' : op([...who][0])?.name ?? '1 selected') : `${who.size} selected`}
                  resetLabel="Clear" onReset={() => setWho(new Set())} sections={[whoSec]} />
                <FilterMenu label="Due" isDefault={due.size === 0}
                  summary={due.size === 0 ? 'Any' : due.size === 2 ? 'Overdue, today' : due.has('overdue') ? 'Overdue' : 'Today'}
                  resetLabel="Clear" onReset={() => setDue(new Set())} sections={[dueSec]} />
              </div>
              </>
              );
            })()}
            {view === 'dispatch' && (
              <div className="flex w-full items-center gap-2 @[36rem]:contents">
                <div className="relative min-w-0 flex-1 @[36rem]:order-last @[36rem]:ml-auto @[36rem]:w-[240px] @[36rem]:min-w-[150px] @[36rem]:flex-initial">
                  <IconSearch className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-4" />
                  <Input aria-label="Search alerts" placeholder="Search alert, station" value={q} onChange={(e) => setQ(e.target.value)} className="h-10 pl-8 sm:h-8" />
                </div>
                <div className="shrink-0">
                  <FilterMenu label="Severity" isDefault={sev.size === 0}
                    summary={sev.size === 0 ? 'Any' : sev.size === 1 ? SEVERITY_LABEL[[...sev][0] as Severity] : `${sev.size} selected`}
                    resetLabel="Clear" onReset={() => setSev(new Set())} sections={[
                    { id: 'severity', title: 'Severity', selected: sev, onChange: setSev,
                      options: (['critical', 'high', 'medium', 'low'] as Severity[]).map((v) => ({ value: v, text: SEVERITY_LABEL[v], label: SEVERITY_LABEL[v], count: allToDispatch.filter((x) => x.alert.severity === v).length })) }]} />
                </div>
              </div>
            )}
          </div>
          <div className="scrollbar-thin min-h-0 flex-1 overflow-auto">
            {view === 'dispatch' ? (
              toDispatch.length === 0 ? (allToDispatch.length > 0
                ? <EmptyState illustration={`${import.meta.env.BASE_URL ?? './'}illustrations/no-results.svg`.replace('//illustrations', '/illustrations')} title="No alerts match" body="Try another severity or search."
                    action={<Button onClick={() => { setQ(''); setSev(new Set()); }}>Clear filters</Button>} />
                : <EmptyState illustration={`${import.meta.env.BASE_URL ?? './'}illustrations/on-the-road.svg`.replace('//illustrations', '/illustrations')} title="Nothing to dispatch" body="Every open alert has a work order." />
              ) : (
                <>
                <ul className="divide-y divide-line bg-surface @[40rem]:hidden" aria-label={`${toDispatch.length} alerts to dispatch`}>
                  {toDispatch.map(({ alert, station }) => (
                    <li key={alert.id} className="px-4 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          {/* Plain title on phones: "Show on map" below is the same link at touch size. */}
                          <p className="text-[14px] font-medium text-ink">{ALERT_LABEL[alert.type]}</p>
                          <div className="truncate text-[12px] text-ink-3">{station.name} · <span className="font-mono">{station.id}</span></div>
                          {/* Where it is: neighbourhood and district, so the supervisor can plan who goes. */}
                          <div className="mt-0.5 flex items-center gap-1 truncate text-[12px] text-ink-2"><IconPin size={13} className="shrink-0 text-ink-3" />{station.area === station.district ? station.district : `${station.area}, ${station.district}`}</div>
                        </div>
                        <SeverityBadge severity={alert.severity} />
                      </div>
                      <div className="mt-1 text-[12.5px] text-ink-2">{alert.reason} · {fmtRelative(alert.createdAt, now)}</div>
                      <div className="mt-2.5 flex gap-2">
                        <Link to={`/overview?station=${station.id}`} className={buttonClass('secondary', 'md', 'flex-1')}><IconPin size={15} />Show on map</Link>
                        <Button variant="primary" className="flex-1" onClick={() => setCreate({ stationId: station.id, alertId: alert.id })}>Create intervention</Button>
                      </div>
                    </li>
                  ))}
                </ul>
                <table className="hidden w-full min-w-[640px] table-fixed border-separate border-spacing-0 whitespace-nowrap text-left text-[13px] @[40rem]:table @[60rem]:min-w-[820px]">
                  {/* Fixed columns: long alert reasons and station names truncate instead of pushing the action off screen. */}
                  <colgroup><col /><col className="w-[34%]" /><col className="w-[104px]" /><col className="w-[96px]" /><col className="w-[184px]" /></colgroup>
                  <thead className="sticky top-0 z-10 bg-canvas text-[12px] text-ink-3 [&_th]:border-b [&_th]:border-line [&_th]:px-3 [&_th]:py-2 [&_th]:font-medium">
                    <tr><th className="!pl-5">Alert</th><th>Station</th><th>Severity</th><th>Raised</th><th className="!pr-5"><span className="sr-only">Actions</span></th></tr>
                  </thead>
                  <tbody>
                    {toDispatch.map(({ alert, station }) => (
                      <tr key={alert.id} className="bg-surface [&_td]:border-b [&_td]:border-line [&_td]:px-3 [&_td]:py-2.5">
                        <td className="!pl-5 truncate" title={alert.reason}>
                          <Link to={`/overview?station=${station.id}`} className="font-medium text-ink hover:underline">{ALERT_LABEL[alert.type]}</Link>
                          <div className="truncate text-[12px] text-ink-3">{alert.reason}</div>
                        </td>
                        <td className="truncate text-ink-2">{station.name}<div className="truncate text-[11.5px] text-ink-3"><span className="font-mono">{station.id}</span> · {station.area === station.district ? station.district : `${station.area}, ${station.district}`}</div></td>
                        <td><SeverityBadge severity={alert.severity} /></td>
                        <td className="text-ink-2">{fmtRelative(alert.createdAt, now)}</td>
                        <td className="!pr-5 text-right">
                          <span className="inline-flex gap-1">
                            <Tooltip interactive content={HELP.createFromAlert}><Button size="sm" onClick={() => setCreate({ stationId: station.id, alertId: alert.id })}>Create intervention</Button></Tooltip>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </>
              )
            ) : rows.length === 0 ? (
              <EmptyState
                {...(q || who.size || due.size || !onlyOpen
                  ? { illustration: `${import.meta.env.BASE_URL ?? './'}illustrations/no-results.svg`.replace('//illustrations', '/illustrations') }
                  : { illustration: `${import.meta.env.BASE_URL ?? './'}illustrations/station-done.svg`.replace('//illustrations', '/illustrations') })}
                title={q || who.size || due.size || !onlyOpen ? 'No work orders match' : 'No open work orders'}
                body={q || who.size || due.size || !onlyOpen ? 'Try another filter, or reset to open work.' : 'Create one from a station or an alert on the Overview.'}
                action={q || who.size || due.size || !onlyOpen
                  ? <Button onClick={() => { setQ(''); resetFilters(); }}>Reset to open work</Button>
                  : <Link to="/overview" className="text-[13px] font-medium text-brand-strong hover:underline">Go to Overview</Link>} />
            ) : (
              <>
              <ul className="divide-y divide-line bg-surface @[40rem]:hidden" aria-label={`${rows.length} work orders`}>
                {rows.map((w) => {
                  const st = stations.find((x) => x.id === w.stationId);
                  const overdue = isOpenWorkOrder(w) && w.dueAt && new Date(w.dueAt).getTime() < now;
                  const who = op(w.assignedTo);
                  return (
                    <li key={w.id}>
                      <a href={w.id === selected ? "#/interventions?tab=orders" : `#/interventions/${w.id}`} aria-current={w.id === selected ? "true" : undefined} className={clsx("block px-4 py-3 active:bg-canvas", w.id === selected && "bg-[#eef2f7] shadow-[inset_3px_0_0_var(--color-navy)]")}>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="truncate text-[14px] font-medium text-ink">{w.title}</div>
                            <div className="flex items-center gap-1.5 truncate text-[12px] text-ink-3"><span className="font-mono">{w.id}</span> · {w.kind === 'pickup' ? DEPOT.name : st?.name}{(w.photos?.length ?? 0) > 0 && <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-[#dbe5f4] px-2 py-px font-sans text-[11.5px] font-semibold text-navy" aria-label={`${w.photos!.length} field photo${w.photos!.length > 1 ? 's' : ''}`}><IconImage size={14} strokeWidth={2} />{w.photos!.length}</span>}</div>
                          </div>
                          <span className="flex shrink-0 flex-col items-end gap-1">
                            <WorkOrderStatusBadge status={w.status} hold={!!w.hold} review={!!w.review} />
                            {w.blocked ? <span className={clsx('whitespace-nowrap text-[11.5px] font-medium', w.blocked.reason === 'unsafe' ? 'text-critical' : 'text-attention')}>{BLOCK_LABEL[w.blocked.reason]}</span>
                              : w.review ? <span className="whitespace-nowrap text-[11.5px] font-medium text-attention">{REVIEW_LABEL[w.review.reason]}</span>
                              : w.hold ? <span className="whitespace-nowrap text-[11.5px] font-medium text-attention">{holdLabel(w, wos, 'console')}</span>
                              : pendingParts(w) && <span className="flex items-center gap-1 text-[11.5px] text-ink-3"><IconWrench size={12} />Waiting for parts</span>}
                          </span>
                        </div>
                        <div className="mt-2 flex items-center gap-3 text-[12.5px] text-ink-2">
                          <PriorityBadge priority={w.priority} />
                          {who ? <span className="inline-flex min-w-0 items-center gap-1.5"><Avatar initials={who.initials} /><span className="truncate">{who.name}</span></span> : <span className="text-attention">Unassigned</span>}
                          <span className={clsx('ml-auto shrink-0', overdue ? 'font-medium text-critical' : 'text-ink-3')}>
                            {onlyOpen ? (w.dueAt ? `${overdue ? 'Overdue · ' : 'Due '}${fmtRelative(w.dueAt, now)}` : '') : fmtRelative(w.completedAt ?? w.createdAt, now)}
                          </span>
                        </div>
                      </a>
                    </li>
                  );
                })}
              </ul>
              <table className="hidden w-full min-w-[640px] table-fixed border-separate border-spacing-0 whitespace-nowrap text-left text-[13px] @[40rem]:table @[60rem]:min-w-[820px]">
                <colgroup><col /><col className="w-[24%]" /><col className="w-[100px]" /><col className="w-[136px]" /><col className="w-[64px] @[60rem]:w-[176px]" /><col className="hidden w-[150px] @[60rem]:table-column" /></colgroup>
                <thead className="sticky top-0 z-10 bg-canvas text-[12px] text-ink-3 [&_th]:border-b [&_th]:border-line [&_th]:px-3 [&_th]:py-2 [&_th]:font-medium">
                  <tr><th className="!pl-5">Work order</th><th>Station</th><th>Priority</th><th>Status</th><th>Assignee</th><th className="!pr-5 hidden @[60rem]:table-cell">{onlyOpen ? 'Due' : 'Updated'}</th></tr>
                </thead>
                <tbody>
                  {rows.map((w) => {
                    const st = stations.find((s) => s.id === w.stationId);
                    const overdue = isOpenWorkOrder(w) && w.dueAt && new Date(w.dueAt).getTime() < now;
                    return (
                      <tr key={w.id} onClick={() => navigate(w.id === selected ? '/interventions?tab=orders' : `/interventions/${w.id}`)} aria-selected={w.id === selected}
                        className={clsx('cursor-pointer [&_td]:border-b [&_td]:border-line [&_td]:px-3 [&_td]:py-2.5', w.id === selected ? 'bg-[#eef2f7] shadow-[inset_3px_0_0_var(--color-navy)]' : 'bg-surface hover:bg-canvas')}>
                        <td className="!pl-5 truncate" title={w.title}>
                          {/* Clicking the open work order again closes its detail, like the row. */}<a href={w.id === selected ? '#/interventions?tab=orders' : `#/interventions/${w.id}`} onClick={(e) => e.stopPropagation()} className="font-medium text-ink">{w.title}</a>
                          <div className="flex items-center gap-1.5 text-[11.5px] text-ink-3"><span className="font-mono">{w.id}{w.alertId && ` · from ${w.alertId}`}</span>{(w.photos?.length ?? 0) > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-[#dbe5f4] px-2 py-px font-sans text-[11.5px] font-semibold text-navy" aria-label={`${w.photos!.length} field photo${w.photos!.length > 1 ? 's' : ''}`}><IconImage size={14} strokeWidth={2} />{w.photos!.length}</span>}</div>
                        </td>
                        <td className="truncate text-ink-2">{w.kind === 'pickup' ? <>{DEPOT.name}<div className="truncate text-[11.5px] text-ink-3">Parts for {w.parentId}</div></> : <>{st?.name}<div className="truncate font-mono text-[11.5px] text-ink-3">{w.stationId}</div></>}</td>
                        <td><PriorityBadge priority={w.priority} /></td>
                        <td><WorkOrderStatusBadge status={w.status} hold={!!w.hold} review={!!w.review} />{w.blocked ? <span className={clsx('mt-0.5 block text-[11.5px] font-medium', w.blocked.reason === 'unsafe' ? 'text-critical' : 'text-attention')}>{BLOCK_LABEL[w.blocked.reason]}</span>
                          : w.review ? <span className="mt-0.5 block text-[11.5px] font-medium text-attention">{REVIEW_LABEL[w.review.reason]}</span>
                          : w.hold ? <span className="mt-0.5 block text-[11.5px] font-medium text-attention">{holdLabel(w, wos, 'console')}</span>
                          : pendingParts(w) && <span className="mt-0.5 flex items-center gap-1 text-[11.5px] text-ink-3"><IconWrench size={12} />Waiting for parts</span>}{overdue && <span className="mt-0.5 block text-[11.5px] font-medium text-critical @[60rem]:hidden">Overdue</span>}</td>
                        <td>{op(w.assignedTo) ? <span className="inline-flex items-center gap-2" title={op(w.assignedTo)!.name}><Avatar initials={op(w.assignedTo)!.initials} />{/* With the detail open the pane narrows: initials only (full name on hover) and no time column; overdue moves under the status. */}<span className="hidden whitespace-nowrap @[60rem]:inline">{op(w.assignedTo)!.name}</span></span> : <span className="text-attention">Unassigned</span>}</td>
                        <td className={clsx('!pr-5 hidden @[60rem]:table-cell', overdue ? 'font-medium text-critical' : 'text-ink-2')}>
                          {onlyOpen ? (w.dueAt ? `${overdue ? 'Overdue · ' : ''}${fmtRelative(w.dueAt, now)}` : '—') : fmtRelative(w.completedAt ?? w.createdAt, now)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </>
            )}
          </div>
        </div>
        <CreateInterventionDialog target={create} onClose={() => setCreate(null)} onCreated={(id) => navigate(`/interventions/${id}`)} />
        {selected && (
          <aside aria-label="Work order details" className="fixed inset-0 z-40 flex flex-col bg-surface lg:static lg:z-auto lg:w-[460px] lg:shrink-0 lg:border-l lg:border-line">
            <BackBar label="Work orders" onBack={() => navigate('/interventions?tab=orders')} />
            <div className="min-h-0 flex-1"><WorkOrderDetail id={selected} onClose={() => navigate('/interventions?tab=orders')} /></div>
          </aside>
        )}
      </div>
    </>
  );
}

export function WorkOrderDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const wo = useOps((s) => s.workOrders.find((w) => w.id === id));
  const alert = useOps((s) => s.alerts.find((a) => a.id === wo?.alertId));
  const operators = useOps((s) => s.operators);
  const activity = useOps((s) => s.activity);
  const events = useMemo(() => activity.filter((e) => e.workOrderId === id), [activity, id]);
  const st = useStationView(wo?.stationId);
  const now = useNow();
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<number | null>(null);

  if (!wo) return <EmptyState illustration={`${import.meta.env.BASE_URL ?? './'}illustrations/empty-box.svg`.replace('//illustrations', '/illustrations')} title="Work order not found" body={`${id} doesn't exist. It may have been removed by a data reset.`} />;
  const op = operators.find((o) => o.id === wo.assignedTo);

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line bg-surface px-5 py-4">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><WorkOrderStatusBadge status={wo.status} hold={!!wo.hold} review={!!wo.review} /><PriorityBadge priority={wo.priority} /></div>
            <h2 className="mt-2 text-[17px] font-semibold tracking-[-0.015em]">{wo.title}</h2>
            <p className="mt-0.5 font-mono text-[12px] text-ink-3">{wo.id}</p>
          </div>
          <IconButton label="Close work order" onClick={onClose} className="max-lg:hidden"><IconX /></IconButton>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
          <div><dt className="text-[12px] text-ink-3">Assignee</dt><dd className="mt-0.5">{op ? <span className="inline-flex items-center gap-1.5"><Avatar initials={op.initials} />{op.name}</span> : <span className="text-attention">Unassigned</span>}</dd></div>
          <div><dt className="text-[12px] text-ink-3">Due</dt><dd className="mt-0.5">{wo.dueAt ? (isOpenWorkOrder(wo) ? `${fmtDateTime(wo.dueAt)} · ${fmtRelative(wo.dueAt, now)}` : fmtDateTime(wo.dueAt)) : '—'}</dd></div>
          <div><dt className="text-[12px] text-ink-3">Created</dt><dd className="mt-0.5">{fmtDateTime(wo.createdAt)}</dd></div>
          {wo.completedAt && <div><dt className="text-[12px] text-ink-3">Completed</dt><dd className="mt-0.5">{fmtDateTime(wo.completedAt)}</dd></div>}
        </dl>
      </div>
      <div className="scrollbar-thin flex-1 overflow-y-auto">
        {(wo.status !== 'completed' && wo.status !== 'cancelled') && (
          <section className="border-b border-line bg-canvas/60 px-5 py-4">
            <SectionTitle className="mb-3">Next step</SectionTitle>
            <WorkOrderActions key={wo.id} wo={wo} actor="Supervisor" />
          </section>
        )}
        {st && (
          <section className="px-5 py-4">
            <SectionTitle action={<SourceTag source="simulated" />}>Station</SectionTitle>
            <Link to={`/overview?station=${st.id}`} className="mt-2.5 flex items-center gap-3 rounded-lg border border-line px-3 py-2.5 hover:bg-canvas">
              <IconPin className="text-ink-3" />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{st.name}</span>
                <span className="text-[12px] text-ink-3">{st.id} · {st.area}</span>
              </span>
              <StatusBadge status={st.status} />
            </Link>
            {alert && (
              <div className="mt-2 flex items-start gap-2.5 rounded-lg bg-canvas px-3 py-2.5 text-[13px]">
                <SeverityBadge severity={alert.severity} />
                <div>
                  <p className="font-medium">{ALERT_LABEL[alert.type]} · {alert.id} {alert.resolvedAt ? <span className="font-normal text-healthy">· resolved</span> : <span className="font-normal text-ink-3">· open</span>}</p>
                  <p className="text-ink-3">{alert.reason}</p>
                </div>
              </div>
            )}
          </section>
        )}
        {wo.closedWithoutEvidence && (
          <section className="border-t border-line px-5 py-4">
            <SectionTitle>Field evidence</SectionTitle>
            <Notice tone="warning" className="mt-2">Closed from the console without field evidence. The reason is in the notes.</Notice>
          </section>
        )}
        {/* Field evidence is always shown once work has started, so the supervisor knows where photos will land. */}
        {(wo.status === 'in_progress' || wo.status === 'completed' || (wo.photos?.length ?? 0) > 0) && !wo.closedWithoutEvidence && (
          <section className="border-t border-line px-5 py-4">
            <SectionTitle action={wo.checklist && <span className="tabular text-[12px] text-ink-3">{wo.checklist.filter((c) => c.done).length}/{wo.checklist.length} steps · {wo.photos?.length ?? 0} photo{(wo.photos?.length ?? 0) === 1 ? '' : 's'}</span>}>Field evidence</SectionTitle>
            {(wo.photos?.length ?? 0) > 0 ? (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {wo.photos!.map((ph, i) => (
                  <button key={ph.id} type="button" onClick={() => setPhoto(i)} aria-label={`Open photo ${i + 1} by ${ph.by}, ${fmtDateTime(ph.at)}`}
                    className="group relative block aspect-square overflow-hidden rounded-lg bg-sunken">
                    <img src={ph.dataUrl} alt="" className="size-full object-cover transition-transform group-hover:scale-[1.03]" />
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-navy/70 to-transparent px-2 pb-1.5 pt-4 text-left text-[11px] font-medium text-white">{fmtTime(ph.at)}</span>
                  </button>
                ))}
              </div>
            ) : (
              <Notice className="mt-2">No photos yet. The operator adds them from the field app when the work is done.</Notice>
            )}
            {wo.checklist && (
              <ul className="mt-3 flex flex-col gap-1 text-[13px]">
                {wo.checklist.map((c) => (
                  <li key={c.id} className={clsx('flex items-center gap-2', c.done ? 'text-ink-2' : 'text-ink-3')}>
                    <TickBox done={c.done} size={16} />
                    <span className="flex-1">{c.label}</span>
                    {c.doneAt && <span className="tabular text-[11.5px] text-ink-3">{fmtDateTime(c.doneAt)}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {(wo.stationOk !== undefined || (wo.partRequests?.length ?? 0) > 0 || (wo.partsUsed?.length ?? 0) > 0) && (
          <section className="border-t border-line px-5 py-4">
            <SectionTitle>Condition and parts</SectionTitle>
            {wo.stationOk !== undefined && (
              <p className="mt-2 text-[13px]">
                <span className="text-ink-3">Station in good condition: </span>
                <span className={wo.stationOk ? 'text-ink-2' : 'font-medium text-attention'}>{wo.stationOk ? 'Yes' : 'No, needs parts'}</span>
              </p>
            )}
            {(wo.partsUsed ?? []).map((u, i) => (
              <div key={`used-${i}`} className="mt-3 flex items-start gap-3 rounded-lg border border-line px-3 py-2.5 text-[13px]">
                <IconWrench size={16} className="mt-0.5 shrink-0 text-ink-3" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{partsSummary(u)}</p>
                  <p className="text-[12px] text-ink-3">{u.by} · {fmtDateTime(u.at)} · fitted from the van</p>
                </div>
                <span className="text-[12px] font-medium text-healthy">Fitted</span>
              </div>
            ))}
            {[...(wo.partRequests ?? [])].reverse().map((r) => (
              <div key={r.id} className="mt-3 flex flex-wrap items-start gap-3 rounded-lg border border-line px-3 py-2.5 text-[13px]">
                <IconWrench size={16} className="mt-0.5 shrink-0 text-ink-3" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{partsSummary(r)}</p>
                  <p className="text-[12px] text-ink-3">{r.by} · {fmtDateTime(r.at)} · requested from the depot{r.status === 'ready' && r.readyAt ? ` · ready ${fmtTime(r.readyAt)}` : ''}</p>
                </div>
                {r.status === 'requested' && isOpenWorkOrder(wo) ? <MarkReady woId={wo.id} reqId={r.id} />
                  : r.status === 'ready' ? <span className="text-[12px] font-medium text-healthy">Ready</span>
                  : r.status === 'cancelled' ? <span className="text-[12px] text-ink-3">Cancelled</span> : null}
              </div>
            ))}
          </section>
        )}
        <Dialog open={photo !== null && !!wo.photos?.[photo]} onClose={() => setPhoto(null)} width={720}
          title={`Field photo ${photo !== null ? photo + 1 : ''} of ${wo.photos?.length ?? 0}`}
          description={photo !== null && wo.photos?.[photo] ? `${wo.photos[photo].by} · ${fmtDateTime(wo.photos[photo].at)} · ${st?.name ?? wo.stationId}` : undefined}
          footer={(wo.photos?.length ?? 0) > 1 ? <>
            <Button onClick={() => setPhoto((p) => (p === null ? 0 : (p - 1 + wo.photos!.length) % wo.photos!.length))}>Previous</Button>
            <Button onClick={() => setPhoto((p) => (p === null ? 0 : (p + 1) % wo.photos!.length))}>Next</Button>
          </> : undefined}>
          {photo !== null && wo.photos?.[photo] && <img src={wo.photos[photo].dataUrl} alt={`Field photo by ${wo.photos[photo].by}`} className="mx-auto max-h-[65dvh] w-auto rounded-lg" />}
        </Dialog>
        <section className="border-t border-line px-5 py-4">
          <SectionTitle>Notes & activity</SectionTitle>
          <p className="mt-1 text-[12px] text-ink-3">Notes are shared with the assigned operator in the field app. Activity is the work order's own history.</p>
          <ol className="mt-3 flex flex-col gap-3">
            {[...wo.notes.map((n) => ({ at: n.at, by: n.by, text: n.text, note: true })), ...events.map((e) => ({ at: e.at, by: '', text: e.text, note: false }))]
              .sort((a, b) => b.at.localeCompare(a.at))
              .map((n, i) => {
                // Who wrote it, at a glance: the supervisor, the operator in the field, or the system's own history.
                const kind = !n.note ? 'activity' : n.by === 'Supervisor' ? 'supervisor' : 'field';
                return (
                <li key={i} className="flex gap-2.5 text-[13px]">
                  {/* Round markers: the operator's initials, a headset for the supervisor, a quiet clock for the system's own history. */}
                  {kind === 'field' ? (
                    <Avatar initials={operators.find((o) => o.name === n.by)?.initials ?? n.by.split(' ').map((w) => w[0]).join('').slice(0, 2)} />
                  ) : kind === 'supervisor' ? (
                    <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-navy text-white" aria-hidden><IconHeadset size={13} /></span>
                  ) : (
                    <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-sunken text-ink-3" aria-hidden><IconClock size={13} /></span>
                  )}
                  <div className="min-w-0 pt-0.5">
                    <p className="text-[12px] text-ink-3">{kind === 'activity' ? 'Activity' : kind === 'supervisor' ? 'Supervisor' : n.by} · {fmtDateTime(n.at)}</p>
                    <p className={clsx('mt-0.5', n.note ? 'text-ink' : 'text-ink-2')}>{n.text}</p>
                  </div>
                </li>
                );
              })}
          </ol>
          {wo.status !== 'cancelled' && (
            <form className="mt-4 flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (actions.addNote(wo.id, note).ok) setNote(''); }}>
              <Textarea aria-label="Note for the operator" placeholder="Gate code changed to 4471, ask at reception" value={note} onChange={(e) => setNote(e.target.value)} className="min-h-[64px]" />
              <div><Button size="sm" type="submit" disabled={!note.trim()}>Send to operator</Button></div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}

export type { WorkOrder };

/** Mark ready asks where the operator gets the parts: depot (default, adds a collect step), delivered to the station, or van. */
function MarkReady({ woId, reqId }: { woId: string; reqId: string }) {
  // Parts the van doesn't carry are prepared at the depot; the operator collects them first thing next working day.
  const mark = () => {
    const undo = undoPoint();
    actions.markPartsReady(woId, reqId, undefined, 'depot');
    toast('Parts ready at the depot · pickup added for the next working day', { undo });
  };
  return <Button size="sm" onClick={mark}>Mark ready at depot</Button>;
}
