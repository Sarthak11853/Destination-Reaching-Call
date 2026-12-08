/**
 * Tunable behaviour in one place. Every number here is a product decision with a
 * battery/reliability trade-off; the comment next to it says which way it leans.
 */

export const RADIUS_LIMITS_M = { min: 100, max: 20_000 } as const;

/** Simultaneous active alarms. Bounded by iOS' 20-region limit (see regionPlanner). */
export const MAX_ACTIVE_ALARMS = 6;

/** iOS monitors at most 20 regions per app; keep one spare for safety. */
export const REGION_BUDGET = 19;

export const FIX_RULES = {
  /** Fixes older than this are ignored (stale cache, delayed batch). */
  maxAgeMs: 2 * 60_000,
  /** Implied speed above this between consecutive fixes means a bad fix. */
  maxPlausibleSpeedMps: 350,
  /** Accuracy floor used when deciding a fix confirms we're inside. */
  minTrustedAccuracyM: 100,
  /** Ambiguous fixes must agree this many times in a row before ringing. */
  ambiguousConfirmations: 2,
  /** A cached fix younger than this can veto a geofence ENTER that is clearly wrong. */
  vetoFixMaxAgeMs: 60_000,
} as const;

export const TRACKING = {
  /** Seconds of travel ahead of the trigger ring where precise tracking starts. */
  approachLeadSeconds: 240,
  /** Seconds of travel ahead of the trigger ring where GPS (high accuracy) starts. */
  finalLeadSeconds: 60,
  approachMarginLimitsM: { min: 1_000, max: 15_000 },
  finalMarginMinM: 500,
  /** Leaving the approach ring by this factor stops tracking (hysteresis). */
  exitHysteresisFactor: 1.3,
  /**
   * Offline backup (Android without internet, where OS geofences go quiet): GPS fixes
   * spaced to about half the fastest possible time to reach the approach ring, picked
   * from these steps (at most 2 minutes apart) so location updates restart rarely.
   */
  backupIntervalStepsMs: [15_000, 30_000, 60_000, 120_000] as readonly number[],
  backupIntervalUnknownMs: 30_000,
  /** Whole-journey service while online and far away: a low-power position this often. */
  cruiseIntervalMs: 120_000,
} as const;

export const RECURRING = {
  /** A recurring alarm re-arms after the user leaves r × factor + extra metres. */
  rearmExitFactor: 1.2,
  rearmExitExtraM: 100,
} as const;

export const ALERTS = {
  /** Follow-up alerts in sleep mode: every 30 s for 5 minutes. */
  sleepModeRepeat: { intervalSeconds: 30, count: 10 },
  /** Follow-up alerts in normal mode. */
  normalRepeat: { intervalSeconds: 60, count: 2 },
  snoozeMinutesOptions: [1, 2, 5, 10] as readonly number[],
  defaultSnoozeMinutes: 2,
  /** "Snooze until closer" shrinks the radius to this share of the current distance. */
  snoozeCloserFactor: 0.5,
} as const;

export const SIGNAL_WATCHDOG = {
  /** No usable fix for this long while tracking → OS-delivered warning notification. */
  timeoutMs: 6 * 60_000,
  /** With slow (offline backup) updates, allow this many missed updates before warning. */
  missedUpdates: 3,
  /** Reschedule at most this often, not on every fix. */
  minRescheduleGapMs: 60_000,
} as const;

export const STORAGE = {
  historyLimit: 100,
  savedPlacesLimit: 200,
  /** Persist distance snapshots at most this often (fixes stay in memory). */
  snapshotPersistIntervalMs: 60_000,
} as const;

export const SEARCH = {
  minQueryLength: 3,
  debounceMs: 450,
  resultLimit: 8,
  cacheSize: 50,
  timeoutMs: 8_000,
} as const;
