import type { AlertType, Priority } from './types';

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
