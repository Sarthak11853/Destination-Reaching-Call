import { TRACKING } from '../../config/constants';
import { planningSpeedMps } from '../alarm/travelModes';
import type { Alarm } from '../alarm/types';

/**
 * Ring geometry for one alarm. All rings share the destination as centre.
 * See docs/ARCHITECTURE.md §2 for the picture.
 */

export type RingKind = 'arrival' | 'early' | 'approach';

/** Arrival radius currently in force ("snooze until closer" shrinks it temporarily). */
export function arrivalRadiusM(alarm: Alarm): number {
  return alarm.runtime.closerRadiusM ?? alarm.settings.radiusM;
}

export function earlyRadiusM(alarm: Alarm): number {
  return alarm.settings.radiusM + alarm.settings.earlyWarning.leadM;
}

export function hasPendingEarlyWarning(alarm: Alarm): boolean {
  return (
    alarm.settings.earlyWarning.enabled &&
    alarm.settings.earlyWarning.leadM > 0 &&
    !alarm.runtime.earlyWarned &&
    alarm.runtime.closerRadiusM == null
  );
}

/** The outermost ring that will still produce an alert in this trip. */
export function outerTriggerRadiusM(alarm: Alarm): number {
  return hasPendingEarlyWarning(alarm) ? earlyRadiusM(alarm) : arrivalRadiusM(alarm);
}

/** Travel-time margins around the outer trigger ring, from the planning speed. */
export function trackingMarginsM(alarm: Alarm, observedSpeedMps?: number | null) {
  const speed = planningSpeedMps(alarm.settings.travelMode, observedSpeedMps);
  const { min, max } = TRACKING.approachMarginLimitsM;
  return {
    approachM: Math.min(max, Math.max(min, speed * TRACKING.approachLeadSeconds)),
    finalM: Math.max(TRACKING.finalMarginMinM, speed * TRACKING.finalLeadSeconds),
  };
}

/**
 * Approach-ring radius. Uses the mode's typical speed only (not observed speed) so the
 * registered geofence stays stable and is not re-registered on every fix.
 */
export function approachRadiusM(alarm: Alarm): number {
  return earlyRadiusOrArrival(alarm) + trackingMarginsM(alarm).approachM;
}

function earlyRadiusOrArrival(alarm: Alarm): number {
  return alarm.settings.earlyWarning.enabled ? Math.max(earlyRadiusM(alarm), arrivalRadiusM(alarm)) : arrivalRadiusM(alarm);
}

const RING_ID_PREFIX = 'ny';

export function ringId(alarmId: string, kind: RingKind): string {
  return `${RING_ID_PREFIX}:${kind}:${alarmId}`;
}

export function parseRingId(id: string): { alarmId: string; kind: RingKind } | null {
  const [prefix, kind, ...rest] = id.split(':');
  if (prefix !== RING_ID_PREFIX || !rest.length) return null;
  if (kind !== 'arrival' && kind !== 'early' && kind !== 'approach') return null;
  return { alarmId: rest.join(':'), kind };
}
