import { useStore } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import { isActiveAlarm } from '../domain/alarm/reducer';
import type { Alarm } from '../domain/alarm/types';
import { alarmsPersistence, historyPersistence, placesPersistence, preferencesPersistence } from './stores';

/** React bindings. Selectors keep re-renders to the components that need the data. */

export const usePreferences = () => useStore(preferencesPersistence.store, (s) => s.prefs);

export const useActiveAlarms = (): Alarm[] =>
  useStore(alarmsPersistence.store, useShallow((s) => s.alarms.filter(isActiveAlarm)));

export const useAlarm = (id: string | undefined): Alarm | undefined =>
  useStore(alarmsPersistence.store, (s) => s.alarms.find((a) => a.id === id));

export const useRingingAlarm = (): Alarm | undefined =>
  useStore(alarmsPersistence.store, (s) => s.alarms.find((a) => a.runtime.status === 'ringing'));

export const useSavedPlaces = () => useStore(placesPersistence.store, (s) => s.places);

export const useHistory = () => useStore(historyPersistence.store, (s) => s.entries);
