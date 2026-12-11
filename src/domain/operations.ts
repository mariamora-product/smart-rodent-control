import type { Alert, Operator, WorkOrder } from './types';
import { checklistDone } from './rules';

/** Operational metrics over completed work orders in a window. Pure, so it can be tested. */
export interface OperationsMetrics {
  completed: number;
  onTimePct: number | null;
  withEvidencePct: number | null;
  medianOnSiteMin: number | null;
  medianToStartH: number | null;
  /** Only work orders created from an alert can say how long dispatch took. */
  alertToOrder: { medianMin: number | null; n: number };
  byOperator: { op: Operator; completed: number; onTimePct: number | null }[];
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : null);
const onTime = (w: WorkOrder) => !w.dueAt || Date.parse(w.completedAt!) <= Date.parse(w.dueAt);

export function operationsMetrics(wos: WorkOrder[], alerts: Alert[], operators: Operator[], now: number, days = 14): OperationsMetrics {
  const from = now - days * 86_400_000;
  // Parts pickups are errands, not station work: they stay out of the work metrics.
  const done = wos.filter((w) => !w.kind && w.status === 'completed' && w.completedAt && Date.parse(w.completedAt) >= from);
  const dispatch = wos
    .filter((w) => w.alertId && Date.parse(w.createdAt) >= from)
    .map((w) => {
      const a = alerts.find((x) => x.id === w.alertId);
      return a ? (Date.parse(w.createdAt) - Date.parse(a.createdAt)) / 60_000 : null;
    })
    .filter((x): x is number => x !== null && x >= 0);
  return {
    completed: done.length,
    onTimePct: pct(done.filter(onTime).length, done.length),
    withEvidencePct: pct(done.filter((w) => checklistDone(w) && !w.closedWithoutEvidence).length, done.length),
    medianOnSiteMin: median(done.filter((w) => w.startedAt).map((w) => (Date.parse(w.completedAt!) - Date.parse(w.startedAt!)) / 60_000)),
    medianToStartH: median(done.filter((w) => w.startedAt).map((w) => (Date.parse(w.startedAt!) - Date.parse(w.createdAt)) / 3_600_000)),
    alertToOrder: { medianMin: median(dispatch), n: dispatch.length },
    byOperator: operators.map((op) => {
      const mine = done.filter((w) => w.assignedTo === op.id);
      return { op, completed: mine.length, onTimePct: pct(mine.filter(onTime).length, mine.length) };
    }),
  };
}
