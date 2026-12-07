import type { LocationObject } from 'expo-location';
import type { Position } from 'expo-location/next';
import type { LocationFix } from '../../domain/geo/types';

const speedOrNull = (s: number | null | undefined) => (s != null && s >= 0 ? s : null);

export function toFix(o: LocationObject): LocationFix {
  return {
    latitude: o.coords.latitude,
    longitude: o.coords.longitude,
    accuracyM: o.coords.accuracy,
    speedMps: speedOrNull(o.coords.speed),
    timestamp: o.timestamp,
  };
}

export function positionToFix(p: Position): LocationFix {
  return {
    latitude: p.coordinates.latitude,
    longitude: p.coordinates.longitude,
    accuracyM: p.horizontalAccuracy,
    speedMps: speedOrNull(p.speed),
    timestamp: p.timestamp,
  };
}
