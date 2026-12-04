import { createStore, type StoreApi } from 'zustand/vanilla';
import { asyncKeyValueStore, type KeyValueStore } from '../services/storage/keyValueStore';

/**
 * A zustand store backed by one JSON document with a schema version.
 *
 * Why not zustand's `persist` middleware? Two reasons that matter for an alarm app:
 *  1. Headless background boots must `await` hydration before acting; `hydrate()` here
 *     is an idempotent promise that every entry point can await.
 *  2. Some stores (alarms) must control *when* they hit disk: status changes are saved
 *     immediately, high-frequency distance updates are throttled by the engine.
 */
export interface PersistentStore<T extends object> {
  store: StoreApi<T>;
  hydrate(): Promise<void>;
  isHydrated(): boolean;
  /** Writes the current state now. Resolves when stored. */
  save(): Promise<void>;
  /** Restores defaults in memory and on disk. */
  reset(): Promise<void>;
}

interface Envelope<T> {
  v: number;
  data: T;
}

export interface PersistentStoreOptions<T extends object> {
  key: string;
  version: number;
  initial: () => T;
  /** Upgrade older documents. Return null to discard them. */
  migrate?: (data: unknown, fromVersion: number) => T | null;
  /** 'auto' saves after every change; 'manual' leaves saving to the owner. */
  saveMode: 'auto' | 'manual';
  storage?: KeyValueStore;
}

export function createPersistentStore<T extends object>(opts: PersistentStoreOptions<T>): PersistentStore<T> {
  const storage = opts.storage ?? asyncKeyValueStore;
  const store = createStore<T>()(() => opts.initial());
  let hydrated = false;
  let hydration: Promise<void> | null = null;
  let writing: Promise<void> = Promise.resolve();

  const save = () => {
    const snapshot: Envelope<T> = { v: opts.version, data: store.getState() };
    // Chain writes so an older snapshot can never land after a newer one.
    writing = writing.then(() => storage.setItem(opts.key, JSON.stringify(snapshot))).catch((e) => {
      console.warn(`[storage] failed to save ${opts.key}`, e);
    });
    return writing;
  };

  const hydrate = () => {
    hydration ??= (async () => {
      try {
        const raw = await storage.getItem(opts.key);
        if (raw) {
          const parsed = JSON.parse(raw) as Envelope<unknown>;
          const data =
            parsed.v === opts.version ? (parsed.data as T) : (opts.migrate?.(parsed.data, parsed.v) ?? null);
          if (data) store.setState({ ...opts.initial(), ...data }, true);
        }
      } catch (e) {
        // Corrupt data must never stop alarms from loading; fall back to defaults.
        console.warn(`[storage] could not read ${opts.key}; using defaults`, e);
      } finally {
        hydrated = true;
      }
      if (opts.saveMode === 'auto') store.subscribe(() => void save());
    })();
    return hydration;
  };

  return {
    store,
    hydrate,
    isHydrated: () => hydrated,
    save,
    reset: async () => {
      store.setState(opts.initial(), true);
      await writing;
      await storage.removeItem(opts.key);
    },
  };
}
