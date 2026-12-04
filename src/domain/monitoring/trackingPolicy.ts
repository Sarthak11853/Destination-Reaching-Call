import { TRACKING } from '../../config/constants';
import { type Clock, isRecurrenceActive } from '../alarm/recurrence';
import { TRAVEL_MODES } from '../alarm/travelModes';
import type { Alarm, TravelMode } from '../alarm/types';
import { outerTriggerRadiusM, trackingMarginsM } from './rings';

/**
 * Decides how hard to use location hardware. 'off' = geofences only (no GPS, no code
 * running). 'approach' = Wi-Fi/cell accuracy. 'final' = GPS. One tracking session
 * serves all alarms, at the most demanding tier any alarm needs.
 */
export type TrackingTier = 'off' | 'approach' | 'final';

export interface TrackingPlan {
  tier: TrackingTier;
  accuracy: 'balanced' | 'high';
  distanceIntervalM: number;
  timeIntervalMs: number;
  activity: 'fitness' | 'automotive' | 'otherNavigation';
  /** Alarm names shown in Android's mandatory foreground-service notification. */
  destinations: string[];
}

const TIER_RANK: Record<TrackingTier, number> = { off: 0, approach: 1, final: 2 };
/** A distance older than this no longer decides the tier on its own. */
const DISTANCE_TRUST_MS = 15 * 60_000;

/** Whether this alarm could ring right now (so it deserves location hardware). */
export function isTrackable(alarm: Alarm, clock: Clock): boolean {
  const { runtime, settings } = alarm;
  if (runtime.status !== 'armed' || runtime.awaitingExit) return false;
  if (settings.recurrence) {
    if (!isRecurrenceActive(settings.recurrence, clock)) return false;
    if (runtime.lastRingDay === clock.dayKey) return false;
  }
  return true;
}

export function tierForAlarm(alarm: Alarm, clock: Clock, currentTier: TrackingTier): TrackingTier {
  if (!isTrackable(alarm, clock)) return 'off';
  const { lastDistanceM: d, lastFixAt, lastSpeedMps, insideApproach } = alarm.runtime;
  if (d != null && lastFixAt != null && clock.now - lastFixAt < DISTANCE_TRUST_MS) {
    const outer = outerTriggerRadiusM(alarm);
    const margins = trackingMarginsM(alarm, lastSpeedMps);
    if (d <= outer + margins.finalM) return 'final';
    const hysteresis = currentTier === 'off' ? 1 : TRACKING.exitHysteresisFactor;
    return d <= outer + margins.approachM * hysteresis ? 'approach' : 'off';
  }
  return insideApproach ? 'approach' : 'off';
}

export function planTracking(alarms: Alarm[], clock: Clock, currentTier: TrackingTier): TrackingPlan {
  let tier: TrackingTier = 'off';
  let fastest: TravelMode = 'walk';
  const destinations: string[] = [];
  for (const alarm of alarms) {
    const t = tierForAlarm(alarm, clock, currentTier);
    if (t === 'off') continue;
    destinations.push(alarm.place.name);
    if (TIER_RANK[t] > TIER_RANK[tier]) tier = t;
    if (TRAVEL_MODES[alarm.settings.travelMode].typicalSpeedMps > TRAVEL_MODES[fastest].typicalSpeedMps) {
      fastest = alarm.settings.travelMode;
    }
  }
  const activity = TRAVEL_MODES[fastest].activity;
  if (tier === 'final') return { tier, accuracy: 'high', distanceIntervalM: 25, timeIntervalMs: 5_000, activity, destinations };
  if (tier === 'approach') return { tier, accuracy: 'balanced', distanceIntervalM: 150, timeIntervalMs: 30_000, activity, destinations };
  return { tier, accuracy: 'balanced', distanceIntervalM: 0, timeIntervalMs: 0, activity, destinations };
}

/** Stable key for diffing: only restart location updates when this changes. */
export function trackingKey(plan: TrackingPlan): string {
  return plan.tier === 'off' ? 'off' : `${plan.tier}|${plan.accuracy}|${plan.distanceIntervalM}|${plan.timeIntervalMs}|${plan.activity}|${plan.destinations.join(',')}`;
}
