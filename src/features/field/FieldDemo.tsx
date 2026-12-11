import clsx from 'clsx';
import { useEffect, useRef, useState } from 'react';
import type { AlertType, Priority, Severity } from '../../domain/types';
import { isOpenWorkOrder } from '../../domain/rules';
import { navigate } from '../../lib/router';
import { actions, opsStore, pendingParts, undoPoint, useOps } from '../../state/ops';
import { IconClipboard, IconFlask, IconWrench } from '../../ui/icons';
import { DemoFooter } from '../../app/DemoFooter';
import { clearUpdates } from './updates';
import { toast } from '../../ui/toast';

const TITLE: Record<AlertType, string> = {
  bait_low: 'Refill bait inserts',
  battery_low: 'Replace battery',
  offline: 'Restore connectivity',
  high_activity: 'Investigate elevated activity',
};
const PRIORITY: Record<Severity, Priority> = { critical: 'urgent', high: 'high', medium: 'normal', low: 'low' };

/**
 * Test events for the field app: what the supervisor would do from the console, triggered here so the operator's
 * side can be tried on its own (a new task arrives, parts get marked ready). Same dashed flask as in the console.
 */
export function FieldTestEvents({ opId }: { opId: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const alerts = useOps((s) => s.alerts);
  const wos = useOps((s) => s.workOrders);
  const stations = useOps((s) => s.stations);
  const operator = useOps((s) => s.operators.find((o) => o.id === opId));

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); window.removeEventListener('keydown', onKey); };
  }, [open]);

  // An open alert nobody is working on yet, in this operator's zone when possible.
  const free = alerts.filter((a) => !a.resolvedAt && !wos.some((w) => w.alertId === a.id && isOpenWorkOrder(w)));
  const inZone = free.find((a) => { const d = stations.find((s) => s.id === a.stationId)?.district; return !!d && !!operator?.zone.includes(d); });
  const nextAlert = inZone ?? free[0];
  const waiting = wos.find((w) => w.assignedTo === opId && pendingParts(w));
  // With no request waiting, the event plays the whole scenario on one of her open station tasks: it needed a part
  // the van doesn't carry, she asked the depot, and the depot has it ready. Simulated demo data, like the new task.
  const candidate = waiting ? undefined : wos.find((w) => w.assignedTo === opId && isOpenWorkOrder(w) && !w.kind && !w.hold && !w.review
    && !(w.checklist?.length && w.checklist.every((c) => c.done)));

  const close = () => setOpen(false);
  const newTask = () => {
    if (!nextAlert) return toast('No open alert left to turn into a task. Reset the data first.', { tone: 'error' });
    const r = actions.createWorkOrder({
      stationId: nextAlert.stationId, alertId: nextAlert.id, title: TITLE[nextAlert.type], priority: PRIORITY[nextAlert.severity],
      assignedTo: opId, dueAt: new Date(Date.now() + 4 * 3600_000).toISOString(), note: `Raised from ${nextAlert.id}: ${nextAlert.reason}.`,
    });
    close();
    if (!r.ok) return toast(r.error, { tone: 'error' });
    // No toast: the phone's push banner announces it, as a real assignment would.
  };
  const partsReady = () => {
    if (waiting) {
      const req = pendingParts(waiting);
      if (req) actions.markPartsReady(waiting.id, req.id);
    } else if (candidate && operator) {
      const r = actions.requestParts(candidate.id, [{ part: 'sensor', qty: 1 }], operator.name);
      if (!r.ok) { close(); return toast(r.error, { tone: 'error' }); }
      const fresh = opsStore.get().workOrders.find((w) => w.id === candidate.id);
      const pr = fresh && pendingParts(fresh);
      if (pr) actions.markPartsReady(candidate.id, pr.id);
    }
    close();
    // No toast: the push banner announces the pickup.
  };

  const rows = [
    { id: 'task', Icon: IconClipboard, title: 'New task from your supervisor', body: nextAlert ? `${TITLE[nextAlert.type]} at ${stations.find((s) => s.id === nextAlert.stationId)?.name ?? nextAlert.stationId}.` : 'No open alert left.', run: newTask, disabled: !nextAlert },
    { id: 'parts', Icon: IconWrench, title: 'Parts ready at the depot', body: waiting ? `For ${waiting.id}: adds a pickup task to your list.` : candidate ? `${candidate.id} needed a sensor module from the depot; it's ready to collect.` : 'No open task left to use. Reset the data first.', run: partsReady, disabled: !waiting && !candidate },
  ];

  return (
    <>
      <button ref={btn} type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="dialog" aria-label="Test events" title="Test events"
        className={clsx('demo-tool flex size-11 items-center justify-center rounded-xl border border-dashed text-[#c8cdd4] hover:bg-white/10 active:bg-white/10', open ? 'border-mint bg-white/10 text-mint' : 'border-white/30')}>
        <IconFlask size={18} />
      </button>
      {open && (
        <div ref={ref} role="dialog" aria-label="Test events"
          className="demo-tool absolute inset-x-3 top-[64px] z-40 rounded-xl border border-dashed border-brand/50 bg-surface p-2 text-ink shadow-[var(--shadow-pop)]">
          <div className="px-2 pb-2 pt-1.5">
            <p className="text-[13.5px] font-semibold">Test events</p>
            <p className="text-[12.5px] text-ink-3">Do what the supervisor would do, to try the field app on its own.</p>
          </div>
          <ul className="flex flex-col">
            {rows.map((r) => (
              <li key={r.id}>
                <button type="button" disabled={r.disabled} onClick={r.run}
                  className="group flex min-h-12 w-full gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-canvas active:bg-[#eef2f7] disabled:hover:bg-transparent disabled:cursor-not-allowed disabled:opacity-60">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-[#dbe5f4] text-navy"><r.Icon size={16} /></span>
                  <span>
                    <span className="block text-[14px] font-medium">{r.title}</span>
                    <span className="block text-[12.5px] text-ink-2">{r.body}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <DemoFooter
            links={[
              { label: 'Demo start', onClick: () => { close(); navigate('/start'); } },
              { label: 'Supervisor console', onClick: () => { close(); navigate('/overview'); } },
            ]}
            onReset={() => { const undo = undoPoint(); actions.resetDemo(); clearUpdates(); close(); toast('Data reset', { tone: 'info', undo }); navigate('/field'); }}
          />
        </div>
      )}
    </>
  );
}
