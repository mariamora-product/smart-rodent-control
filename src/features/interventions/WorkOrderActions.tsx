import { useState } from 'react';
import type { WorkOrder } from '../../domain/types';
import { actions, RESOLUTION_LABEL, useOps, type ResolutionAction } from '../../state/ops';
import { Button, Field, Select, Textarea } from '../../ui/primitives';
import { toast } from '../../ui/toast';
import { IconCheck, IconPlay } from '../../ui/icons';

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
export function WorkOrderActions({ wo, actor, compact, completeBlocker }: { wo: WorkOrder; actor: string; compact?: boolean; completeBlocker?: string | null }) {
  const operators = useOps((s) => s.operators);
  const alert = useOps((s) => s.alerts.find((a) => a.id === wo.alertId));
  const [mode, setMode] = useState<null | 'complete' | 'cancel'>(null);
  const [assignee, setAssignee] = useState(wo.assignedTo ?? '');
  const [note, setNote] = useState('');
  const [resolution, setResolution] = useState<ResolutionAction>(defaultResolution(alert?.type));
  const [error, setError] = useState<string | null>(null);
  const [triedComplete, setTriedComplete] = useState(false);

  const run = (to: Parameters<typeof actions.transitionWorkOrder>[1], extra: Parameters<typeof actions.transitionWorkOrder>[2] = {}, msg: string) => {
    const r = actions.transitionWorkOrder(wo.id, to, { by: actor, ...extra });
    if (!r.ok) return setError(r.error);
    setError(null);
    setMode(null);
    setNote('');
    toast(msg);
  };

  if (wo.status === 'completed' || wo.status === 'cancelled') return null;

  if (mode === 'complete')
    return (
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); run('completed', { note, resolution }, `${wo.id} completed`); }}>
        <Field label="What was done">
          {(id) => (
            <Select id={id} value={resolution} onChange={(e) => setResolution(e.target.value as ResolutionAction)}>
              {Object.entries(RESOLUTION_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Completion note" hint="Visible to the supervisor and kept in the station's maintenance history.">
          {(id) => <Textarea id={id} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Replaced both inserts, no damage to housing." autoFocus required />}
        </Field>
        {error && <p role="alert" className="text-[12.5px] text-critical">{error}</p>}
        <div className="flex gap-2">
          <Button type="submit" variant="primary" icon={<IconCheck />} className={compact ? 'h-11 flex-1 text-[15px]' : ''}>Mark completed</Button>
          <Button variant="ghost" onClick={() => { setMode(null); setError(null); }} className={compact ? 'h-11' : ''}>Back</Button>
        </div>
      </form>
    );

  if (mode === 'cancel')
    return (
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); run('cancelled', { note }, `${wo.id} cancelled`); }}>
        <Field label="Reason for cancelling">{(id) => <Textarea id={id} value={note} onChange={(e) => setNote(e.target.value)} autoFocus required />}</Field>
        {error && <p role="alert" className="text-[12.5px] text-critical">{error}</p>}
        <div className="flex gap-2">
          <Button type="submit" variant="danger">Cancel work order</Button>
          <Button variant="ghost" onClick={() => { setMode(null); setError(null); }}>Back</Button>
        </div>
      </form>
    );

  return (
    <div className="flex flex-col gap-3">
      {!compact && (wo.status === 'new' || wo.status === 'assigned') && (
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <Field label={wo.status === 'new' ? 'Assign to' : 'Reassign'}>
              {(id) => (
                <Select id={id} value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                  <option value="">Choose operator…</option>
                  {operators.map((o) => <option key={o.id} value={o.id}>{o.name} · {o.zone.join(', ')}</option>)}
                </Select>
              )}
            </Field>
          </div>
          <Button
            disabled={!assignee || assignee === wo.assignedTo}
            onClick={() => run('assigned', { assignee }, `${wo.id} assigned to ${operators.find((o) => o.id === assignee)?.name}`)}
          >
            {wo.status === 'new' ? 'Assign' : 'Reassign'}
          </Button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {wo.status === 'assigned' && (
          <Button variant="primary" icon={<IconPlay />} className={compact ? 'h-11 flex-1 text-[15px]' : ''} onClick={() => run('in_progress', {}, `${wo.id} started`)}>
            Start work
          </Button>
        )}
        {wo.status === 'in_progress' && (
          <Button variant="primary" icon={<IconCheck />} className={compact ? 'h-11 flex-1 text-[15px]' : ''} onClick={() => (completeBlocker ? setTriedComplete(true) : (setError(null), setMode('complete')))}>
            Complete…
          </Button>
        )}
        {!compact && <Button variant="ghost" onClick={() => setMode('cancel')}>Cancel work order…</Button>}
      </div>
      {error && <p role="alert" className="text-[12.5px] text-critical">{error}</p>}
      {triedComplete && completeBlocker && <p role="alert" className="text-[12.5px] text-critical">{completeBlocker}</p>}
    </div>
  );
}
