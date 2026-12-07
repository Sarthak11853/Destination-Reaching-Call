import { router } from 'expo-router';
import { Alert } from 'react-native';
import { type AlarmDraft, DRAFT_PROBLEM_TEXT, validateDraft } from '../../domain/alarm/factory';
import { isActiveAlarm } from '../../domain/alarm/reducer';
import { formatDistance } from '../../domain/geo/format';
import { distanceM } from '../../domain/geo/geo';
import type { LocationFix } from '../../domain/geo/types';
import { engine } from '../../engine';
import { getCurrentFix } from '../../services/location/locationPorts';
import { checkReadiness, worstStatus } from '../../services/readiness';
import { alarmsPersistence, placesActions, preferencesPersistence } from '../../state/stores';
import { haptics } from '../../ui/haptics';

/** Older positions can't say whether the user is already inside the radius. */
const FRESH_FIX_MS = 5 * 60_000;

const confirm = (title: string, message: string, ok: string) =>
  new Promise<boolean>((resolve) =>
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: ok, onPress: () => resolve(true) },
    ]),
  );

/**
 * The one path for activating an alarm (Create screen and one-tap Quick alarms):
 * validate → readiness gate → "already inside?" check → engine → Journey screen.
 * Returns false if the user needs to act first.
 */
export async function startAlarm(
  draft: AlarmDraft,
  opts: { currentFix?: LocationFix | null; replaceCurrentScreen?: boolean } = {},
): Promise<boolean> {
  const active = alarmsPersistence.store.getState().alarms.filter(isActiveAlarm).length;
  const problems = validateDraft(draft, active, true);
  if (problems.length) {
    haptics.warn();
    Alert.alert("Can't start this alarm", problems.map((p) => DRAFT_PROBLEM_TEXT[p]).join('\n'));
    return false;
  }

  const readiness = await checkReadiness();
  if (worstStatus(readiness) === 'blocking') {
    router.push('/readiness');
    return false;
  }

  // Bounded wait: with no signal the alarm still starts, and the OS geofence's initial
  // check covers the "already inside" case.
  const candidate = opts.currentFix ?? (await getCurrentFix({ timeoutS: 6 }));
  const fix = candidate && Date.now() - candidate.timestamp <= FRESH_FIX_MS ? candidate : null;
  if (fix) {
    const d = distanceM(fix, draft.place.coordinate);
    if (d <= draft.settings.radiusM) {
      const units = preferencesPersistence.store.getState().prefs.units;
      const ok = await confirm(
        "You're already inside the radius",
        `You're ${formatDistance(d, units)} from ${draft.place.name}, within the ${formatDistance(draft.settings.radiusM, units)} radius, so the alarm would ring right away. Choose a smaller radius, or start anyway.`,
        'Start anyway',
      );
      if (!ok) return false;
    }
  }

  try {
    const alarm = await engine.createAlarm(draft, fix);
    if (draft.savedPlaceId) placesActions.markUsed(draft.savedPlaceId);
    haptics.confirm();
    const journey = { pathname: '/journey/[id]', params: { id: alarm.id } } as const;
    if (opts.replaceCurrentScreen) router.replace(journey);
    else router.push(journey);
    return true;
  } catch (e) {
    haptics.warn();
    Alert.alert("Couldn't start the alarm", e instanceof Error ? e.message : 'Please try again.');
    return false;
  }
}
