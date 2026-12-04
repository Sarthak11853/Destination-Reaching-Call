import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { engine } from '../engine';
import { toFix } from '../services/location/toFix';
import { GEOFENCE_TASK, LOCATION_TASK } from './taskNames';

/**
 * Background entry points. These run with no UI — possibly in a fresh JS runtime the
 * OS started just for this event — so they only call the engine, which hydrates state
 * from storage before acting. Keep this file free of UI imports to keep headless boots fast.
 */

interface GeofenceTaskData {
  eventType: Location.GeofencingEventType;
  region: Location.LocationRegion;
}

TaskManager.defineTask<GeofenceTaskData>(GEOFENCE_TASK, async ({ data, error }) => {
  if (error) {
    console.warn('[geofence task]', error.message);
    return;
  }
  const id = data?.region?.identifier;
  if (!id) return;
  const kind = data.eventType === Location.GeofencingEventType.Enter ? 'enter' : 'exit';
  await engine.handleGeofenceEvent(id, kind);
});

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
  if (error) {
    console.warn('[location task]', error.message);
    return;
  }
  if (data?.locations?.length) await engine.handleLocationFixes(data.locations.map(toFix));
});
