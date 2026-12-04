import { useMemo, useReducer } from 'react';
import { type AlarmDraft, defaultAlarmSettings } from '../../domain/alarm/factory';
import { clampRadius, earlyLeadMeters } from '../../domain/alarm/smartRadius';
import type { Alarm, AlarmSettings, Place, Recurrence, SoundId, TravelMode, VibrationId } from '../../domain/alarm/types';
import type { Preferences } from '../../domain/settings/types';
import type { SavedPlace } from '../../state/stores';

/**
 * Form state for creating/editing an alarm. Early warning is edited in minutes (what
 * users think in) and converted to metres for the selected travel mode.
 */
export interface DraftState {
  place: Place | null;
  savedPlaceId?: string;
  settings: AlarmSettings;
  earlyMinutes: number;
  saveAsFavourite: boolean;
}

type Action =
  | { type: 'place'; place: Place | null; savedPlaceId?: string; radiusM?: number; travelMode?: TravelMode }
  | { type: 'move'; coordinate: Place['coordinate'] }
  | { type: 'rename'; name: string }
  | { type: 'radius'; radiusM: number }
  | { type: 'mode'; mode: TravelMode }
  | { type: 'early'; enabled?: boolean; minutes?: number }
  | { type: 'sound'; sound: SoundId }
  | { type: 'vibration'; vibration: VibrationId }
  | { type: 'sleepMode'; on: boolean }
  | { type: 'recurrence'; recurrence: Recurrence | null }
  | { type: 'favourite'; on: boolean };

function withSettings(s: DraftState, patch: Partial<AlarmSettings>): DraftState {
  return { ...s, settings: { ...s.settings, ...patch } };
}

function reducer(s: DraftState, a: Action): DraftState {
  switch (a.type) {
    case 'place': {
      const next = { ...s, place: a.place, savedPlaceId: a.savedPlaceId };
      const mode = a.travelMode ?? s.settings.travelMode;
      return withSettings(next, {
        radiusM: a.radiusM ?? s.settings.radiusM,
        travelMode: mode,
        earlyWarning: { ...s.settings.earlyWarning, leadM: earlyLeadMeters(mode, s.earlyMinutes) },
      });
    }
    case 'move':
      // Moving the pin makes it a custom place, no longer the saved one.
      return s.place ? { ...s, place: { ...s.place, coordinate: a.coordinate, address: undefined }, savedPlaceId: undefined } : s;
    case 'rename':
      return s.place ? { ...s, place: { ...s.place, name: a.name } } : s;
    case 'radius':
      return withSettings(s, { radiusM: clampRadius(a.radiusM) });
    case 'mode':
      return withSettings(s, { travelMode: a.mode, earlyWarning: { ...s.settings.earlyWarning, leadM: earlyLeadMeters(a.mode, s.earlyMinutes) } });
    case 'early': {
      const minutes = a.minutes ?? s.earlyMinutes;
      return withSettings(
        { ...s, earlyMinutes: minutes },
        { earlyWarning: { enabled: a.enabled ?? s.settings.earlyWarning.enabled, leadM: earlyLeadMeters(s.settings.travelMode, minutes) } },
      );
    }
    case 'sound':
      return withSettings(s, { sound: a.sound });
    case 'vibration':
      return withSettings(s, { vibration: a.vibration });
    case 'sleepMode':
      return withSettings(s, { sleepMode: a.on });
    case 'recurrence':
      return withSettings(s, { recurrence: a.recurrence });
    case 'favourite':
      return { ...s, saveAsFavourite: a.on };
  }
}

export function initialDraft(prefs: Preferences, from: { alarm?: Alarm; place?: Omit<SavedPlace, 'id'> & { id?: string } }): DraftState {
  if (from.alarm) {
    return { place: from.alarm.place, savedPlaceId: from.alarm.savedPlaceId, settings: from.alarm.settings, earlyMinutes: prefs.earlyWarningMinutes, saveAsFavourite: false };
  }
  const settings = defaultAlarmSettings(prefs, { radiusM: from.place?.radiusM, travelMode: from.place?.travelMode });
  const place = from.place ? { name: from.place.name, address: from.place.address, coordinate: from.place.coordinate } : null;
  return { place, savedPlaceId: from.place?.id, settings, earlyMinutes: prefs.earlyWarningMinutes, saveAsFavourite: false };
}

export function useAlarmDraft(init: () => DraftState) {
  const [state, dispatch] = useReducer(reducer, undefined, init);
  const draft: AlarmDraft | null = useMemo(
    () => (state.place ? { place: state.place, settings: state.settings, savedPlaceId: state.savedPlaceId } : null),
    [state.place, state.settings, state.savedPlaceId],
  );
  return { state, dispatch, draft };
}

export type DraftDispatch = ReturnType<typeof useAlarmDraft>['dispatch'];
