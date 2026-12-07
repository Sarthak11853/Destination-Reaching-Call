import * as Location from 'expo-location';
import { Location as LocationNext, LocationProfile } from 'expo-location/next';
import type { LocationFix } from '../../domain/geo/types';
import type { PlannedRegion } from '../../domain/monitoring/regionPlanner';
import type { TrackingPlan } from '../../domain/monitoring/trackingPolicy';
import type { GeofencePort, TrackingPort } from '../../engine/ports';
import { GEOFENCE_TASK, LOCATION_TASK } from '../../background/taskNames';
import { positionToFix, toFix } from './toFix';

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

const ACTIVITY: Record<TrackingPlan['activity'], Location.ActivityType> = {
  fitness: Location.ActivityType.Fitness,
  automotive: Location.ActivityType.AutomotiveNavigation,
  otherNavigation: Location.ActivityType.OtherNavigation,
};

const SERVICE_TEXT: Record<Exclude<TrackingPlan['tier'], 'off'>, { title: string; body: (places: string) => string }> = {
  backup: {
    title: 'Watching your journey offline',
    body: (places) => `No internet, so NearYet checks GPS every few minutes for ${places}. Your location stays on this phone.`,
  },
  approach: { title: 'Watching your approach', body: (places) => `Arrival alarm for ${places}. Your location stays on this phone.` },
  final: { title: 'Almost there', body: (places) => `Arrival alarm for ${places}. Your location stays on this phone.` },
};

/** Background location updates, used only when needed (see trackingPolicy). */
export const expoTracking: TrackingPort = {
  async apply(plan) {
    if (plan.tier === 'off') {
      if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) await Location.stopLocationUpdatesAsync(LOCATION_TASK);
      return 'stopped';
    }
    const text = SERVICE_TEXT[plan.tier];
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
          notificationTitle: text.title,
          notificationBody: text.body(plan.destinations.join(', ')),
          notificationColor: '#5B5BD6',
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

/**
 * One position for the UI, bounded in time. Returns a cached fix younger than
 * `maxCachedAgeS` straight away; otherwise asks for a GPS-capable fix (Wi-Fi/cell
 * positioning needs internet on Android) and gives up after `timeoutS`, returning the
 * last known position instead. The OS cancels the request itself, so a timeout never
 * leaves GPS running. Check `timestamp` when freshness matters.
 */
export async function getCurrentFix({ timeoutS = 8, maxCachedAgeS = 60 }: { timeoutS?: number; maxCachedAgeS?: number } = {}): Promise<LocationFix | null> {
  try {
    const position = await LocationNext.getPosition({ timeout: timeoutS, maxCachedAge: maxCachedAgeS, profile: LocationProfile.OTHER_NAVIGATION });
    return position ? positionToFix(position) : null;
  } catch (e) {
    // No permission, or location services off (iOS).
    console.warn('[location] no current position', e);
    return null;
  }
}
