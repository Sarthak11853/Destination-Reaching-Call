import { STORAGE } from '../config/constants';
import type { Alarm, HistoryEntry, Place, TravelMode } from '../domain/alarm/types';
import { DEFAULT_PREFERENCES, type Preferences } from '../domain/settings/types';
import { newId } from '../lib/id';
import { createPersistentStore } from './createPersistentStore';

/**
 * Application state. Each store is one small JSON document; together they are a few
 * kilobytes even for heavy users (history and saved places are capped).
 * Alarms are written only by the MonitoringEngine — UI code calls the engine, never
 * mutates alarms directly — so alarm state has a single writer.
 */

export interface AlarmsState {
  alarms: Alarm[];
}
export const alarmsPersistence = createPersistentStore<AlarmsState>({
  key: 'nearyet/alarms',
  version: 1,
  initial: () => ({ alarms: [] }),
  saveMode: 'manual',
});

export interface SavedPlace extends Place {
  id: string;
  radiusM?: number;
  travelMode?: TravelMode;
  createdAt: number;
  lastUsedAt: number | null;
  useCount: number;
}

export interface PlacesState {
  places: SavedPlace[];
}
export const placesPersistence = createPersistentStore<PlacesState>({
  key: 'nearyet/places',
  version: 1,
  initial: () => ({ places: [] }),
  saveMode: 'auto',
});

export interface HistoryState {
  entries: HistoryEntry[];
}
export const historyPersistence = createPersistentStore<HistoryState>({
  key: 'nearyet/history',
  version: 1,
  initial: () => ({ entries: [] }),
  saveMode: 'auto',
});

export interface PreferencesState {
  prefs: Preferences;
}
export const preferencesPersistence = createPersistentStore<PreferencesState>({
  key: 'nearyet/preferences',
  version: 2,
  initial: () => ({ prefs: DEFAULT_PREFERENCES }),
  // v1 → v2 added preferences; keep the user's choices and fill in the new defaults.
  migrate: (data, from) => (from === 1 ? { prefs: { ...DEFAULT_PREFERENCES, ...(data as Partial<PreferencesState>).prefs } } : null),
  saveMode: 'auto',
});

const ALL = [alarmsPersistence, placesPersistence, historyPersistence, preferencesPersistence];

export const hydrateAll = () => Promise.all(ALL.map((p) => p.hydrate())).then(() => undefined);
export const resetAll = () => Promise.all(ALL.map((p) => p.reset())).then(() => undefined);

// ── Small, intention-revealing mutations for the non-alarm stores ─────────────

export const placesActions = {
  save(place: Omit<SavedPlace, 'id' | 'createdAt' | 'lastUsedAt' | 'useCount'>): SavedPlace {
    const saved: SavedPlace = { ...place, id: newId('p_'), createdAt: Date.now(), lastUsedAt: null, useCount: 0 };
    placesPersistence.store.setState((s) => ({ places: [saved, ...s.places].slice(0, STORAGE.savedPlacesLimit) }));
    return saved;
  },
  update(id: string, patch: Partial<Omit<SavedPlace, 'id'>>) {
    placesPersistence.store.setState((s) => ({ places: s.places.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));
  },
  remove(id: string) {
    placesPersistence.store.setState((s) => ({ places: s.places.filter((p) => p.id !== id) }));
  },
  markUsed(id: string) {
    placesPersistence.store.setState((s) => ({
      places: s.places.map((p) => (p.id === id ? { ...p, lastUsedAt: Date.now(), useCount: p.useCount + 1 } : p)),
    }));
  },
};

export const historyActions = {
  add(entry: HistoryEntry) {
    historyPersistence.store.setState((s) => ({ entries: [entry, ...s.entries].slice(0, STORAGE.historyLimit) }));
  },
  remove(id: string) {
    historyPersistence.store.setState((s) => ({ entries: s.entries.filter((e) => e.id !== id) }));
  },
  clear() {
    historyPersistence.store.setState({ entries: [] });
  },
};

export const preferencesActions = {
  update(patch: Partial<Preferences>) {
    preferencesPersistence.store.setState((s) => ({ prefs: { ...s.prefs, ...patch } }));
  },
};
