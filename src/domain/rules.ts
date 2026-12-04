import type {
  AlertType,
  Priority,
  Severity,
  Station,
  StationStatus,
  WorkOrder,
  WorkOrderStatus,
} from './types';

/**
 * Documented thresholds. Changing a number here changes station status,
 * alerts and the explanations shown in the UI — there is no other source.
 */
export const THRESHOLDS = {
  /** No check-in for this long → offline. Stations report every 30 min. */
  offlineAfterHours: 6,
  baitCriticalPct: 10,
  baitAttentionPct: 25,
  batteryCriticalPct: 10,
  batteryAttentionPct: 20,
  /** Activity vs. the station's own 7-day baseline. */
  activityCriticalRatio: 2.5,
  activityCriticalMin: 70,
  activityAttentionRatio: 1.8,
  activityAttentionMin: 45,
} as const;

export const STATUS_ORDER: StationStatus[] = ['offline', 'critical', 'attention', 'healthy'];

export interface Condition {
  type: AlertType;
  level: 'critical' | 'attention';
  reason: string;
}

const HOUR = 3_600_000;

export function hoursSince(iso: string, now: number): number {
  return (now - new Date(iso).getTime()) / HOUR;
}

/** Every rule that currently fires for a station, most severe first. */
export function evaluateConditions(s: Station, now: number): Condition[] {
  const t = THRESHOLDS;
  const out: Condition[] = [];
  const silentH = hoursSince(s.lastSeenAt, now);

  if (silentH >= t.offlineAfterHours) {
    out.push({
      type: 'offline',
      level: 'critical',
      reason: `No check-in for ${Math.floor(silentH)} h (threshold ${t.offlineAfterHours} h)`,
    });
    // Sensor values are stale once offline; don't raise alerts on them.
    return out;
  }

  if (s.baitPct <= t.baitCriticalPct) {
    out.push({ type: 'bait_low', level: 'critical', reason: `Bait at ${s.baitPct}% (≤ ${t.baitCriticalPct}%)` });
  } else if (s.baitPct <= t.baitAttentionPct) {
    out.push({ type: 'bait_low', level: 'attention', reason: `Bait at ${s.baitPct}% (≤ ${t.baitAttentionPct}%)` });
  }

  if (s.batteryPct <= t.batteryCriticalPct) {
    out.push({ type: 'battery_low', level: 'critical', reason: `Battery at ${s.batteryPct}% (≤ ${t.batteryCriticalPct}%)` });
  } else if (s.batteryPct <= t.batteryAttentionPct) {
    out.push({ type: 'battery_low', level: 'attention', reason: `Battery at ${s.batteryPct}% (≤ ${t.batteryAttentionPct}%)` });
  }

  const base = Math.max(s.activityBaseline, 1);
  const ratio = s.activityIndex / base;
  const ratioTxt = `${ratio.toFixed(1)}× its 7-day baseline (${Math.round(base)})`;
  if (ratio >= t.activityCriticalRatio && s.activityIndex >= t.activityCriticalMin) {
    out.push({ type: 'high_activity', level: 'critical', reason: `Activity index ${s.activityIndex}, ${ratioTxt}` });
  } else if (ratio >= t.activityAttentionRatio && s.activityIndex >= t.activityAttentionMin) {
    out.push({ type: 'high_activity', level: 'attention', reason: `Activity index ${s.activityIndex}, ${ratioTxt}` });
  }

  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'critical' ? -1 : 1));
}

export function stationStatus(s: Station, now: number): StationStatus {
  const c = evaluateConditions(s, now);
  if (c.some((x) => x.type === 'offline')) return 'offline';
  if (c.some((x) => x.level === 'critical')) return 'critical';
  if (c.length) return 'attention';
  return 'healthy';
}

export function severityFor(c: Condition): Severity {
  if (c.type === 'offline') return 'high';
  if (c.level === 'critical') return c.type === 'high_activity' ? 'critical' : 'high';
  return c.type === 'high_activity' ? 'medium' : 'low';
}

export const SEVERITY_RANK: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3 };

export function suggestedPriority(sev: Severity): Priority {
  return ({ critical: 'urgent', high: 'high', medium: 'normal', low: 'low' } as const)[sev];
}

// ── Work-order lifecycle ────────────────────────────────────────────────────

export const WO_TRANSITIONS: Record<WorkOrderStatus, WorkOrderStatus[]> = {
  new: ['assigned', 'cancelled'],
  assigned: ['in_progress', 'assigned', 'cancelled'],
  in_progress: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export function canTransition(wo: WorkOrder, to: WorkOrderStatus): boolean {
  return WO_TRANSITIONS[wo.status].includes(to);
}

/** Returns an error message, or null when the transition is valid. */
export function validateTransition(
  wo: WorkOrder,
  to: WorkOrderStatus,
  opts: { assignee?: string; note?: string; withoutEvidence?: boolean } = {},
): string | null {
  if (!canTransition(wo, to)) return `Can't move a ${label(wo.status)} work order to ${label(to)}.`;
  if (to === 'assigned' && !(opts.assignee ?? wo.assignedTo)) return 'Choose an operator before assigning.';
  if (to === 'in_progress' && !wo.assignedTo) return 'Assign an operator before starting work.';
  if (to === 'completed' && !opts.withoutEvidence && !checklistDone(wo))
    return 'Finish the field checklist first, or close without field evidence and give a reason.';
  // A finished checklist is the evidence, so a normal completion needs no note; closing without it needs a reason.
  if (to === 'completed' && opts.withoutEvidence && !opts.note?.trim()) return 'Say why this is closed without field evidence.';
  if (to === 'cancelled' && !opts.note?.trim()) return 'Add a reason for cancelling.';
  return null;
}

/** Every checklist step ticked in the field. No checklist yet means nothing was done on site. */
export const checklistDone = (wo: WorkOrder) => !!wo.checklist?.length && wo.checklist.every((c) => c.done);

export const isOpenWorkOrder = (wo: WorkOrder) => wo.status !== 'completed' && wo.status !== 'cancelled';

const label = (s: WorkOrderStatus) => s.replace('_', ' ');
