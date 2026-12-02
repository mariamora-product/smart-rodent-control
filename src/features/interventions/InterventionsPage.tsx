import clsx from 'clsx';
import { Tooltip } from '../../ui/Tooltip';
import { HELP } from '../../ui/help';
import { useMemo, useState } from 'react';
import { PageHeader } from '../../app/AppShell';
import { ALERT_LABEL } from '../../domain/labels';
import { isOpenWorkOrder } from '../../domain/rules';
import type { Priority, WorkOrder } from '../../domain/types';
import { Link, navigate, useRoute } from '../../lib/router';
import { fmtDateTime, fmtRelative } from '../../lib/time';
import { actions, useOps } from '../../state/ops';
import { useAttentionQueue, useNow } from '../../state/selectors';
import { CreateInterventionDialog, type CreateTarget } from './CreateInterventionDialog';
import { LOCAL_TZ } from '../../lib/time';
import { IconCheck, IconClipboard, IconPin, IconSearch, IconX } from '../../ui/icons';
import {
  Avatar, Button, EmptyState, IconButton, Input, PriorityBadge, SectionTitle, Segmented, Select, SeverityBadge, SourceTag, StatusBadge, Textarea, WorkOrderStatusBadge,
} from '../../ui/primitives';
import { useStationView } from '../../state/selectors';
import { WorkOrderActions } from './WorkOrderActions';

type Tab = 'dispatch' | 'open' | 'completed' | 'cancelled' | 'all';
type Due = 'any' | 'overdue' | 'today';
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
  const toDispatch = useMemo(() => queue.filter((x) => !x.workOrder), [queue]);
  const [tab, setTab] = useState<Tab>(() => {
    const t = params.get('tab');
    return t === 'dispatch' || t === 'open' ? t : toDispatch.length ? 'dispatch' : 'open';
  });
  const [q, setQ] = useState('');
  const [who, setWho] = useState('any');
  const [due, setDue] = useState<Due>('any');
  const [create, setCreate] = useState<CreateTarget | null>(null);

  // Open load per operator, so the supervisor sees who has room before assigning.
  const load = useMemo(() => operators.map((o) => {
    const mine = wos.filter((w) => w.assignedTo === o.id && isOpenWorkOrder(w));
    return { op: o, open: mine.length, overdue: mine.filter((w) => w.dueAt && new Date(w.dueAt).getTime() < now).length };
  }), [operators, wos, now]);
  const unassigned = useMemo(() => wos.filter((w) => !w.assignedTo && isOpenWorkOrder(w)).length, [wos]);
  // The operator cards are the one operator filter: they show load and filter the list. Click again to clear.
  const pickWho = (id: string) => { if (tab === 'dispatch') setTab('open'); setWho(who === id ? 'any' : id); };

  const counts = useMemo(() => ({
    dispatch: toDispatch.length,
    open: wos.filter(isOpenWorkOrder).length,
    completed: wos.filter((w) => w.status === 'completed').length,
    cancelled: wos.filter((w) => w.status === 'cancelled').length,
    all: wos.length,
  }), [wos, toDispatch]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const stName = (id: string) => stations.find((s) => s.id === id)?.name ?? '';
    return wos
      .filter((w) => tab === 'all' || (tab === 'open' ? isOpenWorkOrder(w) : w.status === tab))
      .filter((w) => who === 'any' || (who === 'unassigned' ? !w.assignedTo : w.assignedTo === who))
      .filter((w) => due === 'any' || (isOpenWorkOrder(w) && !!w.dueAt && (due === 'overdue' ? Date.parse(w.dueAt) < now : dayKey(w.dueAt) === dayKey(now))))
      .filter((w) => !needle || `${w.id} ${w.title} ${w.stationId} ${stName(w.stationId)}`.toLowerCase().includes(needle))
      .sort((a, b) =>
        tab === 'open'
          ? PRI_RANK[a.priority] - PRI_RANK[b.priority] || (a.dueAt ?? '9').localeCompare(b.dueAt ?? '9')
          : (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt));
  }, [wos, stations, tab, who, q, due, now]);

  const op = (id?: string) => operators.find((o) => o.id === id);

  return (
    <>
      <PageHeader title="Interventions" meta={`${counts.dispatch} alerts to dispatch · ${counts.open} open work orders`} />
      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface px-5 py-2.5">
            <Segmented label="Status" value={tab} onChange={setTab} options={[
              { value: 'dispatch', label: `Needs dispatch ${counts.dispatch}` },
              { value: 'open', label: `Open ${counts.open}` },
              { value: 'completed', label: `Completed ${counts.completed}` },
              { value: 'cancelled', label: `Cancelled ${counts.cancelled}` },
              { value: 'all', label: 'All' },
            ]} />
            <div className="relative w-full max-w-[240px]">
              <IconSearch className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-4" />
              <Input aria-label="Search work orders" placeholder="Search WO, station" value={q} onChange={(e) => setQ(e.target.value)} className="h-8 pl-8" />
            </div>
            {tab === 'open' && (
              <Select aria-label="Filter by due date" value={due} onChange={(e) => setDue(e.target.value as Due)} className="h-8 w-[150px]">
                <option value="any">Any due date</option>
                <option value="overdue">Overdue</option>
                <option value="today">Due today</option>
              </Select>
            )}
          </div>
          {(
            <div className="flex gap-2 overflow-x-auto border-b border-line bg-canvas px-5 py-2" role="group" aria-label="Filter by operator (open work shown)">
              {load.map(({ op: o, open, overdue }) => (
                <button key={o.id} onClick={() => pickWho(o.id)} aria-pressed={who === o.id}
                  className={clsx('flex shrink-0 items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[12.5px]', who === o.id ? 'border-navy bg-navy text-white [&_.sub]:text-white/75' : 'border-line bg-surface hover:border-line-strong')}>
                  <Avatar initials={o.initials} />
                  <span>
                    <span className="block font-medium leading-tight">{o.name}</span>
                    <span className="sub block text-[11.5px] leading-tight text-ink-3">
                      {open} open{overdue ? <span className="font-medium text-critical"> · {overdue} overdue</span> : ''} · {o.zone.join(', ')}
                    </span>
                  </span>
                </button>
              ))}
              {unassigned > 0 && (
                <button onClick={() => pickWho('unassigned')} aria-pressed={who === 'unassigned'}
                  className={clsx('flex shrink-0 items-center gap-2 rounded-lg border border-dashed px-2.5 py-1.5 text-left text-[12.5px]', who === 'unassigned' ? 'border-navy bg-navy text-white [&_.sub]:text-white/75' : 'border-line-strong bg-surface hover:border-ink-4')}>
                  <span>
                    <span className="block font-medium leading-tight">Unassigned</span>
                    <span className="sub block text-[11.5px] leading-tight text-ink-3">{unassigned} open</span>
                  </span>
                </button>
              )}
            </div>
          )}
          <div className="scrollbar-thin min-h-0 flex-1 overflow-auto">
            {tab === 'dispatch' ? (
              toDispatch.length === 0 ? (
                <EmptyState icon={<IconCheck />} title="Nothing to dispatch" body="Every open alert has a work order." />
              ) : (
                <table className="w-full min-w-[820px] border-separate border-spacing-0 whitespace-nowrap text-left text-[13px]">
                  <thead className="sticky top-0 z-10 bg-canvas text-[12px] text-ink-3 [&_th]:border-b [&_th]:border-line [&_th]:px-3 [&_th]:py-2 [&_th]:font-medium">
                    <tr><th className="!pl-5">Alert</th><th>Station</th><th>Severity</th><th>Raised</th><th className="!pr-5"><span className="sr-only">Actions</span></th></tr>
                  </thead>
                  <tbody>
                    {toDispatch.map(({ alert, station }) => (
                      <tr key={alert.id} className="bg-surface [&_td]:border-b [&_td]:border-line [&_td]:px-3 [&_td]:py-2.5">
                        <td className="!pl-5">
                          <Link to={`/overview?station=${station.id}`} className="font-medium text-ink hover:underline">{ALERT_LABEL[alert.type]}</Link>
                          <div className="text-[12px] text-ink-3">{alert.reason}</div>
                        </td>
                        <td className="text-ink-2">{station.name}<div className="font-mono text-[11.5px] text-ink-3">{station.id}</div></td>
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
              )
            ) : rows.length === 0 ? (
              <EmptyState icon={<IconClipboard />}
                title={q || who !== 'any' || due !== 'any' ? 'No work orders match' : tab === 'open' ? 'No open work orders' : 'Nothing here yet'}
                body={q || who !== 'any' || due !== 'any' ? 'Try another filter, or clear them.' : tab === 'open' ? 'Create one from a station or an alert on the Overview.' : 'Try a different status or clear the filters.'}
                action={q || who !== 'any' || due !== 'any'
                  ? <button className="text-[13px] font-medium text-brand-strong hover:underline" onClick={() => { setQ(''); setWho('any'); setDue('any'); }}>Clear filters</button>
                  : tab === 'open' ? <Link to="/overview" className="text-[13px] font-medium text-brand-strong hover:underline">Go to Overview</Link> : undefined} />
            ) : (
              <table className="w-full min-w-[820px] border-separate border-spacing-0 whitespace-nowrap text-left text-[13px]">
                <thead className="sticky top-0 z-10 bg-canvas text-[12px] text-ink-3 [&_th]:border-b [&_th]:border-line [&_th]:px-3 [&_th]:py-2 [&_th]:font-medium">
                  <tr><th className="!pl-5">Work order</th><th>Station</th><th>Priority</th><th>Status</th><th>Assignee</th><th className="!pr-5">{tab === 'open' ? 'Due' : 'Updated'}</th></tr>
                </thead>
                <tbody>
                  {rows.map((w) => {
                    const st = stations.find((s) => s.id === w.stationId);
                    const overdue = isOpenWorkOrder(w) && w.dueAt && new Date(w.dueAt).getTime() < now;
                    return (
                      <tr key={w.id} onClick={() => navigate(`/interventions/${w.id}`)}
                        className={clsx('cursor-pointer [&_td]:border-b [&_td]:border-line [&_td]:px-3 [&_td]:py-2.5', w.id === selected ? 'bg-[#eef2f7] shadow-[inset_3px_0_0_var(--color-navy)]' : 'bg-surface hover:bg-canvas')}>
                        <td className="!pl-5">
                          <a href={`#/interventions/${w.id}`} onClick={(e) => e.stopPropagation()} className="font-medium text-ink">{w.title}</a>
                          <div className="font-mono text-[11.5px] text-ink-3">{w.id}{w.alertId && ` · from ${w.alertId}`}</div>
                        </td>
                        <td className="text-ink-2">{st?.name}<div className="font-mono text-[11.5px] text-ink-3">{w.stationId}</div></td>
                        <td><PriorityBadge priority={w.priority} /></td>
                        <td><WorkOrderStatusBadge status={w.status} /></td>
                        <td>{op(w.assignedTo) ? <span className="inline-flex items-center gap-2"><Avatar initials={op(w.assignedTo)!.initials} />{op(w.assignedTo)!.name}</span> : <span className="text-attention">Unassigned</span>}</td>
                        <td className={clsx('!pr-5', overdue ? 'font-medium text-critical' : 'text-ink-2')}>
                          {tab === 'open' ? (w.dueAt ? `${overdue ? 'Overdue · ' : ''}${fmtRelative(w.dueAt, now)}` : '—') : fmtRelative(w.completedAt ?? w.createdAt, now)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
        <CreateInterventionDialog target={create} onClose={() => setCreate(null)} onCreated={(id) => navigate(`/interventions/${id}`)} />
        {selected && (
          <aside aria-label="Work order details" className="fixed inset-0 z-30 bg-surface lg:static lg:z-auto lg:w-[460px] lg:shrink-0 lg:border-l lg:border-line">
            <WorkOrderDetail id={selected} onClose={() => navigate('/interventions')} />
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

  if (!wo) return <EmptyState title="Work order not found" body={`${id} doesn't exist. It may have been removed by a data reset.`} />;
  const op = operators.find((o) => o.id === wo.assignedTo);

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line bg-gradient-to-b from-teal-soft/70 to-surface px-5 py-4">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><WorkOrderStatusBadge status={wo.status} /><PriorityBadge priority={wo.priority} /></div>
            <h2 className="mt-2 text-[17px] font-semibold tracking-[-0.015em]">{wo.title}</h2>
            <p className="mt-0.5 font-mono text-[12px] text-ink-3">{wo.id}</p>
          </div>
          <IconButton label="Close work order" onClick={onClose}><IconX /></IconButton>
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
            <WorkOrderActions wo={wo} actor="Supervisor" />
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
              <div className="mt-2 flex items-start gap-2 rounded-lg bg-canvas px-3 py-2.5 text-[12.5px]">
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
            <p className="mt-2 rounded-lg bg-attention-soft px-3 py-2 text-[12.5px] text-attention">Closed from the console without field evidence. The reason is in the notes.</p>
          </section>
        )}
        {(wo.checklist?.some((c) => c.done) || (wo.photos?.length ?? 0) > 0) && (
          <section className="border-t border-line px-5 py-4">
            <SectionTitle action={wo.checklist && <span className="tabular text-[12px] text-ink-3">{wo.checklist.filter((c) => c.done).length}/{wo.checklist.length} steps</span>}>Field evidence</SectionTitle>
            {wo.checklist && (
              <ul className="mt-2.5 flex flex-col gap-1 text-[13px]">
                {wo.checklist.map((c) => (
                  <li key={c.id} className={clsx('flex items-center gap-2', c.done ? 'text-ink-2' : 'text-ink-4')}>
                    <span className={clsx('flex size-4 items-center justify-center rounded', c.done ? 'bg-healthy-fill text-white' : 'border border-line-strong')}>{c.done && <IconCheck size={11} strokeWidth={2.5} />}</span>
                    <span className="flex-1">{c.label}</span>
                    {c.doneAt && <span className="tabular text-[11.5px] text-ink-4">{fmtDateTime(c.doneAt)}</span>}
                  </li>
                ))}
              </ul>
            )}
            {(wo.photos?.length ?? 0) > 0 && (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {wo.photos!.map((ph) => (
                  <a key={ph.id} href={ph.dataUrl} target="_blank" rel="noreferrer" className="block aspect-square overflow-hidden rounded-lg bg-sunken">
                    <img src={ph.dataUrl} alt={`Field photo by ${ph.by}, ${fmtDateTime(ph.at)}`} className="size-full object-cover" />
                  </a>
                ))}
              </div>
            )}
          </section>
        )}
        <section className="border-t border-line px-5 py-4">
          <SectionTitle>Notes & activity</SectionTitle>
          <p className="mt-1 text-[12px] text-ink-3">Notes are shared with the assigned operator in the field app. Activity lines are the work order's own history.</p>
          <ol className="mt-3 flex flex-col gap-3">
            {[...wo.notes.map((n) => ({ at: n.at, by: n.by, text: n.text, note: true })), ...events.map((e) => ({ at: e.at, by: '', text: e.text, note: false }))]
              .sort((a, b) => b.at.localeCompare(a.at))
              .map((n, i) => (
                <li key={i} className="flex gap-3 text-[13px]">
                  <span className={clsx('mt-1.5 size-2 shrink-0 rounded-full', n.note ? 'bg-brand' : 'bg-line-strong')} />
                  <div className="min-w-0">
                    {n.note ? <p className="text-ink">{n.text}</p> : <p className="text-ink-2">{n.text}</p>}
                    <p className="text-[12px] text-ink-3">{n.by && `${n.by} · `}{fmtDateTime(n.at)}</p>
                  </div>
                </li>
              ))}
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
