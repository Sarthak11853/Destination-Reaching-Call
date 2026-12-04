import { useIsFocused } from 'expo-router';
import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import type { LocationFix } from '../../domain/geo/types';
import { getCurrentFix } from '../../services/location/locationPorts';
import { toFix } from '../../services/location/toFix';
import { useAppActive } from './useAppActive';

export type LocationStatus = 'loading' | 'ready' | 'denied' | 'unavailable';

/**
 * The user's position for display. With `live`, a foreground-only watch runs while the
 * screen is focused and the app is visible — never in the background — so a map left
 * open in a pocket costs nothing once the screen locks.
 */
async function readOnce(): Promise<LocationFix | null | 'denied'> {
  const perm = await Location.getForegroundPermissionsAsync();
  return perm.granted ? getCurrentFix() : 'denied';
}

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
          setFix(f);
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
      sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, distanceInterval: 20, timeInterval: 5_000 }, (o) => {
        setFix(toFix(o));
        setStatus('ready');
      });
      if (cancelled) sub.remove();
    })().catch(() => setStatus('unavailable'));
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [live, focused, active]);

  return { fix, status, refresh };
}
