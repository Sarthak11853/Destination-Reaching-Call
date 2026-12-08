import type { Alarm } from '../domain/alarm/types';
import type { LocationFix } from '../domain/geo/types';
import type { PlannedRegion } from '../domain/monitoring/regionPlanner';
import type { TrackingPlan } from '../domain/monitoring/trackingPolicy';

/**
 * The engine's view of the operating system. Implementations live in src/services;
 * tests and the dev simulator provide their own. Keeping this surface small is what
 * makes the core logic portable and testable.
 */

export interface GeofencePort {
  /** Replaces all registered geofences with `regions` (empty → stop geofencing). */
  apply(regions: PlannedRegion[]): Promise<void>;
  isRunning(): Promise<boolean>;
}

/**
 * - running: updates flow from a proper (foreground) location service.
 * - limited: updates are registered, but without a foreground service, so the OS
 *   throttles them (Android: a few per hour in the background).
 * - blocked: the OS refused the request.
 */
export type TrackingResult = 'running' | 'stopped' | 'limited' | 'blocked';

export interface TrackingPort {
  /**
   * Android: the location service may start only while the app is on screen, so it is
   * started when the alarm is set and held for the whole journey.
   */
  readonly holdsServiceForJourney: boolean;
  /** Whether a location service may be started right now (the app is on screen). */
  canStartService(): boolean;
  /** Starts, reconfigures or stops background location updates. */
  apply(plan: TrackingPlan): Promise<TrackingResult>;
  isRunning(): Promise<boolean>;
  /** A cached fix no older than maxAgeMs, without powering up GPS. */
  cachedFix(maxAgeMs: number): Promise<LocationFix | null>;
}

export interface AlertPort {
  ring(alarm: Alarm): Promise<void>;
  silence(alarmId: string): Promise<void>;
  earlyWarning(alarm: Alarm): Promise<void>;
  scheduleSnooze(alarm: Alarm, at: number): Promise<void>;
  cancelSnooze(alarmId: string): Promise<void>;
  /** Schedules (or with null, cancels) the OS-delivered "location signal lost" warning. */
  setSignalWatchdog(at: number | null, destinations: string[]): Promise<void>;
  /** Tracking is limited or refused by the OS; shown once per journey, not per event. */
  trackingBlocked(destinations: string[]): Promise<void>;
  clearTrackingBlocked(): Promise<void>;
  cancelAll(): Promise<void>;
}

/** iOS: system-delivered location notifications that work even if the app is force-quit. */
export interface RegionBackupPort {
  readonly supported: boolean;
  apply(regions: PlannedRegion[], alarms: ReadonlyMap<string, Alarm>): Promise<void>;
}

export interface ConnectivityPort {
  /** Whether Wi-Fi/cell positioning works now (false on Android without internet). */
  coarseLocationAvailable(): Promise<boolean>;
}

export interface EnginePorts {
  geofences: GeofencePort;
  tracking: TrackingPort;
  alerts: AlertPort;
  backups: RegionBackupPort;
  connectivity: ConnectivityPort;
  now: () => number;
}
