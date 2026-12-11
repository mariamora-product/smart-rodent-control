import { useSyncExternalStore } from 'react';

/**
 * Tiny dependency-free store (Zustand-style API) on top of React's
 * useSyncExternalStore, with versioned localStorage persistence.
 * Kept in-house deliberately: the app has one store and no middleware needs.
 */
export interface Store<T> {
  get: () => T;
  set: (partial: Partial<T> | ((s: T) => Partial<T>)) => void;
  subscribe: (fn: () => void) => () => void;
  replace: (next: T) => void;
}

export function createStore<T extends object>(
  init: () => T,
  persist?: {
    key: string;
    version: number;
    pick: (s: T) => Partial<T>;
    /** Discard saved state untouched for longer than this (ms) and start from a fresh seed. */
    maxIdleMs?: number;
  },
): Store<T> {
  let state = init();
  if (persist) {
    try {
      const raw = localStorage.getItem(persist.key);
      if (raw) {
        const parsed = JSON.parse(raw) as { v: number; t?: number; data: Partial<T> };
        const idle = Date.now() - (parsed.t ?? 0);
        const expired = persist.maxIdleMs !== undefined && idle > persist.maxIdleMs;
        if (parsed.v === persist.version && !expired) state = { ...state, ...parsed.data };
        else localStorage.removeItem(persist.key);
      }
    } catch {
      /* corrupt or unavailable storage → fall back to fresh seed */
    }
  }
  const subs = new Set<() => void>();
  // Another tab of the demo (console in one, field app in the other) changed the saved state: take it over live.
  if (persist && typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
      if (e.key !== persist.key || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue) as { v: number; data: Partial<T> };
        if (parsed.v !== persist.version) return;
        state = { ...state, ...parsed.data };
        subs.forEach((f) => f());
      } catch { /* ignore */ }
    });
  }
  const save = () => {
    if (!persist) return;
    try {
      localStorage.setItem(persist.key, JSON.stringify({ v: persist.version, t: Date.now(), data: persist.pick(state) }));
    } catch {
      /* quota / private mode: keep working in memory */
    }
  };
  return {
    get: () => state,
    set: (partial) => {
      const p = typeof partial === 'function' ? partial(state) : partial;
      state = { ...state, ...p };
      save();
      subs.forEach((f) => f());
    },
    replace: (next) => {
      state = next;
      save();
      subs.forEach((f) => f());
    },
    subscribe: (fn) => {
      subs.add(fn);
      return () => subs.delete(fn);
    },
  };
}

export function useStore<T, U>(store: Store<T>, selector: (s: T) => U): U {
  return useSyncExternalStore(store.subscribe, () => selector(store.get()));
}
