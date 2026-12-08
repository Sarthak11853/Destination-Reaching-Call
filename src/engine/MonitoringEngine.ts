import { ALERTS, FIX_RULES, MAX_ACTIVE_ALARMS, SIGNAL_WATCHDOG, STORAGE } from '../config/constants';
import { type AlarmDraft, createAlarm, DRAFT_PROBLEM_TEXT } from '../domain/alarm/factory';
import { type AlarmEffect, type AlarmEvent, isTerminal, reduceAlarm } from '../domain/alarm/reducer';
import { clockAt } from '../domain/alarm/recurrence';
import type { Alarm, HistoryEntry } from '../domain/alarm/types';
import type { LocationFix } from '../domain/geo/types';
import { filterFixes } from '../domain/monitoring/fixAssessment';
import { planRegions } from '../domain/monitoring/regionPlanner';
import { parseRingId } from '../domain/monitoring/rings';
import { planTracking, type TrackingTier, trackingKey, watchesSignal } from '../domain/monitoring/trackingPolicy';
import { newId } from '../lib/id';
import { Mutex } from '../lib/mutex';
import { alarmsPersistence, historyActions, hydrateAll, preferencesPersistence, resetAll } from '../state/stores';
import type { EnginePorts, TrackingResult } from './ports';

export type UserAlarmAction = Extract<
  AlarmEvent,
  { type: 'acknowledge' | 'snoozeFor' | 'snoozeUntilCloser' | 'pause' | 'resume' | 'cancel' }
>;

/**
 * What monitoring is doing right now, for the UI.
 * - geofences: only OS geofences (far away, no location service).
 * - journey:   Android whole-journey service, low-power positions while online.
 * - backup:    offline: GPS every 15 s – 2 min instead of relying on geofences.
 * - tracking:  close to the destination.
 * - limited:   updates run without a foreground service, so the OS throttles them.
 * - blocked:   the OS refused location updates.
 */
export type MonitoringHealth = 'idle' | 'geofences' | 'journey' | 'backup' | 'tracking' | 'limited' | 'blocked';

/**
 * Orchestrates alarms: feeds OS events through the pure reducer, executes the
 * resulting effects through ports, then reconciles OS registrations with the plan.
 *
 * Every public method runs under one mutex and starts by awaiting hydration, so it is
 * safe to call from a headless background boot, the UI, or both at once.
 */
export class MonitoringEngine {
  private readonly mutex = new Mutex();
  private appliedRegionsKey: string | null = null;
  private appliedBackupsKey: string | null = null;
  private appliedTrackingKey: string | null = null;
  private tier: TrackingTier = 'off';
  private lastAcceptedFix: LocationFix | null = null;
  private lastPersistAt = 0;
  private watchdogDueAt: number | null = null;
  private watchdogTimeoutMs: number = SIGNAL_WATCHDOG.timeoutMs;
  private trackedDestinations: string[] = [];
  /** The last apply ended 'limited' or 'blocked': retry when a service may start. */
  private degraded: 'limited' | 'blocked' | null = null;
  /** Destinations the "tracking is limited" notice was shown for (once per journey). */
  private degradedNoticeKey: string | null = null;
  private health: MonitoringHealth = 'idle';
  private readonly healthListeners = new Set<(h: MonitoringHealth) => void>();

  constructor(private readonly ports: EnginePorts) {}

  // ── Inputs from the OS ────────────────────────────────────────────────────

  handleGeofenceEvent(regionId: string, kind: 'enter' | 'exit'): Promise<void> {
    return this.exclusive(async () => {
      const ring = parseRingId(regionId);
      if (!ring) return;
      const alarm = this.alarms().find((a) => a.id === ring.alarmId);
      if (!alarm) return;
      if (kind === 'enter' && ring.kind === 'arrival') {
        // Cheap cross-check against an already-cached fix; never powers up GPS.
        const cachedFix = await this.ports.tracking.cachedFix(FIX_RULES.vetoFixMaxAgeMs).catch(() => null);
        await this.apply(new Map([[alarm.id, { type: 'regionEnter', ring: ring.kind, cachedFix }]]));
      } else {
        await this.apply(new Map([[alarm.id, { type: kind === 'enter' ? 'regionEnter' : 'regionExit', ring: ring.kind }]]));
      }
    });
  }

  handleLocationFixes(fixes: LocationFix[]): Promise<void> {
    return this.exclusive(() => this.ingestFixes(fixes));
  }

  // ── Inputs from the user ──────────────────────────────────────────────────

  /**
   * Activates a new alarm. Passing the current fix (the UI usually has one) lets
   * precise tracking start right away while the app is in the foreground — the only
   * moment both platforms always allow it — instead of waiting for a geofence event.
   */
  createAlarm(draft: AlarmDraft, currentFix?: LocationFix | null): Promise<Alarm> {
    return this.exclusive(async () => {
      if (this.alarms().filter((a) => !isTerminal(a)).length >= MAX_ACTIVE_ALARMS) {
        throw new Error(DRAFT_PROBLEM_TEXT.tooManyActiveAlarms);
      }
      const alarm = createAlarm(draft, newId('a_'), this.ports.now());
      this.setAlarms([...this.alarms(), alarm]);
      await alarmsPersistence.save();
      if (currentFix) await this.ingestFixes([currentFix]);
      await this.sync(false); // no-op if ingestFixes already synced
      return alarm;
    });
  }

  editAlarm(id: string, draft: AlarmDraft): Promise<void> {
    return this.exclusive(() => this.apply(new Map([[id, { type: 'edit', place: draft.place, settings: draft.settings }]])));
  }

  dispatch(alarmId: string, action: UserAlarmAction): Promise<void> {
    return this.exclusive(() => this.apply(new Map([[alarmId, action]])));
  }

  /**
   * The user tapped an arrival notification (or one of its actions). It may come from
   * the iOS location-triggered backup, delivered while no app code ran — so the alarm
   * can still be 'armed' here; it is first moved to 'ringing', then the action applies.
   */
  handleArrivalNotification(alarmId: string, action: 'open' | 'acknowledge' | 'snooze'): Promise<void> {
    return this.exclusive(async () => {
      const alarm = this.alarms().find((a) => a.id === alarmId);
      if (!alarm) return;
      if (alarm.runtime.status === 'armed' && !alarm.runtime.awaitingExit) {
        await this.apply(new Map([[alarmId, { type: 'regionEnter', ring: 'arrival' }]]));
      }
      if (action === 'acknowledge') await this.apply(new Map([[alarmId, { type: 'acknowledge' }]]));
      if (action === 'snooze') await this.apply(new Map([[alarmId, { type: 'snoozeFor', minutes: ALERTS.defaultSnoozeMinutes }]]));
    });
  }

  /** Lets time-based transitions (snooze expiry) happen; call when the app wakes. */
  tick(): Promise<void> {
    return this.exclusive(() => this.apply(new Map(this.alarms().map((a) => [a.id, { type: 'tick' } as AlarmEvent]))));
  }

  /**
   * Re-applies every OS registration. Call on app launch: it recovers from cases the
   * OS doesn't tell us about (Android force-stop wipes geofences, permission changes).
   */
  reconcile(): Promise<void> {
    return this.exclusive(async () => {
      this.appliedRegionsKey = this.appliedBackupsKey = this.appliedTrackingKey = null;
      await this.apply(new Map(this.alarms().map((a) => [a.id, { type: 'tick' } as AlarmEvent])));
    });
  }

  /** Stops all monitoring, cancels all notifications and erases local data. */
  deleteAllData(): Promise<void> {
    return this.exclusive(async () => {
      this.setAlarms([]);
      await this.sync(true);
      await this.ports.alerts.cancelAll();
      await resetAll();
      this.lastAcceptedFix = null;
    });
  }

  getHealth(): MonitoringHealth {
    return this.health;
  }

  onHealthChange(listener: (h: MonitoringHealth) => void): () => void {
    this.healthListeners.add(listener);
    return () => this.healthListeners.delete(listener);
  }

  // ── Core loop ─────────────────────────────────────────────────────────────

  private async ingestFixes(fixes: LocationFix[]) {
    const now = this.ports.now();
    const accepted = filterFixes(fixes, this.lastAcceptedFix, now);
    if (!accepted.length) return;
    this.lastAcceptedFix = accepted[accepted.length - 1]!;
    for (const fix of accepted) {
      const events = new Map<string, AlarmEvent>(this.alarms().map((a) => [a.id, { type: 'fix', fix }]));
      await this.apply(events, { throttlePersist: true });
    }
    await this.feedWatchdog(now);
  }

  private async exclusive<T>(work: () => Promise<T>): Promise<T> {
    return this.mutex.run(async () => {
      await hydrateAll();
      return work();
    });
  }

  private alarms(): Alarm[] {
    return alarmsPersistence.store.getState().alarms;
  }

  private setAlarms(alarms: Alarm[]) {
    alarmsPersistence.store.setState({ alarms });
  }

  /** Reduces events, runs effects, persists, and re-syncs OS registrations. */
  private async apply(events: Map<string, AlarmEvent>, opts: { throttlePersist?: boolean } = {}) {
    const clock = clockAt(this.ports.now());
    const effects: { effect: AlarmEffect; alarm: Alarm }[] = [];
    let significant = false;

    const next = this.alarms().map((alarm) => {
      const event = events.get(alarm.id);
      if (!event) return alarm;
      const result = reduceAlarm(alarm, event, clock);
      if (result.alarm === alarm) return alarm;
      if (result.effects.length || result.alarm.runtime.status !== alarm.runtime.status || event.type !== 'fix') significant = true;
      result.effects.forEach((effect) => effects.push({ effect, alarm: result.alarm }));
      return { ...result.alarm, updatedAt: clock.now };
    });

    const remaining = next.filter((a) => !isTerminal(a));
    if (remaining.length !== next.length) significant = true;
    this.setAlarms(remaining);

    // Persist before side effects: if the process dies mid-way, we'd rather miss a
    // duplicate notification than ring twice for the same arrival.
    const throttled = opts.throttlePersist && !significant && clock.now - this.lastPersistAt < STORAGE.snapshotPersistIntervalMs;
    if (!throttled) {
      await alarmsPersistence.save();
      this.lastPersistAt = clock.now;
    }

    for (const { effect, alarm } of effects) await this.runEffect(effect, alarm, clock.now);
    await this.sync(false);
  }

  private async runEffect(effect: AlarmEffect, alarm: Alarm, now: number) {
    const { alerts } = this.ports;
    try {
      switch (effect.type) {
        case 'ring':
          return await alerts.ring(alarm);
        case 'earlyWarning':
          return await alerts.earlyWarning(alarm);
        case 'silence':
          return await alerts.silence(alarm.id);
        case 'scheduleSnooze':
          return await alerts.scheduleSnooze(alarm, effect.at);
        case 'cancelSnooze':
          return await alerts.cancelSnooze(alarm.id);
        case 'history':
          return historyActions.add(toHistoryEntry(alarm, effect.outcome, now));
      }
    } catch (e) {
      // One failing side effect (e.g. a revoked permission) must not block the others.
      console.warn(`[engine] effect ${effect.type} failed`, e);
    }
  }

  /** Makes OS registrations match the current plan, touching the OS only on change. */
  private async sync(forceStop: boolean) {
    const alarms = this.alarms();
    const clock = clockAt(this.ports.now());

    const plan = planRegions(alarms, { includeBackups: this.ports.backups.supported });
    const regionsKey = JSON.stringify(plan.geofences);
    if (forceStop || regionsKey !== this.appliedRegionsKey) {
      try {
        await this.ports.geofences.apply(plan.geofences);
        this.appliedRegionsKey = regionsKey;
      } catch (e) {
        console.warn('[engine] geofence registration failed', e);
        this.appliedRegionsKey = null;
      }
    }
    const backupsKey = JSON.stringify(plan.backups);
    if (this.ports.backups.supported && (forceStop || backupsKey !== this.appliedBackupsKey)) {
      try {
        await this.ports.backups.apply(plan.backups, new Map(alarms.map((a) => [a.id, a])));
        this.appliedBackupsKey = backupsKey;
      } catch (e) {
        console.warn('[engine] backup notifications failed', e);
      }
    }

    const prefs = preferencesPersistence.store.getState().prefs;
    const env = {
      coarseAvailable: await this.ports.connectivity.coarseLocationAvailable().catch(() => true),
      holdService: this.ports.tracking.holdsServiceForJourney && prefs.continuousTracking !== false,
    };
    const tracking = planTracking(alarms, clock, this.tier, env);
    const key = trackingKey(tracking);
    // A degraded session is retried as soon as the app is on screen (where Android lets
    // the service start) — never in a loop from the background.
    const retry = this.degraded !== null && tracking.tier !== 'off' && this.ports.tracking.canStartService();
    let result: TrackingResult | null = null;
    if (forceStop || key !== this.appliedTrackingKey || retry) {
      result = await this.ports.tracking.apply(tracking).catch(() => 'blocked' as const);
      this.appliedTrackingKey = key;
      this.degraded = result === 'limited' || result === 'blocked' ? result : null;
      await this.noticeDegraded(this.degraded ? tracking.destinations : null);
    }
    const previousTier = this.tier;
    if (result !== 'blocked') this.tier = tracking.tier;
    this.trackedDestinations = tracking.destinations;

    if (!watchesSignal(this.tier)) {
      await this.setWatchdog(null, []);
    } else {
      // Slow offline checks need a longer silence before "signal lost" is believable.
      this.watchdogTimeoutMs = Math.max(SIGNAL_WATCHDOG.timeoutMs, tracking.timeIntervalMs * SIGNAL_WATCHDOG.missedUpdates);
      if (this.watchdogDueAt == null || this.tier !== previousTier) {
        await this.setWatchdog(clock.now + this.watchdogTimeoutMs, tracking.destinations);
      }
    }

    this.setHealth(
      this.degraded && tracking.tier !== 'off'
        ? this.degraded
        : this.tier === 'backup'
          ? 'backup'
          : this.tier === 'cruise'
            ? 'journey'
            : this.tier !== 'off'
              ? 'tracking'
              : plan.geofences.length
                ? 'geofences'
                : 'idle',
    );
  }

  /** One notice per journey when tracking is degraded; cleared once it recovers. */
  private async noticeDegraded(destinations: string[] | null) {
    const { alerts } = this.ports;
    if (destinations) {
      const key = destinations.join(',');
      if (key === this.degradedNoticeKey) return;
      this.degradedNoticeKey = key;
      await alerts.trackingBlocked(destinations).catch(() => undefined);
    } else if (this.degradedNoticeKey !== null) {
      this.degradedNoticeKey = null;
      await alerts.clearTrackingBlocked().catch(() => undefined);
    }
  }

  /** Pushes the signal-loss warning back while good fixes keep arriving. */
  private async feedWatchdog(now: number) {
    if (this.tier === 'off') return;
    const due = this.watchdogDueAt;
    if (due != null && due - now > this.watchdogTimeoutMs - SIGNAL_WATCHDOG.minRescheduleGapMs) return;
    await this.setWatchdog(now + this.watchdogTimeoutMs, this.trackedDestinations);
  }

  private async setWatchdog(at: number | null, destinations: string[]) {
    const enabled = preferencesPersistence.store.getState().prefs.signalLossWarnings;
    const target = enabled ? at : null;
    if (target === this.watchdogDueAt) return;
    this.watchdogDueAt = target;
    await this.ports.alerts.setSignalWatchdog(target, destinations).catch((e) => console.warn('[engine] watchdog failed', e));
  }

  private setHealth(h: MonitoringHealth) {
    if (h === this.health) return;
    this.health = h;
    this.healthListeners.forEach((l) => l(h));
  }
}

function toHistoryEntry(alarm: Alarm, outcome: HistoryEntry['outcome'], now: number): HistoryEntry {
  return {
    id: newId('h_'),
    alarmId: alarm.id,
    place: alarm.place,
    radiusM: alarm.settings.radiusM,
    travelMode: alarm.settings.travelMode,
    recurring: alarm.settings.recurrence != null,
    outcome,
    startedAt: alarm.runtime.tripStartedAt,
    endedAt: now,
  };
}
