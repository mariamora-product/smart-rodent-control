import { createStore, useStore } from '../lib/store';
import { evaluateConditions, isOpenWorkOrder, severityFor, stationStatus, validateTransition } from '../domain/rules';
import { generateSeed } from '../domain/seed';
import { defaultChecklist } from '../domain/checklists';
import { isDayOff, nextWorkingStart, SHIFT_END } from '../domain/workdays';
import { fromLocalInputValue, LOCAL_TZ } from '../lib/time';

/** End of the next working day's shift: when a task that waits for depot parts is now due. */
const nextWorkingEnd = () => fromLocalInputValue(`${new Intl.DateTimeFormat('en-CA', { timeZone: LOCAL_TZ }).format(new Date(nextWorkingStart()))}T${SHIFT_END}`);
import type {
  Alert, AlertType, BlockReason, PartsPickup, HoldReason, RetryWhen, ReturnBy, ReviewReason, MaintenanceEntry, Operator, PartRequest, Priority, Reading, SparePart, Station, WorkOrder, WorkOrderStatus,
} from '../domain/types';

// ── spare parts ────────────────────────────────────────────────────────────

export const PART_LABEL: Record<SparePart, string> = {
  housing: 'Station housing',
  lid: 'Lid and lock',
  sensor: 'Sensor module',
  bait_insert: 'Bait insert',
  battery: 'Battery pack',
  antenna: 'Antenna',
  anchor: 'Anchor plate',
};
/** Order the operator sees them in: the station shell first, consumables last. */
export const PARTS: SparePart[] = ['housing', 'lid', 'sensor', 'antenna', 'battery', 'bait_insert', 'anchor'];
export const partsSummary = (r: Pick<PartRequest, 'items'>) => r.items.map((i) => `${i.qty}× ${PART_LABEL[i.part]}`).join(', ');
/** Simulated depot for the demo (SRC's parts store in the north of Antwerp). */
export const DEPOT = { name: 'SRC depot · Antwerp North', hours: '07:30–16:00', lat: 51.2465, lng: 4.4205 };

export const PICKUP_LABEL: Record<PartsPickup, string> = {
  depot: 'Collect at the depot',
  site: 'Delivered to the station',
  van: 'In your van tomorrow',
};

export const HOLD_LABEL: Record<HoldReason, string> = {
  parts: 'Waiting for parts',
  help: 'Needs a second person or equipment',
  no_access: 'No access to the station',
  other: 'Other reason',
};
/** The open pickup task a held task depends on (parts ready at the depot, not collected yet). */
export const openPickupFor = (w: WorkOrder, all: WorkOrder[]) =>
  all.find((p) => p.kind === 'pickup' && p.parentId === w.id && p.status !== 'completed' && p.status !== 'cancelled');
/**
 * Why a task is on hold, as shown in lists. Waiting for parts turns into "collect them" once the supervisor has them
 * ready at the depot: the task now depends on the operator's pickup task, not on the supervisor.
 */
export const holdLabel = (w: WorkOrder, all: WorkOrder[], who: 'field' | 'console' = 'field') => {
  const p = w.hold?.reason === 'parts' ? openPickupFor(w, all) : undefined;
  if (p) return who === 'field' ? 'Collect parts first' : 'Parts to collect';
  return w.hold ? HOLD_LABEL[w.hold.reason] : '';
};


export const BLOCK_LABEL: Record<BlockReason, string> = {
  no_access: 'Can’t get to it',
  unsafe: 'Not safe',
  out_of_time: 'Out of time',
};

export const RETURN_LABEL: Record<ReturnBy, string> = {
  later_today: 'Later today',
  next_visit: 'Next visit',
  parts: 'When parts arrive',
};

export const REVIEW_LABEL: Record<ReviewReason, string> = {
  missing: 'Station is missing',
  destroyed: 'Station is destroyed',
  not_needed: 'Not needed any more',
  other: 'Other reason',
};

/** The request still waiting for the supervisor, on an open work order. */
export const pendingParts = (w: WorkOrder) =>
  w.status !== 'completed' && w.status !== 'cancelled' ? w.partRequests?.find((r) => r.status === 'requested') : undefined;
/** Open work order whose latest parts are ready to collect. */
export const partsReady = (w: WorkOrder) =>
  w.status !== 'completed' && w.status !== 'cancelled' && !pendingParts(w) && !!w.partRequests?.some((r) => r.status === 'ready');

export type ResolutionAction = 'bait_refill' | 'battery_swap' | 'connectivity' | 'site_inspection' | 'other';

export const RESOLUTION_LABEL: Record<ResolutionAction, string> = {
  bait_refill: 'Refilled bait inserts',
  battery_swap: 'Replaced battery',
  connectivity: 'Restored connectivity',
  site_inspection: 'Inspected site & surroundings',
  other: 'Other',
};

export interface ActivityEvent {
  id: string;
  at: string;
  text: string;
  stationId?: string;
  workOrderId?: string;
  alertId?: string;
  kind: 'alert' | 'work_order' | 'demo' | 'system';
}

export interface OpsState {
  seededAt: string;
  stations: Station[];
  alerts: Alert[];
  workOrders: WorkOrder[];
  operators: Operator[];
  activity: ActivityEvent[];
  seq: { alert: number; wo: number; evt: number };
}

const SUPERVISOR = 'Supervisor';
const iso = (ms = Date.now()) => new Date(ms).toISOString();

function fresh(now = Date.now()): OpsState {
  const s = generateSeed(now);
  return {
    ...s,
    activity: [{ id: 'EV-1', at: s.seededAt, text: 'Station network synced', kind: 'system' }],
    // seq.wo is the last work order number used: new ones take the next.
    seq: { alert: s.alerts.length + 1, wo: Math.max(1002, ...s.workOrders.map((w) => Number(w.id.slice(3)) || 0)), evt: 2 },
  };
}

export const opsStore = createStore<OpsState>(() => fresh(), {
  key: 'src-ops-state',
  version: 14,
  pick: (s) => s,
  // Sensor timestamps are relative to when the network was seeded. After a long
  // break they would all read as hours without a check-in (offline), so a
  // session idle for more than 2 h starts again from a live, current network.
  maxIdleMs: 2 * 60 * 60 * 1000,
});

export const useOps = <U,>(sel: (s: OpsState) => U) => useStore(opsStore, sel);

/** Call before a change; the returned function puts the whole demo state back as it was (for a toast's Undo). */
export function undoPoint() {
  const before = opsStore.get();
  return () => opsStore.replace(before);
}

// ── helpers ────────────────────────────────────────────────────────────────

/** The next work order number: after the counter and after every id in use, so two ids can never collide. */
const nextWo = (s: Pick<OpsState, 'seq' | 'workOrders'>) =>
  1 + Math.max(s.seq.wo, ...s.workOrders.map((w) => Number(w.id.slice(3)) || 0));

function log(s: OpsState, e: Omit<ActivityEvent, 'id' | 'at'>, at = iso()): Pick<OpsState, 'activity' | 'seq'> {
  const id = `EV-${s.seq.evt}`;
  return { activity: [{ id, at, ...e }, ...s.activity].slice(0, 200), seq: { ...s.seq, evt: s.seq.evt + 1 } };
}

function withReading(st: Station, patch: Partial<Reading>, at = iso()): Station {
  const prev = st.readings[st.readings.length - 1];
  const r: Reading = { at, activityIndex: prev.activityIndex, baitPct: prev.baitPct, batteryPct: prev.batteryPct, ...patch };
  return {
    ...st,
    readings: [...st.readings, r],
    lastSeenAt: r.at,
    activityIndex: r.activityIndex,
    baitPct: r.baitPct,
    batteryPct: r.batteryPct,
  };
}

/** Open alerts raised for conditions that now fire but have no open alert yet. */
function raiseAlerts(s: OpsState, st: Station, now = Date.now()) {
  const alerts = [...s.alerts];
  let seq = s.seq.alert;
  const raised: Alert[] = [];
  for (const c of evaluateConditions(st, now)) {
    const open = alerts.some((a) => a.stationId === st.id && a.type === c.type && !a.resolvedAt);
    if (open) continue;
    const a: Alert = {
      id: `AL-${String(seq++).padStart(4, '0')}`, stationId: st.id, type: c.type, severity: severityFor(c),
      createdAt: iso(now), reason: c.reason, source: 'simulated_sensor',
    };
    alerts.push(a);
    raised.push(a);
  }
  return { alerts, raised, seq };
}

// ── actions ────────────────────────────────────────────────────────────────

export interface NewWorkOrder {
  stationId: string;
  alertId?: string;
  title: string;
  priority: Priority;
  assignedTo?: string;
  dueAt?: string;
  note?: string;
}

export type Result<T = void> = { ok: true; value: T } | { ok: false; error: string };

export const actions = {

  createWorkOrder(input: NewWorkOrder): Result<string> {
    const s = opsStore.get();
    if (!input.title.trim()) return { ok: false, error: 'Give the intervention a short title.' };
    if (!s.stations.some((x) => x.id === input.stationId)) return { ok: false, error: 'Unknown station.' };
    if (input.dueAt && new Date(input.dueAt).getTime() < Date.now() - 60_000)
      return { ok: false, error: 'Due date must be in the future.' };
    if (input.dueAt && isDayOff(input.dueAt))
      return { ok: false, error: 'Operators don’t work on Sundays. Pick another day.' };
    if (input.alertId) {
      const dup = s.workOrders.find((w) => w.alertId === input.alertId && isOpenWorkOrder(w));
      if (dup) return { ok: false, error: `This alert already has an open work order (${dup.id}).` };
    }
    const id = `WO-${nextWo(s)}`;
    const now = iso();
    const wo: WorkOrder = {
      id, stationId: input.stationId, alertId: input.alertId, title: input.title.trim(), priority: input.priority,
      assignedTo: input.assignedTo, status: input.assignedTo ? 'assigned' : 'new', createdAt: now, dueAt: input.dueAt,
      notes: input.note?.trim() ? [{ at: now, by: SUPERVISOR, text: input.note.trim() }] : [],
    };
    const op = s.operators.find((o) => o.id === input.assignedTo);
    opsStore.set((st) => ({
      workOrders: [wo, ...st.workOrders],
      alerts: st.alerts.map((a) => (a.id === input.alertId && !a.acknowledgedAt ? { ...a, acknowledgedAt: now } : a)),
      ...log({ ...st, seq: { ...st.seq, wo: nextWo(st) } }, {
        kind: 'work_order', workOrderId: id, stationId: input.stationId,
        text: `${id} created${op ? ` and assigned to ${op.name}` : ''}`,
      }),
    }));
    return { ok: true, value: id };
  },

  /** Change who does an open work order, or when, without changing its status. */
  updateWorkOrder(id: string, patch: { assignedTo?: string; dueAt?: string }, by = SUPERVISOR): Result {
    const s = opsStore.get();
    const wo = s.workOrders.find((w) => w.id === id);
    if (!wo) return { ok: false, error: 'Work order not found.' };
    if (!isOpenWorkOrder(wo)) return { ok: false, error: 'Only open work orders can be changed.' };
    const op = patch.assignedTo ? s.operators.find((o) => o.id === patch.assignedTo) : undefined;
    if (patch.assignedTo && !op) return { ok: false, error: 'Choose an operator.' };
    if (patch.dueAt && new Date(patch.dueAt).getTime() < Date.now() - 60_000) return { ok: false, error: 'Due date must be in the future.' };
    if (patch.dueAt && isDayOff(patch.dueAt)) return { ok: false, error: 'Operators don’t work on Sundays. Pick another day.' };
    const changes: string[] = [];
    if (op && patch.assignedTo !== wo.assignedTo) changes.push(`reassigned to ${op.name}`);
    if (patch.dueAt && patch.dueAt !== wo.dueAt) changes.push('due date changed');
    if (!changes.length) return { ok: false, error: 'Nothing changed.' };
    const next: WorkOrder = {
      ...wo,
      assignedTo: patch.assignedTo ?? wo.assignedTo,
      dueAt: patch.dueAt ?? wo.dueAt,
      status: wo.status === 'new' && patch.assignedTo ? 'assigned' : wo.status,
    };
    opsStore.set((st) => ({
      workOrders: st.workOrders.map((w) => (w.id === id ? next : w)),
      ...log(st, { kind: 'work_order', workOrderId: id, stationId: wo.stationId, text: `${id} ${changes.join(' and ')} by ${by}` }),
    }));
    return { ok: true, value: undefined };
  },

  transitionWorkOrder(
    id: string,
    to: WorkOrderStatus,
    opts: { assignee?: string; note?: string; by?: string; resolution?: ResolutionAction; withoutEvidence?: boolean } = {},
  ): Result {
    const s = opsStore.get();
    const wo = s.workOrders.find((w) => w.id === id);
    if (!wo) return { ok: false, error: 'Work order not found.' };
    const err = validateTransition(wo, to, opts);
    if (err) return { ok: false, error: err };

    const now = iso();
    const by = opts.by ?? SUPERVISOR;
    // Closing or cancelling ends any hold; the reason stays in the notes.
    const next: WorkOrder = { ...wo, status: to, ...(to === 'completed' || to === 'cancelled' ? { hold: undefined, review: undefined, blocked: undefined } : {}) };
    if (to === 'assigned') next.assignedTo = opts.assignee ?? wo.assignedTo;
    if (to === 'in_progress') next.startedAt = now;
    if (to === 'completed') next.completedAt = now;
    if (to === 'completed' && opts.withoutEvidence) next.closedWithoutEvidence = true;
    const noteText =
      to === 'completed' && opts.withoutEvidence ? `Closed without field evidence: ${opts.note!.trim()}`
      : to === 'completed' && opts.resolution ? (opts.note?.trim() ? `${RESOLUTION_LABEL[opts.resolution]} — ${opts.note.trim()}` : RESOLUTION_LABEL[opts.resolution]) : opts.note?.trim();
    if (noteText) next.notes = [...wo.notes, { at: now, by, text: noteText }];

    let stations = s.stations;
    let alerts = s.alerts;
    if (to === 'completed') {
      // Field action → maintenance history + the station's next (simulated) reading.
      stations = s.stations.map((st) => {
        if (st.id !== wo.stationId) return st;
        const entryKind: MaintenanceEntry['kind'] =
          opts.resolution === 'bait_refill' ? 'bait_refill'
          : opts.resolution === 'battery_swap' ? 'battery_swap'
          : opts.resolution === 'connectivity' ? 'repair' : 'inspection';
        const m: MaintenanceEntry = { at: now, kind: entryKind, by, note: `${wo.id}: ${opts.note?.trim() || (opts.resolution ? RESOLUTION_LABEL[opts.resolution] : wo.title)}` };
        const patch: Partial<Reading> =
          opts.resolution === 'bait_refill' ? { baitPct: 100 }
          : opts.resolution === 'battery_swap' ? { batteryPct: 100 } : {};
        const touchesDevice = opts.resolution && opts.resolution !== 'site_inspection' && opts.resolution !== 'other';
        const updated = touchesDevice ? withReading(st, patch, now) : st;
        return { ...updated, maintenance: [...st.maintenance, m] };
      });
      // Explicit rule: completing a work order resolves its linked alert. History is kept.
      if (wo.alertId) alerts = alerts.map((a) => (a.id === wo.alertId ? { ...a, resolvedAt: now, acknowledgedAt: a.acknowledgedAt ?? now } : a));
    }

    const op = s.operators.find((o) => o.id === next.assignedTo);
    const verb: Record<WorkOrderStatus, string> = {
      new: 'reopened', assigned: `assigned to ${op?.name ?? '—'}`, in_progress: 'started', completed: 'completed', cancelled: 'cancelled',
    };
    opsStore.set((st) => ({
      workOrders: st.workOrders.map((w) => (w.id === id ? next : w)),
      stations,
      alerts,
      ...log(st, { kind: 'work_order', workOrderId: id, stationId: wo.stationId, text: `${id} ${verb[to]} by ${by}` }),
    }));
    return { ok: true, value: undefined };
  },

  addNote(id: string, text: string, by = SUPERVISOR): Result {
    if (!text.trim()) return { ok: false, error: 'Note is empty.' };
    opsStore.set((s) => ({
      workOrders: s.workOrders.map((w) => (w.id === id ? { ...w, notes: [...w.notes, { at: iso(), by, text: text.trim() }] } : w)),
    }));
    return { ok: true, value: undefined };
  },

  toggleChecklistItem(woId: string, itemId: string, by: string) {
    opsStore.set((s) => ({
      workOrders: s.workOrders.map((w) => {
        if (w.id !== woId) return w;
        const alertType = s.alerts.find((a) => a.id === w.alertId)?.type as AlertType | undefined;
        const list = w.checklist ?? defaultChecklist(alertType);
        return {
          ...w,
          checklist: list.map((c) => (c.id === itemId ? { ...c, done: !c.done, doneAt: !c.done ? iso() : undefined, by: !c.done ? by : undefined } : c)),
          // Working on it again: whatever blocked it earlier is over.
          blocked: undefined,
        };
      }),
    }));
  },

  addPhoto(woId: string, dataUrl: string, by: string): Result {
    const wo = opsStore.get().workOrders.find((w) => w.id === woId);
    if (!wo) return { ok: false, error: 'Work order not found.' };
    if ((wo.photos?.length ?? 0) >= 3) return { ok: false, error: 'Up to 3 photos per task.' };
    const photo = { id: `ph-${Date.now()}`, at: iso(), by, dataUrl };
    opsStore.set((s) => ({ workOrders: s.workOrders.map((w) => (w.id === woId ? { ...w, photos: [...(w.photos ?? []), photo] } : w)) }));
    return { ok: true, value: undefined };
  },

  setStationOk(woId: string, ok: boolean) {
    opsStore.set((s) => ({ workOrders: s.workOrders.map((w) => (w.id === woId ? { ...w, stationOk: ok } : w)) }));
  },

  /** Fitted from the van (the usual case): logged on the task for restocking and the report. Nothing waits. */
  useParts(woId: string, items: { part: SparePart; qty: number }[], by: string): Result {
    const wo = opsStore.get().workOrders.find((w) => w.id === woId);
    if (!wo) return { ok: false, error: 'Work order not found.' };
    const picked = items.filter((i) => i.qty > 0);
    if (picked.length === 0) return { ok: false, error: 'Pick at least one part.' };
    const at = iso();
    const list = picked.map((i) => `${i.qty}× ${PART_LABEL[i.part]}`).join(', ');
    opsStore.set((s) => ({
      workOrders: s.workOrders.map((w) => (w.id === woId ? {
        ...w, partsUsed: [...(w.partsUsed ?? []), { at, by, items: picked }],
        status: w.status === 'assigned' ? 'in_progress' as const : w.status, startedAt: w.startedAt ?? at,
      } : w)),
      ...log(s, { kind: 'work_order', workOrderId: woId, stationId: wo.stationId, text: `${by} fitted ${list} from the van on ${woId}` }, at),
    }));
    return { ok: true, value: undefined };
  },

  requestParts(woId: string, items: { part: SparePart; qty: number }[], by: string): Result {
    const wo = opsStore.get().workOrders.find((w) => w.id === woId);
    if (!wo) return { ok: false, error: 'Work order not found.' };
    const picked = items.filter((i) => i.qty > 0);
    if (picked.length === 0) return { ok: false, error: 'Pick at least one part.' };
    if (wo.partRequests?.some((r) => r.status === 'requested')) return { ok: false, error: 'A request is already waiting.' };
    const req: PartRequest = { id: `PR-${Date.now()}`, at: iso(), by, items: picked, status: 'requested' };
    const list = picked.map((i) => `${i.qty}× ${PART_LABEL[i.part]}`).join(', ');
    opsStore.set((s) => ({
      // Asking for parts means the task can't be finished without them: it waits (on hold) from now on. The visit has
      // happened, so an assigned task starts. The rest of the checklist and photos stay open in the meantime.
      workOrders: s.workOrders.map((w) => (w.id === woId ? {
        // Needing parts means the station isn't in good condition.
        ...w, partRequests: [...(w.partRequests ?? []), req], stationOk: false,
        status: w.status === 'assigned' ? 'in_progress' as const : w.status, startedAt: w.startedAt ?? req.at,
        // Not in the van: the depot prepares them and the operator collects them first thing next working day, so the
        // task moves to the end of that day.
        dueAt: nextWorkingEnd(),
        blocked: undefined, hold: { reason: 'parts' as const, at: req.at, by },
      } : w)),
      ...log(s, { kind: 'work_order', workOrderId: woId, stationId: wo.stationId, text: `${by} requested parts from the depot for ${woId}: ${list} · on hold until collected` }),
    }));
    return { ok: true, value: undefined };
  },

  cancelPartRequest(woId: string, reqId: string, by: string): Result {
    const wo = opsStore.get().workOrders.find((w) => w.id === woId);
    if (!wo) return { ok: false, error: 'Work order not found.' };
    opsStore.set((s) => ({
      workOrders: s.workOrders.map((w) => (w.id === woId
        // No parts coming: nothing to wait for any more, so a parts hold ends with the request.
        ? { ...w, partRequests: (w.partRequests ?? []).map((r) => (r.id === reqId && r.status === 'requested' ? { ...r, status: 'cancelled' as const } : r)), ...(w.hold?.reason === 'parts' ? { hold: undefined } : {}) }
        : w)),
      ...log(s, { kind: 'work_order', workOrderId: woId, stationId: wo.stationId, text: `${by} cancelled the parts request for ${woId}` }),
    }));
    return { ok: true, value: undefined };
  },

  markPartsReady(woId: string, reqId: string, by = SUPERVISOR, pickup: PartsPickup = 'depot'): Result {
    const wo = opsStore.get().workOrders.find((w) => w.id === woId);
    if (!wo) return { ok: false, error: 'Work order not found.' };
    const at = iso();
    opsStore.set((s) => {
      // At the depot: collecting is its own stop, so it becomes a small task of its own for the same operator.
      const pickupTask: WorkOrder | null = pickup === 'depot' && wo.assignedTo ? {
        id: `WO-${nextWo(s)}`, kind: 'pickup', parentId: woId, partsRequestId: reqId, stationId: wo.stationId,
        // First stop of the next working day (operators start their day at the depot): a normal-priority errand, not
        // a copy of the station task's urgency.
        title: `Collect parts for ${woId}`, assignedTo: wo.assignedTo, priority: 'normal', status: 'assigned',
        createdAt: at, dueAt: nextWorkingStart(), notes: [],
      } : null;
      const workOrders = s.workOrders.map((w) => (w.id === woId
        ? {
          ...w,
          partRequests: (w.partRequests ?? []).map((r) => (r.id === reqId ? { ...r, status: 'ready' as const, readyAt: at, pickup } : r)),
          // Delivered or in the van: back to the to-do now. At the depot: once they're collected.
          ...(w.hold?.reason === 'parts' && !pickupTask ? { hold: undefined } : {}),
        }
        : w));
      return {
        workOrders: pickupTask ? [...workOrders, pickupTask] : workOrders,
        ...log({ ...s, seq: pickupTask ? { ...s.seq, wo: nextWo(s) } : s.seq }, { kind: 'work_order', workOrderId: woId, stationId: wo.stationId, text: `${by} marked parts ready for ${woId} (${PICKUP_LABEL[pickup].toLowerCase()})${pickupTask ? `: ${pickupTask.id} to collect them` : ''}` }, at),
      };
    });
    return { ok: true, value: undefined };
  },

  /** Pickup done: the parts are in the van, the station task goes back to the operator's to-do. */
  collectParts(pickupId: string, by: string): Result {
    const p = opsStore.get().workOrders.find((w) => w.id === pickupId);
    if (!p || p.kind !== 'pickup') return { ok: false, error: 'Pickup not found.' };
    const at = iso();
    opsStore.set((s) => ({
      workOrders: s.workOrders.map((w) => (w.id === pickupId
        ? { ...w, status: 'completed' as const, startedAt: w.startedAt ?? at, completedAt: at }
        : w.id === p.parentId && w.hold?.reason === 'parts' ? { ...w, hold: undefined } : w)),
      ...log(s, { kind: 'work_order', workOrderId: p.parentId, stationId: p.stationId, text: `${by} collected the parts for ${p.parentId}` }, at),
    }));
    return { ok: true, value: undefined };
  },

  /** The operator can't finish now. The task stays open (in progress) with the reason; the supervisor sees it. */
  holdWorkOrder(woId: string, reason: HoldReason, note: string, by: string, returnBy?: ReturnBy): Result {
    const wo = opsStore.get().workOrders.find((w) => w.id === woId);
    if (!wo) return { ok: false, error: 'Work order not found.' };
    if (wo.status !== 'in_progress') return { ok: false, error: 'Only a task in progress can be put on hold.' };
    if (reason === 'other' && !note.trim()) return { ok: false, error: 'Say what stopped the work.' };
    const at = iso();
    // "When can you come back?" moves the due time, so the supervisor's plan stays true.
    const todayEnd = fromLocalInputValue(`${new Intl.DateTimeFormat('en-CA', { timeZone: LOCAL_TZ }).format(new Date())}T${SHIFT_END}`);
    const nextEnd = fromLocalInputValue(`${new Intl.DateTimeFormat('en-CA', { timeZone: LOCAL_TZ }).format(new Date(nextWorkingStart()))}T${SHIFT_END}`);
    const dueAt = returnBy === 'later_today' ? (Date.parse(todayEnd) > Date.now() ? todayEnd : nextEnd) : returnBy === 'next_visit' ? nextEnd : wo.dueAt;
    const text = `On hold: ${HOLD_LABEL[reason]}${returnBy ? ` · ${RETURN_LABEL[returnBy].toLowerCase()}` : ''}${note.trim() ? ` — ${note.trim()}` : ''}`;
    opsStore.set((s) => ({
      workOrders: s.workOrders.map((w) => (w.id === woId
        ? { ...w, dueAt, blocked: undefined, hold: { reason, returnBy, note: note.trim() || undefined, at, by }, notes: [...w.notes, { at, by, text }] }
        : w)),
      ...log(s, { kind: 'work_order', workOrderId: woId, stationId: wo.stationId, text: `${woId} on hold: ${HOLD_LABEL[reason]}` }, at),
    }));
    return { ok: true, value: undefined };
  },

  /**
   * Blocked today (no access, not safe, out of time): the task stays the operator's and moves to when they'll retry
   * (later today, or the next working day). It starts the task if it wasn't (the visit happened).
   */
  blockWorkOrder(woId: string, reason: BlockReason, retry: RetryWhen, note: string, by: string): Result {
    const wo = opsStore.get().workOrders.find((w) => w.id === woId);
    if (!wo) return { ok: false, error: 'Work order not found.' };
    if (!isOpenWorkOrder(wo)) return { ok: false, error: 'This task is already closed.' };
    const at = iso();
    const day = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: LOCAL_TZ }).format(new Date(ms));
    const todayEnd = fromLocalInputValue(`${day(Date.now())}T${SHIFT_END}`);
    const nextEnd = fromLocalInputValue(`${day(Date.parse(nextWorkingStart()))}T${SHIFT_END}`);
    const dueAt = retry === 'next_day' || Date.parse(todayEnd) <= Date.now() ? nextEnd : todayEnd;
    const text = `${BLOCK_LABEL[reason]} · retry ${retry === 'next_day' ? 'next working day' : 'later today'}${note.trim() ? ` — ${note.trim()}` : ''}`;
    opsStore.set((s) => ({
      workOrders: s.workOrders.map((w) => (w.id === woId
        ? { ...w, status: w.status === 'assigned' ? 'in_progress' as const : w.status, startedAt: w.startedAt ?? at, dueAt, hold: undefined,
            blocked: { reason, retry, note: note.trim() || undefined, at, by }, notes: [...w.notes, { at, by, text }] }
        : w)),
      ...log(s, { kind: 'work_order', workOrderId: woId, stationId: wo.stationId, text: `${woId} blocked: ${BLOCK_LABEL[reason]}` }, at),
    }));
    return { ok: true, value: undefined };
  },

  /** "It can't be done at all": the task leaves the operator's list and waits for the supervisor to close or send it back. */
  requestReview(woId: string, reason: ReviewReason, note: string, by: string): Result {
    const wo = opsStore.get().workOrders.find((w) => w.id === woId);
    if (!wo) return { ok: false, error: 'Work order not found.' };
    if (!isOpenWorkOrder(wo)) return { ok: false, error: 'This task is already closed.' };
    if (!note.trim()) return { ok: false, error: 'Say what you found, for your supervisor.' };
    const at = iso();
    opsStore.set((s) => ({
      workOrders: s.workOrders.map((w) => (w.id === woId
        ? { ...w, hold: undefined, blocked: undefined, review: { reason, note: note.trim(), at, by }, notes: [...w.notes, { at, by, text: `Can't be done: ${REVIEW_LABEL[reason]} — ${note.trim()}` }] }
        : w)),
      ...log(s, { kind: 'work_order', workOrderId: woId, stationId: wo.stationId, text: `${woId} needs review: ${REVIEW_LABEL[reason]}` }, at),
    }));
    return { ok: true, value: undefined };
  },

  /** Supervisor disagrees: the task goes back to the operator's to-do. */
  sendBackFromReview(woId: string, by = SUPERVISOR): Result {
    const wo = opsStore.get().workOrders.find((w) => w.id === woId);
    if (!wo?.review) return { ok: false, error: 'This task is not waiting for review.' };
    opsStore.set((s) => ({
      workOrders: s.workOrders.map((w) => (w.id === woId ? { ...w, review: undefined } : w)),
      ...log(s, { kind: 'work_order', workOrderId: woId, stationId: wo.stationId, text: `${by} sent ${woId} back to the operator` }),
    }));
    return { ok: true, value: undefined };
  },

  resumeWorkOrder(woId: string, by: string): Result {
    const wo = opsStore.get().workOrders.find((w) => w.id === woId);
    if (!wo?.hold) return { ok: false, error: 'This task is not on hold.' };
    opsStore.set((s) => ({
      workOrders: s.workOrders.map((w) => (w.id === woId ? { ...w, hold: undefined } : w)),
      ...log(s, { kind: 'work_order', workOrderId: woId, stationId: wo.stationId, text: `${by} resumed ${woId}` }),
    }));
    return { ok: true, value: undefined };
  },

  removePhoto(woId: string, photoId: string) {
    opsStore.set((s) => ({ workOrders: s.workOrders.map((w) => (w.id === woId ? { ...w, photos: (w.photos ?? []).filter((p) => p.id !== photoId) } : w)) }));
  },

  // ── Demo scenarios (clearly labelled in the UI) ──────────────────────────

  demoHighActivity(): string | null {
    const s = opsStore.get();
    const now = Date.now();
    const target =
      s.stations.find((x) => x.area === 'Historic Centre' && stationStatus(x, now) === 'healthy') ??
      s.stations.find((x) => x.district === 'Antwerpen' && stationStatus(x, now) === 'healthy');
    if (!target) return null;
    const level = Math.min(100, Math.max(75, Math.round(target.activityBaseline * 3.2)));
    // Three readings, 10 minutes apart, ramping up.
    let st = target;
    [0.55, 0.8, 1].forEach((f, i) => {
      st = withReading(st, { activityIndex: Math.round(level * f) }, iso(now - (2 - i) * 10 * 60_000));
    });
    return this._apply(st, `Sensor: high activity at ${st.name}`);
  },

  demoBaitLow(): string | null {
    const s = opsStore.get();
    const now = Date.now();
    const target = s.stations.find((x) => x.district === 'Borgerhout' && stationStatus(x, now) === 'healthy')
      ?? s.stations.find((x) => stationStatus(x, now) === 'healthy');
    if (!target) return null;
    return this._apply(withReading(target, { baitPct: 7 }), `Sensor: bait low at ${target.name}`);
  },

  demoOffline(): string | null {
    const s = opsStore.get();
    const now = Date.now();
    const target = s.stations.find((x) => x.district === 'Deurne' && stationStatus(x, now) === 'healthy')
      ?? s.stations.find((x) => stationStatus(x, now) === 'healthy');
    if (!target) return null;
    // Demo shortcut (documented): drop the last 7 h of check-ins to simulate silence.
    const cutoff = now - 7 * 3_600_000;
    const readings = target.readings.filter((r) => new Date(r.at).getTime() <= cutoff);
    const last = readings[readings.length - 1];
    const st: Station = { ...target, readings, lastSeenAt: last.at, baitPct: last.baitPct, batteryPct: last.batteryPct, activityIndex: last.activityIndex };
    return this._apply(st, `Sensor: ${st.name} stopped reporting`);
  },

  _apply(st: Station, text: string): string {
    const s = opsStore.get();
    const stations = s.stations.map((x) => (x.id === st.id ? st : x));
    const { alerts, raised, seq } = raiseAlerts(s, st);
    opsStore.set({
      stations, alerts,
      ...log({ ...s, seq: { ...s.seq, alert: seq } }, { kind: 'demo', text, stationId: st.id, alertId: raised[0]?.id }),
    });
    return st.id;
  },

  resetDemo() {
    opsStore.replace(fresh());
  },
};
