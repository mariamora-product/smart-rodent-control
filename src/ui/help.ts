/** One place for the short explanations shown in tooltips, so the same action reads the same everywhere. */
export const HELP = {
  createFromAlert: 'Creates a work order for this alert so an operator visits the station. Completing it closes the alert.',
  acknowledge: 'Marks the alert as seen without sending anyone. It stays open until a work order fixes it.',
} as const;
