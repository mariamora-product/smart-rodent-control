import { LOCAL_TZ, fromLocalInputValue } from '../lib/time';

/**
 * Working calendar for field operators: Monday–Saturday. Sundays are days off,
 * so no due date may land on a Sunday; it moves to Monday at the start of the shift.
 * The field shift runs 08:30–17:00 Antwerp time; the demo data keeps every human action inside it.
 */
export const DAY_OFF = 'Sun';
export const SHIFT_START = '08:30';
export const SHIFT_END = '17:00';

const weekday = (d: Date) => new Intl.DateTimeFormat('en-GB', { timeZone: LOCAL_TZ, weekday: 'short' }).format(d);
const localDate = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: LOCAL_TZ }).format(d); // YYYY-MM-DD

export function isDayOff(iso: string | number | Date = Date.now()): boolean {
  return weekday(new Date(iso)) === DAY_OFF;
}

/** Next working day's start (Monday 08:30 when given a Sunday). */
export function nextWorkingStart(from: string | number | Date = Date.now()): string {
  const d = new Date(from);
  let probe = new Date(d.getTime() + 24 * 3_600_000);
  while (isDayOff(probe)) probe = new Date(probe.getTime() + 24 * 3_600_000);
  return fromLocalInputValue(`${localDate(probe)}T${SHIFT_START}`);
}

/** Shift a due date off a Sunday. Working-day dates are returned unchanged. */
export function workingDue(iso: string): string {
  return isDayOff(iso) ? nextWorkingStart(new Date(iso).getTime() - 24 * 3_600_000 + 1) : iso;
}
