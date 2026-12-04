import { useState } from 'react';
import type { WorkOrder } from '../../domain/types';
import { checklistDone } from '../../domain/rules';
import { fmtDateTime, fromLocalInputValue, toLocalInputValue } from '../../lib/time';
import { actions, undoPoint, BLOCK_LABEL, holdLabel, openPickupFor, REVIEW_LABEL, RESOLUTION_LABEL, useOps, type ResolutionAction } from '../../state/ops';
import { Button, DateTimeField, Field, Notice, Select, Textarea } from '../../ui/primitives';
import { toast } from '../../ui/toast';
import { Tooltip } from '../../ui/Tooltip';
import { IconAlert } from '../../ui/icons';

/** Suggest the field action that matches the originating alert. */
export function defaultResolution(alertType?: string): ResolutionAction {
  return alertType === 'bait_low' ? 'bait_refill'
    : alertType === 'battery_low' ? 'battery_swap'
    : alertType === 'offline' ? 'connectivity'
    : 'site_inspection';
}

/**
 * Lifecycle controls shared by the supervisor drawer and the field app.
 * Only valid next steps are rendered; the domain layer validates again.
 */
export function WorkOrderActions({ wo, actor, compact, completeBlocker, onLater, onProblem }: { wo: WorkOrder; actor: string; compact?: boolean; completeBlocker?: string | null; onLater?: () => void; onProblem?: () => void }) {
  const operators = useOps((s) => s.operators);
  const allWorkOrders = useOps((s) => s.workOrders);
  const alert = useOps((s) => s.alerts.find((a) => a.id === wo.alertId));
  const [mode, setMode] = useState<null | 'complete' | 'close' | 'cancel'>(null);
  const [assignee, setAssignee] = useState(wo.assignedTo ?? '');
  const [due, setDue] = useState(wo.dueAt ? toLocalInputValue(wo.dueAt) : '');
  // The console can't stand in for the field: without a finished checklist it can only close with a reason.
  const fieldDone = checklistDone(wo);
  const [note, setNote] = useState('');
  const [resolution, setResolution] = useState<ResolutionAction>(defaultResolution(alert?.type));
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const needNote = (msg: string) => (!note.trim() ? (setError(msg), false) : true);
  const run = (to: Parameters<typeof actions.transitionWorkOrder>[1], extra: Parameters<typeof actions.transitionWorkOrder>[2] = {}, msg: string) => {
    const undo = undoPoint();
    const r = actions.transitionWorkOrder(wo.id, to, { by: actor, ...extra });
    if (!r.ok) return setError(r.error);
    setError(null);
    setMode(null);
    setNote('');
    toast(msg, { undo });
  };

  if (wo.status === 'completed' || wo.status === 'cancelled') return null;

  if (mode === 'complete')
    return (
      <form className="flex flex-col gap-3" noValidate onSubmit={(e) => { e.preventDefault(); if (needNote('Say what was done, for the station history.')) run('completed', { note, resolution }, `${wo.id} completed`); }}>
        <Field label="What was done">
          {(id) => (
            <Select id={id} value={resolution} onChange={(e) => setResolution(e.target.value as ResolutionAction)}>
              {Object.entries(RESOLUTION_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Completion note" required error={error} hint="Visible to the supervisor and kept in the station's maintenance history.">
          {(id, a11y) => <Textarea id={id} {...a11y} value={note} onChange={(e) => { setNote(e.target.value); setError(null); }} placeholder="e.g. Replaced both inserts, no damage to housing." autoFocus />}
        </Field>
        <div className="flex gap-2">
          <Button type="submit" variant="primary" size={compact ? 'touch' : 'md'} className={compact ? 'flex-1' : ''}>Mark completed</Button>
          <Button variant="ghost" onClick={() => { setMode(null); setError(null); }} size={compact ? 'touch' : 'md'}>Back</Button>
        </div>
      </form>
    );

  if (mode === 'close')
    return (
      <form className="flex flex-col gap-3" noValidate onSubmit={(e) => { e.preventDefault(); if (needNote('Say why this is closed without field evidence.')) run('completed', { note, withoutEvidence: true }, `${wo.id} closed without field evidence`); }}>
        <Notice tone="warning">
          The field checklist isn't finished, so there's no proof of the work. The reason stays in the history.
        </Notice>
        <Field label="Why close without field evidence?" required error={error}>
          {(id, a11y) => <Textarea id={id} {...a11y} value={note} onChange={(e) => { setNote(e.target.value); setError(null); }} placeholder="e.g. Operator confirmed by phone; station replaced by contractor." autoFocus />}
        </Field>
        <div className="flex gap-2">
          <Button type="submit" variant="primary">Close without evidence</Button>
          <Button variant="ghost" onClick={() => { setMode(null); setError(null); }}>Back</Button>
        </div>
      </form>
    );

  if (mode === 'cancel')
    return (
      <form className="flex flex-col gap-3" noValidate onSubmit={(e) => { e.preventDefault(); if (needNote('Say why the work order is cancelled.')) run('cancelled', { note }, `${wo.id} cancelled`); }}>
        <Field label="Reason for cancelling" required error={error}>{(id, a11y) => <Textarea id={id} {...a11y} value={note} onChange={(e) => { setNote(e.target.value); setError(null); }} autoFocus />}</Field>
        <div className="flex gap-2">
          <Button type="submit" variant="danger">Cancel work order</Button>
          <Button variant="ghost" onClick={() => { setMode(null); setError(null); }}>Back</Button>
        </div>
      </form>
    );

  return (
    <div className="flex flex-col gap-3">
      {!compact && (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Field label={wo.assignedTo ? 'Assignee' : 'Assign to'}>
              {(id) => (
                <Select id={id} value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                  <option value="">Choose an operator</option>
                  {operators.map((o) => <option key={o.id} value={o.id}>{o.name} · {o.zone.join(', ')}</option>)}
                </Select>
              )}
            </Field>
            <Field label="Due" error={saveError} hint="Antwerp time, Monday to Saturday.">
              {(id, a11y) => <DateTimeField id={id} value={due} onChange={(v) => { setDue(v); setSaveError(null); }} invalid={!!a11y['aria-invalid']} describedBy={a11y['aria-describedby']} />}
            </Field>
          </div>
          {/* Save appears only once something changed, as the one primary action of this block. */}
          {!!assignee && (assignee !== wo.assignedTo || (!!due && (!wo.dueAt || due !== toLocalInputValue(wo.dueAt)))) && <div className="flex items-center gap-2">
            <Button
              variant="primary"
              onClick={() => {
                const dueChanged = !!due && (!wo.dueAt || due !== toLocalInputValue(wo.dueAt));
                const undo = undoPoint();
                const r = actions.updateWorkOrder(wo.id, { assignedTo: assignee || undefined, dueAt: dueChanged ? fromLocalInputValue(due) : undefined });
                if (!r.ok) return setSaveError(r.error);
                setSaveError(null);
                toast(`${wo.id} updated`, { undo });
              }}
            >
              Save changes
            </Button>
            <Button variant="ghost" onClick={() => { setAssignee(wo.assignedTo ?? ''); setDue(wo.dueAt ? toLocalInputValue(wo.dueAt) : ''); setSaveError(null); }}>Discard</Button>
          </div>}
        </div>
      )}
      {/* While the field is still working there's no primary here: completing belongs to the operator. */}
      {!compact && wo.status === 'assigned' && wo.assignedTo && !wo.review && (
        <p className="text-[12.5px] text-ink-3">
          Waiting on {operators.find((o) => o.id === wo.assignedTo)?.name ?? 'the operator'} to start it from the field app.
        </p>
      )}
      {!compact && wo.blocked && (
        <Notice tone={wo.blocked.reason === 'unsafe' ? 'error' : 'warning'}>
          <p className="font-medium">{BLOCK_LABEL[wo.blocked.reason]} · retry {wo.blocked.retry === 'next_day' ? 'next working day' : 'later today'}</p>
          <p className="mt-0.5 text-ink-2">Reported by {wo.blocked.by} ({fmtDateTime(wo.blocked.at)}){wo.blocked.note ? `: ${wo.blocked.note}` : '.'} The due time moved to match.</p>
        </Notice>
      )}
      {!compact && wo.review && (
        <Notice tone="warning">
          <p className="font-medium">Needs review · {REVIEW_LABEL[wo.review.reason]}</p>
          <p className="mt-0.5 text-ink-2">{wo.review.by} says it can’t be done ({fmtDateTime(wo.review.at)}): {wo.review.note}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="primary" onClick={() => run('cancelled', { note: `Can't be done: ${REVIEW_LABEL[wo.review!.reason]} — ${wo.review!.note}` }, `${wo.id} closed`)}>Close task</Button>
            <Button size="sm" onClick={() => { const undo = undoPoint(); actions.sendBackFromReview(wo.id); toast(`${wo.id} sent back to the operator`, { undo }); }}>Send back</Button>
          </div>
        </Notice>
      )}
      {!compact && wo.status === 'in_progress' && wo.hold && (
        <Notice tone="warning">
          <p className="font-medium">On hold · {holdLabel(wo, allWorkOrders, 'console')}</p>
          <p className="mt-0.5 text-ink-2">{wo.hold.by} couldn’t finish it ({fmtDateTime(wo.hold.at)}){wo.hold.note ? `: ${wo.hold.note}` : '.'}
            {wo.hold.reason !== 'parts' ? ' It stays open until it goes back to their to-do, or you close it.'
              : openPickupFor(wo, allWorkOrders) ? ' The parts are ready at the depot: it goes back to their to-do once they collect them.'
              : ' Mark the parts ready at the depot: they collect them next working day, then it goes back to their to-do.'}</p>
          {wo.hold.reason !== 'parts' && (
            <Button size="sm" className="mt-2" onClick={() => { const undo = undoPoint(); actions.resumeWorkOrder(wo.id, 'Supervisor'); toast(`${wo.id} sent back to the operator`, { undo }); }}>Send back to their to-do</Button>
          )}
        </Notice>
      )}
      {!compact && wo.status === 'in_progress' && !fieldDone && !wo.hold && !wo.review && !wo.blocked && (
        <p className="text-[12.5px] text-ink-3">
          Waiting on {operators.find((o) => o.id === wo.assignedTo)?.name ?? 'the operator'} to finish the checklist
          {wo.checklist?.length ? ` (${wo.checklist.filter((c) => c.done).length}/${wo.checklist.length})` : ''}. It closes from the field app.
        </p>
      )}
      {/* One row, side by side: the next step first, then the quiet exceptions and cancel. */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Field: no separate Start work. The first checklist tick starts the task, so Complete simply waits (disabled)
            until the checklist is done. */}
        {((compact && (wo.status === 'assigned' || wo.status === 'in_progress')) || (!compact && wo.status === 'in_progress' && fieldDone)) && (
          <Button variant="primary" size={compact ? 'touch' : 'md'} className={compact ? 'flex-1' : ''} disabled={!!completeBlocker}
            aria-describedby={completeBlocker && !compact ? `blocker-${wo.id}` : undefined} title={completeBlocker ?? undefined} onClick={() => { setError(null); setMode('complete'); }}>
            Complete
          </Button>
        )}
        {/* Field only: the second way out of a task, besides Complete (pause, or flag that it can't be done). */}
        {/* Continue later: just leave; progress is kept and the task waits under Continue on the home. */}
        {compact && (wo.status === 'assigned' || wo.status === 'in_progress') && onLater && (
          <Button variant="secondary" size="touch" className="flex-1" onClick={onLater}>Continue later</Button>
        )}
        {!compact && wo.status === 'in_progress' && !fieldDone && !wo.review && (
          <Tooltip interactive content="The checklist isn't done in the field. You'll be asked why before it closes; the reason stays in the history."><Button variant="secondary" onClick={() => { setError(null); setMode('close'); }}>Close without evidence</Button></Tooltip>
        )}
        {/* While it waits for review, Close task / Send back above are the decision; no second way to cancel. */}
        {!compact && !wo.review && (
          <span><Tooltip interactive content="Stops this work order. You'll be asked for a reason first; nothing changes until you confirm."><Button variant="ghost" className="!text-critical hover:!bg-critical-soft" onClick={() => setMode('cancel')}>Cancel work order</Button></Tooltip></span>
        )}
      </div>
      {error && <p role="alert" className="text-[12.5px] text-critical">{error}</p>}
      {/* Under the buttons, centred: what's left (grey), then the way out when something stops the work. */}
      {/* Field: no 'steps left' line, it competed with the way out below; the checklist above already shows what's left. */}
      {completeBlocker && !compact && <p id={`blocker-${wo.id}`} className="-mt-1 text-center text-[12.5px] text-ink-3">{completeBlocker}</p>}
      {compact && onProblem && (wo.status === 'assigned' || wo.status === 'in_progress') && (
        <button type="button" onClick={onProblem} className="-mt-1 inline-flex min-h-11 items-center justify-center gap-1.5 self-center rounded-lg px-3 text-[14px] font-semibold text-navy active:bg-sunken">
          <IconAlert size={16} />Can’t complete it?
        </button>
      )}
    </div>
  );
}
