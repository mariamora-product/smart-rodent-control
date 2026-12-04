// Core domain types. Every entity carries an explicit provenance so the UI
// can never mix official records with simulated telemetry without a label.

/** Antwerp's official districts used in the demo. */
export type District = 'Antwerpen' | 'Berchem' | 'Borgerhout' | 'Deurne' | 'Merksem' | 'Hoboken' | 'Wilrijk';
export const DISTRICTS: District[] = ['Antwerpen', 'Berchem', 'Borgerhout', 'Deurne', 'Merksem', 'Hoboken', 'Wilrijk'];

export type StationStatus = 'offline' | 'critical' | 'attention' | 'healthy';

/** Provenance tags rendered verbatim in the UI. */
export type Provenance = 'simulated_iot' | 'nyc_open_data' | 'derived';

export interface Reading {
  /** ISO timestamp (UTC). */
  at: string;
  /** Synthetic 0–100 index from motion-sensor triggers. NOT a rat count. */
  activityIndex: number;
  /** Assumed liquid-level sensor reading, 0–100 % of the 1.1 L capacity. */
  baitPct: number;
  batteryPct: number;
}

export interface MaintenanceEntry {
  at: string;
  kind: 'bait_refill' | 'battery_swap' | 'inspection' | 'repair';
  by: string;
  note?: string;
}

export interface Station {
  id: string; // e.g. SRC-ANR-014
  name: string;
  lat: number;
  lng: number;
  district: District;
  /** Recognisable neighbourhood within the district. */
  area: string;
  installedAt: string;
  lastSeenAt: string;
  /** Latest values, mirrored from readings[readings.length - 1]. */
  batteryPct: number;
  baitPct: number;
  activityIndex: number;
  /** 7-day mean activity, used as the baseline for "abnormal activity". */
  activityBaseline: number;
  readings: Reading[];
  maintenance: MaintenanceEntry[];
  provenance: 'simulated_iot';
}

export type AlertType = 'offline' | 'bait_low' | 'battery_low' | 'high_activity';
export type Severity = 'critical' | 'high' | 'medium' | 'low';

export interface Alert {
  id: string;
  stationId: string;
  type: AlertType;
  severity: Severity;
  createdAt: string;
  acknowledgedAt?: string;
  resolvedAt?: string;
  /** Human-readable explanation built from the rule that fired. */
  reason: string;
  source: 'simulated_sensor';
}

export type WorkOrderStatus = 'new' | 'assigned' | 'in_progress' | 'completed' | 'cancelled';
export type Priority = 'urgent' | 'high' | 'normal' | 'low';

export interface WorkOrderNote {
  at: string;
  by: string;
  text: string;
}

export interface WorkOrder {
  id: string; // WO-1001
  stationId: string;
  alertId?: string;
  title: string;
  assignedTo?: string; // operator id
  priority: Priority;
  status: WorkOrderStatus;
  createdAt: string;
  dueAt?: string;
  startedAt?: string;
  completedAt?: string;
  notes: WorkOrderNote[];
  /** Field checklist, created from the task type the first time it's used. */
  checklist?: ChecklistItem[];
  /** Photo evidence from the field app (downscaled JPEG data URLs). */
  photos?: WorkOrderPhoto[];
  /** Closed from the console before the field checklist was complete; the reason is in the notes. */
  closedWithoutEvidence?: boolean;
  /** Field answer to "Is the station in good condition?" (undefined = not checked yet). */
  stationOk?: boolean;
  /** Spare parts the operator asked for; the supervisor marks them ready to collect. */
  partRequests?: PartRequest[];
  /** Spare parts the operator fitted from their van stock (the usual case): recorded for restocking and the client report. */
  partsUsed?: PartsUsed[];
  /** Finish later: paused for a reason that clears (parts, access…). Still open; leaves today's to-do until resumed. */
  hold?: WorkOrderHold;
  /** Can't be done at all (station missing, destroyed…): the operator sent it to the supervisor to decide. */
  review?: WorkOrderReview;
  /** Blocked today (no access, not safe, out of time): still the operator's, rescheduled by them. */
  blocked?: WorkOrderBlock;
  /** 'pickup': collect spare parts at the depot for another task (parentId). Not station work: kept out of work metrics. */
  kind?: 'pickup';
  parentId?: string;
  partsRequestId?: string;
}

/** Waiting on someone else: parts from the supervisor, or a second person / equipment. Leaves the to-do until resolved. */
export type HoldReason = 'parts' | 'help' | 'no_access' | 'other';

export type BlockReason = 'no_access' | 'unsafe' | 'out_of_time';
export type RetryWhen = 'later_today' | 'next_day';

export interface WorkOrderBlock {
  reason: BlockReason;
  retry: RetryWhen;
  note?: string;
  at: string;
  by: string;
}
export type ReturnBy = 'later_today' | 'next_visit' | 'parts';

export interface WorkOrderHold {
  reason: HoldReason;
  returnBy?: ReturnBy;
  note?: string;
  at: string;
  by: string;
}

export type ReviewReason = 'missing' | 'destroyed' | 'not_needed' | 'other';

export interface WorkOrderReview {
  reason: ReviewReason;
  note: string;
  at: string;
  by: string;
}

export type PartsPickup = 'depot' | 'site' | 'van';

export type SparePart = 'housing' | 'lid' | 'sensor' | 'antenna' | 'battery' | 'bait_insert' | 'anchor';

export interface PartsUsed {
  at: string;
  by: string;
  items: { part: SparePart; qty: number }[];
}

export interface PartRequest {
  id: string; // PR-…
  at: string;
  by: string;
  items: { part: SparePart; qty: number }[];
  status: 'requested' | 'ready' | 'cancelled';
  readyAt?: string;
  /** Where the operator gets them, chosen by the supervisor when marking them ready. */
  pickup?: PartsPickup;
}

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
  doneAt?: string;
  by?: string;
}

export interface WorkOrderPhoto {
  id: string;
  at: string;
  by: string;
  dataUrl: string;
  /** Demo seed image, part of the simulated SRC data (see About). Lets a real deployment drop them. */
  sample?: boolean;
}

export interface Operator {
  id: string;
  name: string;
  initials: string;
  /** Districts this operator covers. */
  zone: District[];
}

/**
 * Public rat-control record (VMM, Flanders Environment Agency, via GBIF).
 * A record means a trapper observed or controlled an animal at a place and date.
 * It is NOT a population count, and coverage is mainly along watercourses.
 */
export interface PublicRecord {
  id: string;
  lat: number;
  lng: number;
  date: string; // ISO
  species: string;
  individualCount?: number;
  source: 'VMM via GBIF';
}
