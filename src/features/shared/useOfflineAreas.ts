import { useEffect, useMemo } from 'react';
import { useOnline } from '../../services/network/connectivity';
import { syncOfflineAreas } from '../../services/maps/offlineAreas';
import { useActiveAlarms } from '../../state/hooks';

const SETTLE_MS = 2_000;

/** While the app is open and online, keeps active destinations' maps downloaded. */
export function useOfflineAreas() {
  const alarms = useActiveAlarms();
  const online = useOnline();
  // Only destination and rings matter, not every runtime update.
  const signature = useMemo(() => alarms.map((a) => `${a.id}:${a.place.coordinate.latitude}:${a.place.coordinate.longitude}:${a.settings.radiusM}:${a.settings.earlyWarning.leadM}`).join('|'), [alarms]);

  useEffect(() => {
    if (!online) return;
    const t = setTimeout(() => void syncOfflineAreas(alarms), SETTLE_MS);
    return () => clearTimeout(t);
    // `alarms` is read when the timer fires; `signature` decides when to re-run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, online]);
}
