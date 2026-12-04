import type { TravelMode } from './types';

export interface TravelModeProfile {
  id: TravelMode;
  label: string;
  /** Typical average speed including stops, m/s. Drives smart radius and ring sizes. */
  typicalSpeedMps: number;
  /** Realistic top speed, m/s. Used to bound how far a user could have moved since a fix. */
  maxSpeedMps: number;
  /** Hint for iOS' location filtering. */
  activity: 'fitness' | 'automotive' | 'otherNavigation';
}

export const TRAVEL_MODES: Record<TravelMode, TravelModeProfile> = {
  walk: { id: 'walk', label: 'Walk', typicalSpeedMps: 1.4, maxSpeedMps: 3, activity: 'fitness' },
  bicycle: { id: 'bicycle', label: 'Bicycle', typicalSpeedMps: 4.5, maxSpeedMps: 12, activity: 'fitness' },
  car: { id: 'car', label: 'Car', typicalSpeedMps: 11, maxSpeedMps: 40, activity: 'automotive' },
  bus: { id: 'bus', label: 'Bus', typicalSpeedMps: 7, maxSpeedMps: 28, activity: 'automotive' },
  metro: { id: 'metro', label: 'Metro', typicalSpeedMps: 10, maxSpeedMps: 25, activity: 'otherNavigation' },
  train: { id: 'train', label: 'Train', typicalSpeedMps: 20, maxSpeedMps: 90, activity: 'otherNavigation' },
};

export const TRAVEL_MODE_ORDER: TravelMode[] = ['train', 'metro', 'bus', 'car', 'bicycle', 'walk'];

/**
 * Speed to plan with: the observed speed if plausible for this mode, otherwise the
 * mode's typical speed. Never below typical — under-estimating speed shrinks safety margins.
 */
export function planningSpeedMps(mode: TravelMode, observedMps?: number | null): number {
  const profile = TRAVEL_MODES[mode];
  if (observedMps == null || !Number.isFinite(observedMps) || observedMps <= 0) return profile.typicalSpeedMps;
  return Math.max(profile.typicalSpeedMps, Math.min(observedMps, profile.maxSpeedMps));
}
