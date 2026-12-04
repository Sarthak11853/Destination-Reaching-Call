import { createAlarm, defaultAlarmSettings } from '../alarm/factory';
import { clockAt, type Clock } from '../alarm/recurrence';
import type { Alarm, AlarmSettings } from '../alarm/types';
import { destinationPoint } from '../geo/geo';
import type { LatLng, LocationFix } from '../geo/types';
import { DEFAULT_PREFERENCES } from '../settings/types';

export const DEST: LatLng = { latitude: 51.5007, longitude: -0.1246 };
/** Wednesday 2026-12-02 08:30 local time. */
export const T0 = new Date(2026, 11, 2, 8, 30, 0).getTime();

export function makeAlarm(settings: Partial<AlarmSettings> = {}, now = T0): Alarm {
  return createAlarm(
    { place: { name: 'Westminster', coordinate: DEST }, settings: { ...defaultAlarmSettings(DEFAULT_PREFERENCES), radiusM: 1000, ...settings } },
    'a1',
    now,
  );
}

/** A fix `meters` north of the destination. */
export function fixAt(meters: number, opts: Partial<LocationFix> = {}, now = T0): LocationFix {
  const p = destinationPoint(DEST, 0, meters);
  return { ...p, accuracyM: 10, speedMps: 20, timestamp: now, ...opts };
}

export const clock = (now = T0): Clock => clockAt(now);
