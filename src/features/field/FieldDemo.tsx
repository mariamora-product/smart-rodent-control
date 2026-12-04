import clsx from 'clsx';
import { useEffect, useRef, useState } from 'react';
import type { AlertType, Priority, Severity } from '../../domain/types';
import { isOpenWorkOrder } from '../../domain/rules';
import { navigate } from '../../lib/router';
import { actions, pendingParts, undoPoint, useOps } from '../../state/ops';
import { IconClipboard, IconFlask, IconWrench } from '../../ui/icons';
import { Button } from '../../ui/primitives';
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
  const [confirmReset, setConfirmReset] = useState(false);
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

  const close = () => { setOpen(false); setConfirmReset(false); };
  const newTask = () => {
    if (!nextAlert) return toast('No open alert left to turn into a task. Reset the data first.', { tone: 'error' });
    const undo = undoPoint();
    const r = actions.createWorkOrder({
      stationId: nextAlert.stationId, alertId: nextAlert.id, title: TITLE[nextAlert.type], priority: PRIORITY[nextAlert.severity],
      assignedTo: opId, dueAt: new Date(Date.now() + 4 * 3600_000).toISOString(), note: `Raised from ${nextAlert.id}: ${nextAlert.reason}.`,
    });
    close();
    if (!r.ok) return toast(r.error, { tone: 'error' });
    toast(`New task from your supervisor: ${r.value}`, { tone: 'info', action: { label: 'Open', href: `#/field/${r.value}` }, undo });
  };
  const partsReady = () => {
    const req = waiting && pendingParts(waiting);
    if (!waiting || !req) return;
    const undo = undoPoint();
    actions.markPartsReady(waiting.id, req.id);
    close();
    toast(`Parts ready for ${waiting.id}`, { tone: 'info', action: { label: 'Open', href: `#/field/${waiting.id}` }, undo });
  };

  const rows = [
    { id: 'task', Icon: IconClipboard, title: 'New task from your supervisor', body: nextAlert ? `${TITLE[nextAlert.type]} at ${stations.find((s) => s.id === nextAlert.stationId)?.name ?? nextAlert.stationId}.` : 'No open alert left.', run: newTask, disabled: !nextAlert },
    { id: 'parts', Icon: IconWrench, title: 'Supervisor marks parts ready', body: waiting ? `For ${waiting.id}. It comes back to your to-do if it was on hold.` : 'No parts request waiting.', run: partsReady, disabled: !waiting },
  ];

  return (
    <>
      <button ref={btn} type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="dialog" aria-label="Test events" title="Test events"
        className={clsx('flex size-11 items-center justify-center rounded-xl border border-dashed text-[#c8cdd4] active:bg-white/10', open ? 'border-mint bg-white/10 text-mint' : 'border-white/30')}>
        <IconFlask size={18} />
      </button>
      {open && (
        <div ref={ref} role="dialog" aria-label="Test events"
          className="absolute inset-x-3 top-[64px] z-40 rounded-xl border border-dashed border-brand/50 bg-surface p-2 text-ink shadow-[var(--shadow-pop)]">
          <div className="px-2 pb-2 pt-1.5">
            <p className="text-[13.5px] font-semibold">Test events</p>
            <p className="text-[12.5px] text-ink-3">Do what the supervisor would do, to try the field app on its own.</p>
          </div>
          <ul className="flex flex-col">
            {rows.map((r) => (
              <li key={r.id}>
                <button type="button" disabled={r.disabled} onClick={r.run}
                  className="group flex min-h-12 w-full gap-3 rounded-lg px-2 py-2.5 text-left active:bg-[#eef2f7] disabled:cursor-not-allowed disabled:opacity-60">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-[#dbe5f4] text-navy"><r.Icon size={16} /></span>
                  <span>
                    <span className="block text-[14px] font-medium">{r.title}</span>
                    <span className="block text-[12.5px] text-ink-2">{r.body}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-1 border-t border-line px-2 pb-1 pt-2.5">
            {confirmReset ? (
              <div className="flex flex-col gap-2">
                <span className="text-[13px] text-ink-2">Discard all changes and restore the initial data?</span>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="secondary" onClick={() => setConfirmReset(false)}>Cancel</Button>
                  <Button variant="danger" onClick={() => { const undo = undoPoint(); actions.resetDemo(); close(); toast('Data reset', { tone: 'info', undo }); navigate('/field'); }}>Reset data</Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-2 gap-2">
                  {/* Plain labels: on a phone, left/right arrows suggest swiping between screens, not leaving the app. */}
                  <Button variant="secondary" className="justify-center" onClick={() => { close(); navigate('/start'); }}>Demo start</Button>
                  <Button variant="secondary" className="justify-center" onClick={() => { close(); navigate('/overview'); }}>Supervisor console</Button>
                </div>
                <button type="button" onClick={() => setConfirmReset(true)} className="h-10 rounded-md text-[13px] font-medium text-critical active:bg-critical-soft">Reset data</button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
