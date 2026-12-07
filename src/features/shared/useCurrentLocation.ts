import { useIsFocused } from 'expo-router';
import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import type { LocationFix } from '../../domain/geo/types';
import { getCurrentFix } from '../../services/location/locationPorts';
import { toFix } from '../../services/location/toFix';
import { useAppActive } from './useAppActive';

export type LocationStatus = 'loading' | 'ready' | 'denied' | 'unavailable';

/** Shows the last known position at once, then a fresh one (bounded wait). */
async function readOnce(): Promise<LocationFix | null | 'denied'> {
  const perm = await Location.getForegroundPermissionsAsync();
  return perm.granted ? getCurrentFix({ timeoutS: 10, maxCachedAgeS: 30 }) : 'denied';
}

/**
 * The user's position for display. With `live`, a foreground-only watch runs while the
 * screen is focused and the app is visible — never in the background, so it costs
 * nothing once the screen locks. The watch asks for GPS: Wi-Fi/cell positioning needs
 * internet on Android, and a few seconds of GPS with the screen on is cheap.
 */
export function useCurrentLocation({ live = false }: { live?: boolean } = {}) {
  const [fix, setFix] = useState<LocationFix | null>(null);
  const [status, setStatus] = useState<LocationStatus>('loading');
  const focused = useIsFocused();
  const active = useAppActive();

  const refresh = useCallback(
    () =>
      readOnce().then((f) => {
        if (f === 'denied') return setStatus('denied');
        if (f) {
          // Never replace a newer live fix with an older cached one.
          setFix((current) => (current && current.timestamp >= f.timestamp ? current : f));
          setStatus('ready');
        } else {
          setStatus((s) => (s === 'ready' ? s : 'unavailable'));
        }
      }),
    [],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!live || !focused || !active) return;
    let sub: Location.LocationSubscription | null = null;
    let cancelled = false;
    (async () => {
      const perm = await Location.getForegroundPermissionsAsync();
      if (!perm.granted || cancelled) return;
      sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, distanceInterval: 15, timeInterval: 4_000 }, (o) => {
        setFix(toFix(o));
        setStatus('ready');
      });
      if (cancelled) sub.remove();
    })().catch(() => setStatus((s) => (s === 'ready' ? s : 'unavailable')));
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [live, focused, active]);

  return { fix, status, refresh };
}
