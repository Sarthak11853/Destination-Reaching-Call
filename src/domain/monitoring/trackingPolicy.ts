import { TRACKING } from '../../config/constants';
import { type Clock, isRecurrenceActive } from '../alarm/recurrence';
import { TRAVEL_MODES } from '../alarm/travelModes';
import type { Alarm, TravelMode } from '../alarm/types';
import { outerTriggerRadiusM, trackingMarginsM } from './rings';

/**
 * Decides how hard to use location hardware. One tracking session serves all alarms,
 * at the most demanding tier any alarm needs.
 *
 * - 'off'      geofences only: no location updates, no app code running.
 * - 'cruise'   Android whole-journey service while online and far away: a low-power
 *              (Wi-Fi/cell) position every couple of minutes. It exists so the service
 *              is already running when it's needed: Android forbids starting it later
 *              from the background.
 * - 'backup'   far away without Wi-Fi/cell positioning (Android offline), where
 *              geofences can't be trusted: GPS every 15 s – 2 min.
 * - 'approach' near the destination: Wi-Fi/cell accuracy (GPS when offline).
 * - 'final'    the last minute or so: GPS.
 */
export type TrackingTier = 'off' | 'cruise' | 'backup' | 'approach' | 'final';

/** What the phone can do on its own right now. */
export interface LocationEnvironment {
  /** Wi-Fi/cell positioning works. OS geofences and balanced accuracy depend on it. */
  coarseAvailable: boolean;
  /**
   * Keep one location service running for the whole journey (Android). Once started in
   * the foreground it can be reconfigured from the background, but never started there.
   */
  holdService: boolean;
}

export const ONLINE: LocationEnvironment = { coarseAvailable: true, holdService: false };

export interface TrackingPlan {
  tier: TrackingTier;
  accuracy: 'low' | 'balanced' | 'high';
  distanceIntervalM: number;
  timeIntervalMs: number;
  activity: 'fitness' | 'automotive' | 'otherNavigation';
  /** Alarm names shown in Android's mandatory foreground-service notification. */
  destinations: string[];
}

export const TIER_RANK: Record<TrackingTier, number> = { off: 0, cruise: 1, backup: 2, approach: 3, final: 4 };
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

/**
 * Whether the journey is still on, so a held service should stay up: also through a
 * snooze or while ringing, because the service couldn't be restarted afterwards.
 */
function journeyOngoing(alarm: Alarm, clock: Clock): boolean {
  const { status } = alarm.runtime;
  if (status !== 'armed' && status !== 'snoozed' && status !== 'ringing') return false;
  if (alarm.settings.recurrence && !isRecurrenceActive(alarm.settings.recurrence, clock)) return false;
  return true;
}

/** The alarm's last distance, if recent enough to plan with. */
function trustedDistanceM(alarm: Alarm, clock: Clock): number | null {
  const { lastDistanceM: d, lastFixAt } = alarm.runtime;
  return d != null && lastFixAt != null && clock.now - lastFixAt < DISTANCE_TRUST_MS ? d : null;
}

export function tierForAlarm(alarm: Alarm, clock: Clock, currentTier: TrackingTier, env: LocationEnvironment = ONLINE): TrackingTier {
  if (!isTrackable(alarm, clock)) return env.holdService && journeyOngoing(alarm, clock) ? 'cruise' : 'off';
  const fallback: TrackingTier = !env.coarseAvailable ? 'backup' : env.holdService ? 'cruise' : 'off';
  const d = trustedDistanceM(alarm, clock);
  if (d != null) {
    const outer = outerTriggerRadiusM(alarm);
    const margins = trackingMarginsM(alarm, alarm.runtime.lastSpeedMps);
    if (d <= outer + margins.finalM) return 'final';
    const tracking = currentTier === 'approach' || currentTier === 'final';
    const hysteresis = tracking ? TRACKING.exitHysteresisFactor : 1;
    return d <= outer + margins.approachM * hysteresis ? 'approach' : fallback;
  }
  return alarm.runtime.insideApproach ? 'approach' : fallback;
}

/**
 * Offline backup interval for one alarm: about half the time it would take to reach
 * the approach ring at the mode's top speed, so at least one GPS fix lands before it.
 */
export function backupIntervalMs(alarm: Alarm, clock: Clock): number {
  const d = trustedDistanceM(alarm, clock);
  if (d == null) return TRACKING.backupIntervalUnknownMs;
  const approachEdge = outerTriggerRadiusM(alarm) + trackingMarginsM(alarm, alarm.runtime.lastSpeedMps).approachM;
  const secondsAway = Math.max(0, d - approachEdge) / TRAVEL_MODES[alarm.settings.travelMode].maxSpeedMps;
  const target = (secondsAway * 1000) / 2;
  const steps = TRACKING.backupIntervalStepsMs;
  return steps.reduce((best, step) => (step <= target ? step : best), steps[0]!);
}

export function planTracking(alarms: Alarm[], clock: Clock, currentTier: TrackingTier, env: LocationEnvironment = ONLINE): TrackingPlan {
  let tier: TrackingTier = 'off';
  let fastest: TravelMode = 'walk';
  let backupInterval = Infinity;
  const destinations: string[] = [];
  for (const alarm of alarms) {
    const t = tierForAlarm(alarm, clock, currentTier, env);
    if (t === 'off') continue;
    destinations.push(alarm.place.name);
    if (TIER_RANK[t] > TIER_RANK[tier]) tier = t;
    if (t === 'backup') backupInterval = Math.min(backupInterval, backupIntervalMs(alarm, clock));
    if (TRAVEL_MODES[alarm.settings.travelMode].typicalSpeedMps > TRAVEL_MODES[fastest].typicalSpeedMps) {
      fastest = alarm.settings.travelMode;
    }
  }
  const activity = TRAVEL_MODES[fastest].activity;
  switch (tier) {
    case 'final':
      return { tier, accuracy: 'high', distanceIntervalM: 25, timeIntervalMs: 5_000, activity, destinations };
    case 'approach':
      // Balanced accuracy comes from Wi-Fi/cell positioning; without it, only GPS works.
      return { tier, accuracy: env.coarseAvailable ? 'balanced' : 'high', distanceIntervalM: 150, timeIntervalMs: 30_000, activity, destinations };
    case 'backup':
      return { tier, accuracy: 'high', distanceIntervalM: 0, timeIntervalMs: backupInterval, activity, destinations };
    case 'cruise':
      return { tier, accuracy: 'low', distanceIntervalM: 0, timeIntervalMs: TRACKING.cruiseIntervalMs, activity, destinations };
    case 'off':
      return { tier, accuracy: 'balanced', distanceIntervalM: 0, timeIntervalMs: 0, activity, destinations };
  }
}

/** Stable key for diffing: only restart location updates when this changes. */
export function trackingKey(plan: TrackingPlan): string {
  return plan.tier === 'off' ? 'off' : `${plan.tier}|${plan.accuracy}|${plan.distanceIntervalM}|${plan.timeIntervalMs}|${plan.activity}|${plan.destinations.join(',')}`;
}

/** The signal-loss warning only makes sense while closing in on the destination. */
export const watchesSignal = (tier: TrackingTier) => tier === 'approach' || tier === 'final';
