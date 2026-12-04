import { REGION_BUDGET } from '../../config/constants';
import { rearmDistanceM } from '../alarm/reducer';
import type { Alarm } from '../alarm/types';
import type { LatLng } from '../geo/types';
import { approachRadiusM, arrivalRadiusM, earlyRadiusM, hasPendingEarlyWarning, ringId } from './rings';

export interface PlannedRegion {
  id: string;
  center: LatLng;
  radiusM: number;
  notifyOnEnter: boolean;
  notifyOnExit: boolean;
}

export interface RegionPlan {
  /** OS geofences (Android GeofencingClient / iOS region monitoring). */
  geofences: PlannedRegion[];
  /** iOS location-triggered backup notifications (one per one-off arrival ring). */
  backups: PlannedRegion[];
}

export interface RegionPlanOptions {
  budget?: number;
  includeBackups: boolean;
}

const region = (alarm: Alarm, kind: 'arrival' | 'early' | 'approach', radiusM: number, enter: boolean, exit: boolean): PlannedRegion => ({
  id: ringId(alarm.id, kind),
  center: alarm.place.coordinate,
  radiusM: Math.round(radiusM),
  notifyOnEnter: enter,
  notifyOnExit: exit,
});

/**
 * Chooses which OS regions to register. Regions are allocated by importance within the
 * platform budget: arrival rings first (they alone can ring the alarm without our code
 * running), then iOS backups, approach rings (start precise tracking), early rings.
 * The output is deterministic so the engine can diff it and skip redundant re-registration.
 */
export function planRegions(alarms: Alarm[], options: RegionPlanOptions): RegionPlan {
  const budget = options.budget ?? REGION_BUDGET;
  const armed = alarms.filter((a) => a.runtime.status === 'armed').sort((a, b) => a.createdAt - b.createdAt);

  const arrivals: PlannedRegion[] = [];
  const backups: PlannedRegion[] = [];
  const approaches: PlannedRegion[] = [];
  const earlies: PlannedRegion[] = [];

  for (const alarm of armed) {
    if (alarm.runtime.awaitingExit) {
      // Recurring alarm after a ring: only need to know when the user has left. The
      // larger radius builds the re-arm hysteresis into the geofence itself.
      arrivals.push(region(alarm, 'arrival', rearmDistanceM(alarm), false, true));
      continue;
    }
    arrivals.push(region(alarm, 'arrival', arrivalRadiusM(alarm), true, false));
    if (options.includeBackups && !alarm.settings.recurrence) {
      backups.push(region(alarm, 'arrival', arrivalRadiusM(alarm), true, false));
    }
    approaches.push(region(alarm, 'approach', approachRadiusM(alarm), true, true));
    if (hasPendingEarlyWarning(alarm)) earlies.push(region(alarm, 'early', earlyRadiusM(alarm), true, false));
  }

  let remaining = budget;
  const take = (list: PlannedRegion[]) => {
    const taken = list.slice(0, Math.max(0, remaining));
    remaining -= taken.length;
    return taken;
  };
  const geofenceArrivals = take(arrivals);
  const plannedBackups = take(backups);
  const geofences = [...geofenceArrivals, ...take(approaches), ...take(earlies)];
  return { geofences, backups: plannedBackups };
}
