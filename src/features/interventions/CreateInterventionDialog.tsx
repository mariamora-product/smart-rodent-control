import { useEffect, useMemo, useState } from 'react';
import { ALERT_DEFAULT_TITLE, ALERT_LABEL, DUE_HOURS, PRIORITY_OPTIONS } from '../../domain/labels';
import { isOpenWorkOrder, suggestedPriority } from '../../domain/rules';
import type { Priority } from '../../domain/types';
import { fromLocalInputValue, toLocalInputValue } from '../../lib/time';
import { workingDue } from '../../domain/workdays';
import { actions, useOps } from '../../state/ops';
import { Button, Dialog, Field, Input, Select, SeverityBadge, SourceTag, Textarea } from '../../ui/primitives';
import { toast } from '../../ui/toast';

export interface CreateTarget { stationId: string; alertId?: string; title?: string; note?: string }

export function CreateInterventionDialog({ target, onClose, onCreated }: {
  target: CreateTarget | null; onClose: () => void; onCreated?: (id: string) => void;
}) {
  const station = useOps((s) => s.stations.find((x) => x.id === target?.stationId));
  const alert = useOps((s) => s.alerts.find((a) => a.id === target?.alertId));
  const operators = useOps((s) => s.operators);
  const workOrders = useOps((s) => s.workOrders);

  // Suggest an operator covering the station's district, with the lightest open load.
  const suggested = useMemo(() => {
    if (!station) return undefined;
    const load = (id: string) => workOrders.filter((w) => w.assignedTo === id && isOpenWorkOrder(w)).length;
    return [...operators].filter((o) => o.zone.includes(station.district)).sort((a, b) => load(a.id) - load(b.id))[0];
  }, [station, operators, workOrders]);

  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<Priority>('normal');
  const [assignee, setAssignee] = useState('');
  const [due, setDue] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    const p = alert ? suggestedPriority(alert.severity) : 'normal';
    setTitle(target.title ?? (alert ? ALERT_DEFAULT_TITLE[alert.type] : 'Routine station check'));
    setPriority(p);
    setAssignee(suggested?.id ?? '');
    setDue(toLocalInputValue(workingDue(new Date(Date.now() + DUE_HOURS[p] * 3_600_000).toISOString())));
    setNote(target.note ?? (alert ? `Raised from ${alert.id}: ${alert.reason}.` : ''));
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.stationId, target?.alertId, target?.title]);

  const load = (id: string) => workOrders.filter((w) => w.assignedTo === id && isOpenWorkOrder(w)).length;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!station) return;
    const r = actions.createWorkOrder({
      stationId: station.id, alertId: alert?.id, title, priority, assignedTo: assignee || undefined,
      dueAt: due ? fromLocalInputValue(due) : undefined, note,
    });
    if (!r.ok) return setError(r.error);
    toast(`${r.value} created${assignee ? ' and assigned' : ''}`, { action: { label: 'Open', href: `#/interventions/${r.value}` } });
    onCreated?.(r.value);
    onClose();
  };

  return (
    <Dialog
      open={!!target}
      onClose={onClose}
      title="Create intervention"
      description={station ? <>For <span className="font-medium text-ink-2">{station.name}</span> · {station.id}</> : undefined}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="create-wo">{assignee ? 'Create & assign' : 'Create'}</Button>
        </>
      }
    >
      <form id="create-wo" onSubmit={submit} className="flex flex-col gap-4">
        {alert && (
          <div className="flex items-start gap-3 rounded-lg border border-line bg-canvas px-3 py-2.5">
            <SeverityBadge severity={alert.severity} />
            <div className="min-w-0 flex-1 text-[13px]">
              <p className="font-medium">{ALERT_LABEL[alert.type]} <span className="font-normal text-ink-3">· {alert.id}</span></p>
              <p className="text-ink-3">{alert.reason}</p>
            </div>
            <SourceTag source="simulated" />
          </div>
        )}
        <Field label="Title">{(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={80} />}</Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Priority" hint={alert ? `Suggested from ${alert.severity} severity` : undefined}>
            {(id) => (
              <Select id={id} value={priority} onChange={(e) => {
                const p = e.target.value as Priority;
                setPriority(p);
                setDue(toLocalInputValue(workingDue(new Date(Date.now() + DUE_HOURS[p] * 3_600_000).toISOString())));
              }}>
                {PRIORITY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Due (Antwerp time)" hint="Mon–Sat. Sundays are days off.">{(id) => <Input id={id} type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />}</Field>
        </div>
        <Field label="Assign to" hint={suggested ? `Suggested: ${suggested.name} — covers ${station?.district}, lightest open load` : undefined}>
          {(id) => (
            <Select id={id} value={assignee} onChange={(e) => setAssignee(e.target.value)}>
              <option value="">Leave unassigned</option>
              {operators.map((o) => (
                <option key={o.id} value={o.id}>{o.name} · {o.zone.join(', ')} · {load(o.id)} open</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Note for the operator">{(id) => <Textarea id={id} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />}</Field>
        {error && <p role="alert" className="rounded-lg bg-critical-soft px-3 py-2 text-[13px] text-critical">{error}</p>}
      </form>
    </Dialog>
  );
}
