import type { AlertType, Priority, Severity } from './types';

export const ALERT_LABEL: Record<AlertType, string> = {
  offline: 'Station offline',
  bait_low: 'Bait low',
  battery_low: 'Battery low',
  high_activity: 'High activity',
};

export const ALERT_DEFAULT_TITLE: Record<AlertType, string> = {
  offline: 'Restore station connectivity',
  bait_low: 'Refill bait inserts',
  battery_low: 'Replace battery',
  high_activity: 'Investigate elevated activity',
};

/** Default due window per priority, in hours. */
export const DUE_HOURS: Record<Priority, number> = { urgent: 4, high: 12, normal: 48, low: 168 };

export const PRIORITY_OPTIONS: { value: Priority; label: string }[] = [
  { value: 'urgent', label: 'Urgent' },
  { value: 'high', label: 'High' },
  { value: 'normal', label: 'Normal' },
  { value: 'low', label: 'Low' },
];

/**
 * The one next step shown under an open alert, before anyone is sent. Same rules as the alert itself:
 * "high" means the reading is past its critical limit, so it can't wait for the routine round.
 */
export function alertSuggestion(type: AlertType, severity: Severity): string {
  const urgent = severity === 'high' || severity === 'critical';
  switch (type) {
    case 'offline': return 'Send an operator to check the antenna, battery and board.';
    case 'bait_low': return urgent ? 'Refill the bait in the next working day.' : 'Schedule a bait refill this week.';
    case 'battery_low': return urgent ? 'Replace the battery in the next working day.' : 'Swap the battery on the next visit.';
    case 'high_activity': return 'Inspect 20 m around the station for burrows, droppings and food sources.';
  }
}
