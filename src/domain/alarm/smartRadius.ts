import { RADIUS_LIMITS_M } from '../../config/constants';
import { planningSpeedMps } from './travelModes';
import type { TravelMode } from './types';

export const clampRadius = (m: number) => Math.min(RADIUS_LIMITS_M.max, Math.max(RADIUS_LIMITS_M.min, m));

/** Rounds to steps a human would pick on a slider: 50 m, 100 m, then 500 m. */
export function roundRadius(m: number): number {
  const step = m < 1_000 ? 50 : m < 5_000 ? 100 : 500;
  return clampRadius(Math.round(m / step) * step);
}

export interface SmartRadiusInput {
  mode: TravelMode;
  /** How much warning the user wants before arriving. */
  warningMinutes: number;
  /** Current horizontal accuracy, if known. Poor accuracy widens the radius. */
  accuracyM?: number | null;
  observedSpeedMps?: number | null;
}

export interface SmartRadiusResult {
  radiusM: number;
  speedMps: number;
  travelM: number;
  bufferM: number;
}

/**
 * radius = distance covered during the warning period + location-uncertainty buffer.
 * Geofence latency is *not* added here: the approach ring (see rings.ts) starts precise
 * tracking early enough to absorb it, so the radius stays as small as the user wants.
 */
export function recommendRadius(input: SmartRadiusInput): SmartRadiusResult {
  const speedMps = planningSpeedMps(input.mode, input.observedSpeedMps);
  const travelM = speedMps * Math.max(0, input.warningMinutes) * 60;
  const bufferM = Math.max(50, Math.min(input.accuracyM ?? 50, 1_000));
  return { radiusM: roundRadius(travelM + bufferM), speedMps, travelM, bufferM };
}

/** Converts "warn me N minutes earlier" into an extra distance for the early-warning ring. */
export function earlyLeadMeters(mode: TravelMode, minutes: number): number {
  return roundRadius(planningSpeedMps(mode) * minutes * 60);
}
