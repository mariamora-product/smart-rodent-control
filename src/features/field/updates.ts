import { createStore } from '../../lib/store';

export type Push = { id: number; title: string; body: string; to: string };
export type Update = Push & { at: number; read: boolean };

/** The operator's recent updates (what each push said), kept so a missed notification can still be found. */
export const updatesStore = createStore<{ items: Update[] }>(() => ({ items: [] }), { key: 'src-field-updates', version: 1, pick: (s) => s });
export const addUpdate = (p: Push, read = false) => updatesStore.set((s) => ({ items: [{ ...p, at: Date.now(), read }, ...s.items].slice(0, 30) }));
/** Reset data starts the demo over: no old updates pointing at tasks that no longer exist. */
export const clearUpdates = () => updatesStore.replace({ items: [] });
