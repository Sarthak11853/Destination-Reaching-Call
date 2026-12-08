import * as Location from 'expo-location';
import { AppState, Platform } from 'react-native';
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

const ACCURACY: Record<TrackingPlan['accuracy'], Location.Accuracy> = {
  low: Location.Accuracy.Low,
  balanced: Location.Accuracy.Balanced,
  high: Location.Accuracy.High,
};

const isAndroid = Platform.OS === 'android';

/**
 * Android only lets a foreground location service *start* while the app is on screen
 * (expo-location throws ForegroundServiceStartNotAllowedException otherwise, even to
 * change a running service). Reconfiguring a running service from the background is
 * allowed if the request leaves out the `foregroundService` option: the running
 * service is kept and only the location request changes. This flag records that this
 * JS runtime started the service; after a process restart it is false, and updates
 * without a service are throttled by the OS — reported as 'limited'.
 */
let serviceHeld = false;

/** Background location updates, used only when needed (see trackingPolicy). */
export const expoTracking: TrackingPort = {
  holdsServiceForJourney: isAndroid,
  canStartService: () => !isAndroid || AppState.currentState === 'active',

  async apply(plan) {
    if (plan.tier === 'off') {
      serviceHeld = false;
      if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) await Location.stopLocationUpdatesAsync(LOCATION_TASK);
      return 'stopped';
    }
    const places = plan.destinations.join(', ');
    const request: Location.LocationTaskOptions = {
      accuracy: ACCURACY[plan.accuracy],
      distanceInterval: plan.distanceIntervalM,
      timeInterval: plan.timeIntervalMs,
      activityType: ACTIVITY[plan.activity],
      // A train standing at a station must not pause updates.
      pausesUpdatesAutomatically: false,
      // Honest: iOS shows the blue location pill while we track.
      showsBackgroundLocationIndicator: true,
    };
    const withService: Location.LocationTaskOptions = {
      ...request,
      foregroundService: {
        // One wording for every tier: from the background the text can't be updated.
        notificationTitle: `On the way to ${places}`,
        notificationBody: 'NearYet will wake you as you arrive. Your location stays on this phone.',
        notificationColor: '#8B7CF6',
        killServiceOnDestroy: false,
      },
    };

    if (!isAndroid) {
      try {
        await Location.startLocationUpdatesAsync(LOCATION_TASK, withService);
        return 'running';
      } catch (e) {
        console.warn('[tracking] could not start location updates', e);
        return 'blocked';
      }
    }

    if (AppState.currentState === 'active') {
      try {
        await Location.startLocationUpdatesAsync(LOCATION_TASK, withService);
        serviceHeld = true;
        return 'running';
      } catch (e) {
        // Usually the app left the screen a moment ago; fall through.
        console.warn('[tracking] could not start the location service', e);
      }
    }
    try {
      await Location.startLocationUpdatesAsync(LOCATION_TASK, request);
      return serviceHeld ? 'running' : 'limited';
    } catch (e) {
      // Without "Allow all the time", Android refuses background location requests.
      console.warn('[tracking] could not change location updates in the background', e);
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
