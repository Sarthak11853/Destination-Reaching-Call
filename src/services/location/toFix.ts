import type { LocationObject } from 'expo-location';
import type { LocationFix } from '../../domain/geo/types';

export function toFix(o: LocationObject): LocationFix {
  return {
    latitude: o.coords.latitude,
    longitude: o.coords.longitude,
    accuracyM: o.coords.accuracy,
    speedMps: o.coords.speed != null && o.coords.speed >= 0 ? o.coords.speed : null,
    timestamp: o.timestamp,
  };
}
