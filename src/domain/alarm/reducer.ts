import { ALERTS, FIX_RULES, RADIUS_LIMITS_M, RECURRING } from '../../config/constants';
import { distanceM } from '../geo/geo';
import type { LocationFix } from '../geo/types';
import { assessRing, fixVetoesEnter } from '../monitoring/fixAssessment';
import { approachRadiusM, arrivalRadiusM, earlyRadiusM, hasPendingEarlyWarning, type RingKind } from '../monitoring/rings';
import { type Clock, isRecurrenceActive } from './recurrence';
import { TRAVEL_MODES } from './travelModes';
import type { Alarm, AlarmRuntime, AlarmSettings, HistoryOutcome, Place } from './types';

/**
 * The alarm state machine. Pure: (alarm, event, clock) → (alarm, effects).
 * The engine executes the returned effects; nothing here touches the OS.
 * Every transition is idempotent so repeated or re-reported OS events are harmless.
 */

export type AlarmEvent =
  | { type: 'fix'; fix: LocationFix }
  | { type: 'regionEnter'; ring: RingKind; cachedFix?: LocationFix | null }
  | { type: 'regionExit'; ring: RingKind }
  | { type: 'acknowledge' }
  | { type: 'snoozeFor'; minutes: number }
  | { type: 'snoozeUntilCloser' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'cancel' }
  | { type: 'edit'; place: Place; settings: AlarmSettings }
  /** Time passed: lets snoozes expire when the app wakes for any reason. */
  | { type: 'tick' };

export type AlarmEffect =
  | { type: 'earlyWarning'; alarmId: string }
  | { type: 'ring'; alarmId: string }
  | { type: 'silence'; alarmId: string }
  | { type: 'scheduleSnooze'; alarmId: string; at: number }
  | { type: 'cancelSnooze'; alarmId: string }
  | { type: 'history'; alarmId: string; outcome: HistoryOutcome };

export interface Transition {
  alarm: Alarm;
  effects: AlarmEffect[];
}

const ACTIVE: ReadonlySet<string> = new Set(['armed', 'paused', 'ringing', 'snoozed']);
export const isActiveAlarm = (a: Alarm) => ACTIVE.has(a.runtime.status);
export const isTerminal = (a: Alarm) => !isActiveAlarm(a);

export function freshRuntime(now: number): AlarmRuntime {
  return {
    status: 'armed',
    tripStartedAt: now,
    earlyWarned: false,
    ringingSince: null,
    snoozeUntil: null,
    closerRadiusM: null,
    awaitingExit: false,
    lastRingDay: null,
    ambiguousInside: 0,
    insideApproach: false,
    lastDistanceM: null,
    lastAccuracyM: null,
    lastSpeedMps: null,
    lastFixAt: null,
  };
}

/** Distance the user must be beyond the radius before a recurring alarm re-arms. */
export function rearmDistanceM(alarm: Alarm): number {
  return alarm.settings.radiusM * RECURRING.rearmExitFactor + RECURRING.rearmExitExtraM;
}

/** The radius "snooze until closer" would use, given the last known distance. */
export function closerRadiusFor(alarm: Alarm): number {
  const base = Math.min(alarm.runtime.lastDistanceM ?? arrivalRadiusM(alarm), arrivalRadiusM(alarm));
  return Math.max(RADIUS_LIMITS_M.min, Math.round(base * ALERTS.snoozeCloserFactor));
}

/** Whether "snooze until closer" would actually defer the alarm. */
export function canSnoozeUntilCloser(alarm: Alarm): boolean {
  const d = alarm.runtime.lastDistanceM;
  return alarm.runtime.status === 'ringing' && (d == null || d > closerRadiusFor(alarm) * 1.5);
}

export function reduceAlarm(alarm: Alarm, event: AlarmEvent, clock: Clock): Transition {
  const t = new TransitionBuilder(alarm, clock);
  switch (event.type) {
    case 'fix':
      return onFix(t, event.fix);
    case 'regionEnter':
      return onRegionEnter(t, event.ring, event.cachedFix ?? null);
    case 'regionExit':
      return onRegionExit(t, event.ring);
    case 'acknowledge':
      return onAcknowledge(t);
    case 'snoozeFor':
      if (alarm.runtime.status !== 'ringing') return t.done();
      return t
        .patch({ status: 'snoozed', snoozeUntil: clock.now + event.minutes * 60_000, ringingSince: null })
        .emit({ type: 'silence', alarmId: alarm.id }, { type: 'scheduleSnooze', alarmId: alarm.id, at: clock.now + event.minutes * 60_000 })
        .done();
    case 'snoozeUntilCloser':
      if (!canSnoozeUntilCloser(alarm)) return t.done();
      return t
        .patch({ status: 'armed', closerRadiusM: closerRadiusFor(alarm), ringingSince: null, ambiguousInside: 0 })
        .emit({ type: 'silence', alarmId: alarm.id })
        .done();
    case 'pause':
      if (alarm.runtime.status !== 'armed' && alarm.runtime.status !== 'snoozed') return t.done();
      if (alarm.runtime.status === 'snoozed') t.emit({ type: 'cancelSnooze', alarmId: alarm.id });
      return t.patch({ status: 'paused', snoozeUntil: null, ambiguousInside: 0 }).done();
    case 'resume':
      if (alarm.runtime.status !== 'paused') return t.done();
      return t.patch({ status: 'armed', ambiguousInside: 0, lastFixAt: null, lastDistanceM: null }).done();
    case 'cancel':
      if (isTerminal(alarm)) return t.done();
      return t
        .patch({ status: 'cancelled', ringingSince: null, snoozeUntil: null })
        .emit(
          { type: 'silence', alarmId: alarm.id },
          { type: 'cancelSnooze', alarmId: alarm.id },
          { type: 'history', alarmId: alarm.id, outcome: 'cancelled' },
        )
        .done();
    case 'edit':
      if (alarm.runtime.status !== 'armed' && alarm.runtime.status !== 'paused') return t.done();
      return t
        .replace({ place: event.place, settings: event.settings })
        .patch({ earlyWarned: false, closerRadiusM: null, awaitingExit: false, ambiguousInside: 0, insideApproach: false, lastDistanceM: null, lastFixAt: null })
        .done();
    case 'tick':
      if (alarm.runtime.status === 'snoozed' && alarm.runtime.snoozeUntil != null && clock.now >= alarm.runtime.snoozeUntil) {
        // The OS already delivered the scheduled snooze notification; re-entering
        // "ringing" makes the app show the alarm and schedule follow-up alerts.
        return t.patch({ status: 'ringing', ringingSince: clock.now, snoozeUntil: null }).emit({ type: 'ring', alarmId: alarm.id }).done();
      }
      return t.done();
  }
}

function onFix(t: TransitionBuilder, fix: LocationFix): Transition {
  const alarm = t.alarm;
  const d = distanceM(fix, alarm.place.coordinate);
  t.patch({
    lastDistanceM: d,
    lastAccuracyM: fix.accuracyM,
    lastSpeedMps: fix.speedMps != null && fix.speedMps >= 0 ? fix.speedMps : null,
    lastFixAt: fix.timestamp,
    // A real fix is better evidence than the OS's approach-ring state.
    insideApproach: d <= approachRadiusM(alarm),
  });
  if (alarm.runtime.status !== 'armed') return t.done();

  if (alarm.runtime.awaitingExit) {
    if (d - (fix.accuracyM ?? 0) > rearmDistanceM(alarm)) rearm(t);
    return t.done();
  }

  const arrival = assessRing(d, fix.accuracyM, arrivalRadiusM(alarm));
  if (arrival === 'inside') return ring(t);
  if (arrival === 'ambiguous') {
    const count = alarm.runtime.ambiguousInside + 1;
    if (count >= FIX_RULES.ambiguousConfirmations) return ring(t);
    t.patch({ ambiguousInside: count });
  } else {
    t.patch({ ambiguousInside: 0 });
  }

  if (hasPendingEarlyWarning(alarm) && assessRing(d, fix.accuracyM, earlyRadiusM(alarm)) !== 'outside') {
    earlyWarn(t);
  }
  return t.done();
}

function onRegionEnter(t: TransitionBuilder, ringKind: RingKind, cachedFix: LocationFix | null): Transition {
  const alarm = t.alarm;
  if (ringKind === 'approach') {
    // If our last fix said "outside", the user has since moved: that distance is stale.
    return t.patch(alarm.runtime.insideApproach ? {} : { insideApproach: true, lastFixAt: null }).done();
  }
  if (alarm.runtime.status !== 'armed' || alarm.runtime.awaitingExit) return t.done();

  if (ringKind === 'early') {
    if (hasPendingEarlyWarning(alarm)) earlyWarn(t);
    return t.done();
  }
  const maxSpeed = TRAVEL_MODES[alarm.settings.travelMode].maxSpeedMps;
  if (cachedFix && fixVetoesEnter(cachedFix, alarm.place.coordinate, arrivalRadiusM(alarm), maxSpeed, t.clock.now)) {
    // The OS geofence fired, but a recent fix proves we're still clearly outside.
    // Precise tracking (final tier) will catch the real arrival.
    return t.patch({ insideApproach: true }).done();
  }
  return ring(t);
}

function onRegionExit(t: TransitionBuilder, ringKind: RingKind): Transition {
  if (ringKind === 'approach') return t.patch({ insideApproach: false }).done();
  if (ringKind === 'arrival' && t.alarm.runtime.status === 'armed' && t.alarm.runtime.awaitingExit) rearm(t);
  return t.done();
}

function onAcknowledge(t: TransitionBuilder): Transition {
  const alarm = t.alarm;
  if (alarm.runtime.status !== 'ringing' && alarm.runtime.status !== 'snoozed') return t.done();
  t.emit({ type: 'silence', alarmId: alarm.id });
  if (alarm.runtime.status === 'snoozed') t.emit({ type: 'cancelSnooze', alarmId: alarm.id });
  t.emit({ type: 'history', alarmId: alarm.id, outcome: 'arrived' });
  if (alarm.settings.recurrence) {
    return t.patch({ status: 'armed', ringingSince: null, snoozeUntil: null, awaitingExit: true, closerRadiusM: null, ambiguousInside: 0 }).done();
  }
  return t.patch({ status: 'done', ringingSince: null, snoozeUntil: null }).done();
}

function ring(t: TransitionBuilder): Transition {
  const { alarm, clock } = t;
  const recurrence = alarm.settings.recurrence;
  if (recurrence && (!isRecurrenceActive(recurrence, clock) || alarm.runtime.lastRingDay === clock.dayKey)) {
    // Outside the schedule (or already rang today): stay quiet and wait for the user to
    // leave the area. Otherwise someone living inside the radius would be woken when
    // the window opens, and tracking would keep running while they sit at home.
    return t.patch({ ambiguousInside: 0, awaitingExit: true }).done();
  }
  return t
    .patch({
      status: 'ringing',
      ringingSince: clock.now,
      lastRingDay: clock.dayKey,
      earlyWarned: true,
      closerRadiusM: null,
      ambiguousInside: 0,
    })
    .emit({ type: 'ring', alarmId: alarm.id })
    .done();
}

function earlyWarn(t: TransitionBuilder) {
  t.patch({ earlyWarned: true }).emit({ type: 'earlyWarning', alarmId: t.alarm.id });
}

function rearm(t: TransitionBuilder) {
  t.patch({ awaitingExit: false, earlyWarned: false, ambiguousInside: 0, tripStartedAt: t.clock.now });
}

/** Small helper that accumulates runtime patches and effects immutably. */
class TransitionBuilder {
  private effects: AlarmEffect[] = [];
  constructor(
    public alarm: Alarm,
    public readonly clock: Clock,
  ) {}

  patch(runtime: Partial<AlarmRuntime>): this {
    this.alarm = { ...this.alarm, runtime: { ...this.alarm.runtime, ...runtime } };
    return this;
  }

  replace(fields: Partial<Pick<Alarm, 'place' | 'settings'>>): this {
    this.alarm = { ...this.alarm, ...fields };
    return this;
  }

  emit(...effects: AlarmEffect[]): this {
    this.effects.push(...effects);
    return this;
  }

  done(): Transition {
    return { alarm: this.alarm, effects: this.effects };
  }
}
