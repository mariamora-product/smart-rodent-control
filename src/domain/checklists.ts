import type { AlertType, ChecklistItem } from './types';

/**
 * Field checklists per task type. Short, verb-first, in the order an operator
 * actually works at the station. Kept in one place so ops can tune them.
 */
const STEPS: Record<AlertType | 'routine', string[]> = {
  bait_low: [
    'Unlock and open the station',
    'Remove both empty inserts',
    'Fit two new inserts (1.1 L)',
    'Check the bait level reading updates',
    'Close and lock the lid',
  ],
  battery_low: [
    'Unlock and open the station',
    'Swap the 6000 mAh battery',
    'Confirm the board LED blinks',
    'Close and lock the lid',
  ],
  offline: [
    'Check the antenna is attached and undamaged',
    'Check battery charge and connector',
    'Power-cycle the board',
    'Confirm a new check-in on the station',
    'Close and lock the lid',
  ],
  high_activity: [
    'Inspect a 20 m radius for burrows and droppings',
    'Check bait consumption in both inserts',
    'Check the housing for gnaw damage',
    'Note food sources or waste nearby',
  ],
  routine: [
    'Inspect the housing and seal',
    'Check bait level in both inserts',
    'Test the motion sensor',
    'Close and lock the lid',
  ],
};

export function defaultChecklist(alertType?: AlertType): ChecklistItem[] {
  return STEPS[alertType ?? 'routine'].map((label, i) => ({ id: `c${i + 1}`, label, done: false }));
}
