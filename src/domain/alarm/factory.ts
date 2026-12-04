import { MAX_ACTIVE_ALARMS, RADIUS_LIMITS_M } from '../../config/constants';
import { isValidLatLng } from '../geo/geo';
import type { Preferences } from '../settings/types';
import { freshRuntime } from './reducer';
import { earlyLeadMeters } from './smartRadius';
import type { Alarm, AlarmSettings, Place, TravelMode } from './types';

export interface AlarmDraft {
  place: Place;
  settings: AlarmSettings;
  savedPlaceId?: string;
}

export function defaultAlarmSettings(prefs: Preferences, overrides: Partial<{ radiusM: number; travelMode: TravelMode }> = {}): AlarmSettings {
  const travelMode = overrides.travelMode ?? prefs.defaultTravelMode;
  return {
    radiusM: overrides.radiusM ?? prefs.defaultRadiusM,
    travelMode,
    earlyWarning: { enabled: prefs.earlyWarningEnabled, leadM: earlyLeadMeters(travelMode, prefs.earlyWarningMinutes) },
    sound: prefs.sound,
    vibration: prefs.vibration,
    sleepMode: prefs.sleepMode,
    recurrence: null,
  };
}

export type DraftProblem =
  | 'missingName'
  | 'invalidCoordinate'
  | 'radiusOutOfRange'
  | 'noRecurrenceDays'
  | 'tooManyActiveAlarms';

export const DRAFT_PROBLEM_TEXT: Record<DraftProblem, string> = {
  missingName: 'Give the destination a name.',
  invalidCoordinate: 'Choose a destination on the map.',
  radiusOutOfRange: `Radius must be between ${RADIUS_LIMITS_M.min} m and ${RADIUS_LIMITS_M.max / 1000} km.`,
  noRecurrenceDays: 'Pick at least one day for a repeating alarm.',
  tooManyActiveAlarms: `You can have up to ${MAX_ACTIVE_ALARMS} active alarms. Finish or cancel one first.`,
};

export function validateDraft(draft: AlarmDraft, activeAlarmCount: number, isNew: boolean): DraftProblem[] {
  const problems: DraftProblem[] = [];
  if (!draft.place.name.trim()) problems.push('missingName');
  if (!isValidLatLng(draft.place.coordinate)) problems.push('invalidCoordinate');
  const r = draft.settings.radiusM;
  if (!(r >= RADIUS_LIMITS_M.min && r <= RADIUS_LIMITS_M.max)) problems.push('radiusOutOfRange');
  if (draft.settings.recurrence && draft.settings.recurrence.days.length === 0) problems.push('noRecurrenceDays');
  if (isNew && activeAlarmCount >= MAX_ACTIVE_ALARMS) problems.push('tooManyActiveAlarms');
  return problems;
}

export function createAlarm(draft: AlarmDraft, id: string, now: number): Alarm {
  return {
    id,
    place: { ...draft.place, name: draft.place.name.trim() },
    settings: draft.settings,
    savedPlaceId: draft.savedPlaceId,
    runtime: freshRuntime(now),
    createdAt: now,
    updatedAt: now,
  };
}
