import { useMemo } from 'react';
import { dedupePlaces, type LocalPlace } from '../../domain/places/localSearch';
import { useActiveAlarms, useHistory, useSavedPlaces } from '../../state/hooks';

/**
 * Every destination already on the phone, most relevant first: saved places, then
 * current alarms, then past trips (newest first). No extra storage — it is derived.
 */
export function useLocalPlaces(): LocalPlace[] {
  const saved = useSavedPlaces();
  const alarms = useActiveAlarms();
  const history = useHistory();
  return useMemo(
    () =>
      dedupePlaces([
        ...saved.map(
          (p): LocalPlace => ({ key: `s:${p.id}`, source: 'saved', name: p.name, address: p.address, coordinate: p.coordinate, savedPlaceId: p.id, radiusM: p.radiusM, travelMode: p.travelMode }),
        ),
        ...alarms.map((a): LocalPlace => ({ key: `a:${a.id}`, source: 'recent', ...a.place, radiusM: a.settings.radiusM, travelMode: a.settings.travelMode })),
        ...history.map((h): LocalPlace => ({ key: `h:${h.id}`, source: 'recent', ...h.place, radiusM: h.radiusM, travelMode: h.travelMode })),
      ]),
    [saved, alarms, history],
  );
}
