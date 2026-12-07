import { destinationPoint } from './geo';
import type { LatLng } from './types';

/** [west, south, east, north] in degrees. */
export type Bounds = [number, number, number, number];

const clampTile = (t: number, z: number) => Math.min(2 ** z - 1, Math.max(0, t));
const tileX = (lng: number, z: number) => clampTile(Math.floor(((lng + 180) / 360) * 2 ** z), z);
const tileY = (lat: number, z: number) => {
  const r = (lat * Math.PI) / 180;
  return clampTile(Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z), z);
};

/** Number of web-map tiles covering `bounds` at zoom `z`. */
export function tileCount([west, south, east, north]: Bounds, z: number): number {
  const xs = tileX(east, z) - tileX(west, z) + 1;
  const ys = tileY(south, z) - tileY(north, z) + 1;
  return xs * ys;
}

export function boundsAround(center: LatLng, halfSizeM: number): Bounds {
  const n = destinationPoint(center, 0, halfSizeM);
  const e = destinationPoint(center, 90, halfSizeM);
  const s = destinationPoint(center, 180, halfSizeM);
  const w = destinationPoint(center, 270, halfSizeM);
  return [w.longitude, s.latitude, e.longitude, n.latitude];
}

export interface OfflineArea {
  bounds: Bounds;
  minZoom: number;
  maxZoom: number;
  tiles: number;
}

export const OFFLINE_AREA = {
  minZoom: 8,
  /** OpenFreeMap serves vector tiles up to z14; higher zooms are drawn from them. */
  maxZoom: 14,
  /** Keeps each download small (a few MB at most) and polite to the free tile host. */
  maxTiles: 250,
  marginFactor: 1.5,
  minHalfSizeM: 1_500,
  maxHalfSizeM: 30_000,
} as const;

/**
 * The map area worth keeping offline for a destination: the alarm rings plus a margin,
 * at the most detailed zoom that stays within the tile budget.
 */
export function offlineAreaFor(center: LatLng, outerRadiusM: number): OfflineArea {
  const half = Math.min(OFFLINE_AREA.maxHalfSizeM, Math.max(OFFLINE_AREA.minHalfSizeM, outerRadiusM * OFFLINE_AREA.marginFactor));
  const bounds = boundsAround(center, half);
  let tiles = 0;
  let maxZoom = OFFLINE_AREA.minZoom;
  for (let z = OFFLINE_AREA.minZoom; z <= OFFLINE_AREA.maxZoom; z++) {
    const next = tiles + tileCount(bounds, z);
    if (next > OFFLINE_AREA.maxTiles && z > OFFLINE_AREA.minZoom) break;
    tiles = next;
    maxZoom = z;
  }
  return { bounds, minZoom: OFFLINE_AREA.minZoom, maxZoom, tiles };
}
