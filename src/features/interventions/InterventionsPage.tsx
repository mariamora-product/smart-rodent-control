import clsx from 'clsx';
import { useMemo, useState } from 'react';
import { PageHeader } from '../../app/AppShell';
import { ALERT_LABEL } from '../../domain/labels';
import { isOpenWorkOrder } from '../../domain/rules';
import type { Priority, WorkOrder } from '../../domain/types';
import { Link, navigate, useRoute } from '../../lib/router';
import { fmtDateTime, fmtRelative } from '../../lib/time';
import { actions, useOps } from '../../state/ops';
import { useNow } from '../../state/selectors';
import { IconCheck, IconClipboard, IconPin, IconSearch, IconX } from '../../ui/icons';
import {
  Avatar, Button, EmptyState, IconButton, Input, PriorityBadge, SectionTitle, Segmented, Select, SeverityBadge, SourceTag, StatusBadge, Textarea, WorkOrderStatusBadge,
} from '../../ui/primitives';
import { useStationView } from '../../state/selectors';
import { WorkOrderActions } from './WorkOrderActions';

type Tab = 'open' | 'completed' | 'cancelled' | 'all';
const PRI_RANK: Record<Priority, number> = { urgent: 0, high: 1, normal: 2, low: 3 };

export function InterventionsPage() {
  const { segments } = useRoute();
  const selected = segments[1];
  const wos = useOps((s) => s.workOrders);
  const stations = useOps((s) => s.stations);
  const operators = useOps((s) => s.operators);
  const now = useNow();
  const [tab, setTab] = useState<Tab>('open');
  const [q, setQ] = useState('');
  const [who, setWho] = useState('any');

  const counts = useMemo(() => ({
    open: wos.filter(isOpenWorkOrder).length,
    completed: wos.filter((w) => w.status === 'completed').length,
    cancelled: wos.filter((w) => w.status === 'cancelled').length,
    all: wos.length,
  }), [wos]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const stName = (id: string) => stations.find((s) => s.id === id)?.name ?? '';
    return wos
      .filter((w) => tab === 'all' || (tab === 'open' ? isOpenWorkOrder(w) : w.status === tab))
      .filter((w) => who === 'any' || (who === 'unassigned' ? !w.assignedTo : w.assignedTo === who))
      .filter((w) => !needle || `${w.id} ${w.title} ${w.stationId} ${stName(w.stationId)}`.toLowerCase().includes(needle))
      .sort((a, b) =>
        tab === 'open'
          ? PRI_RANK[a.priority] - PRI_RANK[b.priority] || (a.dueAt ?? '9').localeCompare(b.dueAt ?? '9')
          : (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt));
  }, [wos, stations, tab, who, q]);

  const op = (id?: string) => operators.find((o) => o.id === id);

  return (
    <>
      <PageHeader title="Interventions" meta={`${counts.open} open work orders`} />
      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface px-5 py-2.5">
            <Segmented label="Status" value={tab} onChange={setTab} options={[
              { value: 'open', label: `Open ${counts.open}` },
              { value: 'completed', label: `Completed ${counts.completed}` },
              { value: 'cancelled', label: `Cancelled ${counts.cancelled}` },
              { value: 'all', label: 'All' },
            ]} />
            <div className="relative w-full max-w-[240px]">
              <IconSearch className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-4" />
              <Input aria-label="Search work orders" placeholder="Search WO, station" value={q} onChange={(e) => setQ(e.target.value)} className="h-8 pl-8" />
            </div>
            <Select aria-label="Filter by operator" value={who} onChange={(e) => setWho(e.target.value)} className="h-8 w-[190px]">
              <option value="any">Any operator</option>
              <option value="unassigned">Unassigned</option>
              {operators.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </Select>
          </div>
          <div className="scrollbar-thin min-h-0 flex-1 overflow-auto">
            {rows.length === 0 ? (
              <EmptyState icon={<IconClipboard />} title={tab === 'open' ? 'No open work orders' : 'Nothing here yet'}
                body={tab === 'open' ? 'Create one from a station or an alert on the Overview.' : 'Try a different status or clear the filters.'}
                action={tab === 'open' ? <Link to="/overview" className="text-[13px] font-medium text-brand-strong hover:underline">Go to Overview</Link> : undefined} />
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
                        className={clsx('cursor-pointer [&_td]:border-b [&_td]:border-line [&_td]:px-3 [&_td]:py-2.5', w.id === selected ? 'bg-brand-soft/60' : 'bg-surface hover:bg-canvas')}>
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
      <div className="border-b border-line px-5 py-4">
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
            <Link to={`/overview?station=${st.id}`} className="mt-2.5 flex items-center gap-3 rounded-lg border border-line px-3 py-2.5 hover:bg-sunken">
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
              <Textarea aria-label="Add a note" placeholder="Add a note…" value={note} onChange={(e) => setNote(e.target.value)} className="min-h-[64px]" />
              <div><Button size="sm" type="submit" disabled={!note.trim()}>Add note</Button></div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}

export type { WorkOrder };
