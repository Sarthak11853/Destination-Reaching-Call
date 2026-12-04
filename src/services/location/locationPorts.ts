import * as Location from 'expo-location';
import type { PlannedRegion } from '../../domain/monitoring/regionPlanner';
import type { TrackingPlan } from '../../domain/monitoring/trackingPolicy';
import type { GeofencePort, TrackingPort } from '../../engine/ports';
import { GEOFENCE_TASK, LOCATION_TASK } from '../../background/taskNames';
import { toFix } from './toFix';

/** Native geofencing (Android GeofencingClient, iOS CLLocationManager regions). */
export const expoGeofences: GeofencePort = {
  async apply(regions: PlannedRegion[]) {
    if (!regions.length) {
      if (await Location.hasStartedGeofencingAsync(GEOFENCE_TASK)) await Location.stopGeofencingAsync(GEOFENCE_TASK);
      return;
    }
    await Location.startGeofencingAsync(
      GEOFENCE_TASK,
      regions.map((r) => ({
        identifier: r.id,
        latitude: r.center.latitude,
        longitude: r.center.longitude,
        radius: r.radiusM,
        notifyOnEnter: r.notifyOnEnter,
        notifyOnExit: r.notifyOnExit,
      })),
    );
  },
  isRunning: () => Location.hasStartedGeofencingAsync(GEOFENCE_TASK),
};

const ACTIVITY: Record<TrackingPlan['activity'], Location.LocationActivityType> = {
  fitness: Location.LocationActivityType.Fitness,
  automotive: Location.LocationActivityType.AutomotiveNavigation,
  otherNavigation: Location.LocationActivityType.OtherNavigation,
};

/** Background location updates, used only near a destination (see trackingPolicy). */
export const expoTracking: TrackingPort = {
  async apply(plan) {
    if (plan.tier === 'off') {
      if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) await Location.stopLocationUpdatesAsync(LOCATION_TASK);
      return 'stopped';
    }
    try {
      await Location.startLocationUpdatesAsync(LOCATION_TASK, {
        accuracy: plan.accuracy === 'high' ? Location.Accuracy.High : Location.Accuracy.Balanced,
        distanceInterval: plan.distanceIntervalM,
        timeInterval: plan.timeIntervalMs,
        activityType: ACTIVITY[plan.activity],
        // A train standing at a station must not pause updates.
        pausesUpdatesAutomatically: false,
        // Honest: iOS shows the blue location pill while we track.
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: 'Watching your approach',
          notificationBody: `Arrival alarm for ${plan.destinations.join(', ')}. Your location stays on this phone.`,
          notificationColor: '#3D7BFF',
          killServiceOnDestroy: false,
        },
      });
      return 'running';
    } catch (e) {
      // Typically Android 12+ refusing a foreground-service start from the background.
      console.warn('[tracking] could not start location updates', e);
      return 'blocked';
    }
  },
  isRunning: () => Location.hasStartedLocationUpdatesAsync(LOCATION_TASK),
  async cachedFix(maxAgeMs) {
    const last = await Location.getLastKnownPositionAsync({ maxAge: maxAgeMs, requiredAccuracy: 2_000 });
    return last ? toFix(last) : null;
  },
};

/** One-shot position for the UI. Prefers a recent cached fix to avoid spinning up GPS. */
export async function getCurrentFix(): Promise<ReturnType<typeof toFix> | null> {
  const cached = await Location.getLastKnownPositionAsync({ maxAge: 60_000, requiredAccuracy: 200 }).catch(() => null);
  if (cached) return toFix(cached);
  const fresh = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null);
  return fresh ? toFix(fresh) : null;
}
