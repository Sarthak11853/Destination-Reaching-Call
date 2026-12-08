import { defaultAlarmSettings } from '../../domain/alarm/factory';
import { destinationPoint } from '../../domain/geo/geo';
import type { LocationFix } from '../../domain/geo/types';
import type { PlannedRegion } from '../../domain/monitoring/regionPlanner';
import type { TrackingPlan } from '../../domain/monitoring/trackingPolicy';
import { DEFAULT_PREFERENCES } from '../../domain/settings/types';
import { alarmsPersistence, historyPersistence, resetAll } from '../../state/stores';
import { MonitoringEngine } from '../MonitoringEngine';
import type { AlertPort, EnginePorts } from '../ports';

const DEST = { latitude: 48.8584, longitude: 2.2945 };

function fakePorts() {
  let now = new Date(2026, 11, 2, 9, 0).getTime();
  const log: string[] = [];
  const state = {
    regions: [] as PlannedRegion[],
    tracking: null as TrackingPlan | null,
    watchdog: null as number | null,
    blockTracking: false,
    online: true,
    /** Android-like: hold one service for the journey; it starts only in the foreground. */
    android: false,
    foreground: true,
    /** The service was never started in this runtime, so background updates are throttled. */
    serviceHeld: false,
    applies: [] as string[],
  };
  const alerts: AlertPort = {
    ring: async (a) => void log.push(`ring:${a.id}`),
    silence: async (id) => void log.push(`silence:${id}`),
    earlyWarning: async (a) => void log.push(`early:${a.id}`),
    scheduleSnooze: async (a, at) => void log.push(`snooze:${a.id}@${at - now}`),
    cancelSnooze: async (id) => void log.push(`cancelSnooze:${id}`),
    setSignalWatchdog: async (at) => void (state.watchdog = at),
    trackingBlocked: async () => void log.push('blocked'),
    clearTrackingBlocked: async () => undefined,
    cancelAll: async () => void log.push('cancelAll'),
  };
  const ports: EnginePorts = {
    geofences: { apply: async (r) => void (state.regions = r), isRunning: async () => state.regions.length > 0 },
    tracking: {
      get holdsServiceForJourney() {
        return state.android;
      },
      canStartService: () => !state.android || state.foreground,
      apply: async (plan) => {
        state.applies.push(plan.tier);
        if (plan.tier === 'off') {
          state.tracking = null;
          state.serviceHeld = false;
          return 'stopped';
        }
        if (state.blockTracking) return 'blocked';
        state.tracking = plan;
        if (!state.android) return 'running';
        if (state.foreground) state.serviceHeld = true;
        return state.serviceHeld ? 'running' : 'limited';
      },
      isRunning: async () => state.tracking != null,
      cachedFix: async () => null,
    },
    alerts,
    backups: { supported: false, apply: async () => undefined },
    connectivity: { coarseLocationAvailable: async () => state.online },
    now: () => now,
  };
  return { ports, log, state, advance: (ms: number) => (now += ms), now: () => now };
}

const fixAt = (meters: number, at: number, accuracyM = 15): LocationFix => ({
  ...destinationPoint(DEST, 180, meters),
  accuracyM,
  speedMps: 20,
  timestamp: at,
});

const draft = (radiusM = 1000) => ({
  place: { name: 'Eiffel Tower', coordinate: DEST },
  settings: { ...defaultAlarmSettings(DEFAULT_PREFERENCES, { travelMode: 'train' }), radiusM },
});

beforeEach(async () => {
  await resetAll();
});

describe('MonitoringEngine', () => {
  it('runs a full journey: geofences only → approach → GPS → ring → cleanup', async () => {
    const f = fakePorts();
    const engine = new MonitoringEngine(f.ports);

    const alarm = await engine.createAlarm(draft(), fixAt(40_000, f.now()));
    expect(f.state.regions.map((r) => r.id.split(':')[1])).toEqual(['arrival', 'approach']);
    expect(f.state.tracking).toBeNull(); // far away: no location hardware
    expect(engine.getHealth()).toBe('geofences');

    f.advance(25 * 60_000); // ~25 minutes of travel later the OS reports the approach ring
    await engine.handleGeofenceEvent(`ny:approach:${alarm.id}`, 'enter');
    expect(f.state.tracking?.tier).toBe('approach');
    expect(f.state.watchdog).not.toBeNull();

    f.advance(5 * 60_000);
    await engine.handleLocationFixes([fixAt(1_500, f.now())]);
    expect(f.state.tracking?.tier).toBe('final');

    f.advance(30_000);
    await engine.handleLocationFixes([fixAt(800, f.now())]);
    await engine.handleGeofenceEvent(`ny:arrival:${alarm.id}`, 'enter'); // late OS event: no duplicate
    expect(f.log).toEqual([`ring:${alarm.id}`]);
    expect(f.state.tracking).toBeNull(); // ringing: tracking stops immediately
    expect(f.state.regions).toEqual([]);
    expect(f.state.watchdog).toBeNull();

    await engine.dispatch(alarm.id, { type: 'acknowledge' });
    expect(alarmsPersistence.store.getState().alarms).toEqual([]);
    expect(historyPersistence.store.getState().entries[0]).toMatchObject({ outcome: 'arrived', place: { name: 'Eiffel Tower' } });
    expect(engine.getHealth()).toBe('idle');
  });

  it('starts precise tracking immediately when created near the destination', async () => {
    const f = fakePorts();
    const engine = new MonitoringEngine(f.ports);
    await engine.createAlarm(draft(), fixAt(3_000, f.now()));
    expect(f.state.tracking?.tier).toBe('approach');
  });

  it('keeps the arrival geofence and warns the user when tracking is blocked', async () => {
    const f = fakePorts();
    f.state.blockTracking = true;
    const engine = new MonitoringEngine(f.ports);
    const alarm = await engine.createAlarm(draft());
    await engine.handleGeofenceEvent(`ny:approach:${alarm.id}`, 'enter');
    expect(f.log).toContain('blocked');
    expect(engine.getHealth()).toBe('blocked');
    // Told once, not on every event.
    await engine.handleLocationFixes([fixAt(3_000, f.now())]);
    await engine.handleLocationFixes([fixAt(2_000, f.now() + 30_000)]);
    expect(f.log.filter((l) => l === 'blocked')).toHaveLength(1);
    expect(f.state.regions.some((r) => r.id === `ny:arrival:${alarm.id}`)).toBe(true);

    await engine.handleGeofenceEvent(`ny:arrival:${alarm.id}`, 'enter');
    expect(f.log).toContain(`ring:${alarm.id}`);
  });

  it('snoozes, then rings again when the app wakes after the snooze', async () => {
    const f = fakePorts();
    const engine = new MonitoringEngine(f.ports);
    const alarm = await engine.createAlarm(draft());
    await engine.handleGeofenceEvent(`ny:arrival:${alarm.id}`, 'enter');
    await engine.dispatch(alarm.id, { type: 'snoozeFor', minutes: 2 });
    expect(f.log).toEqual([`ring:${alarm.id}`, `silence:${alarm.id}`, `snooze:${alarm.id}@120000`]);

    f.advance(125_000);
    await engine.tick();
    expect(alarmsPersistence.store.getState().alarms[0]?.runtime.status).toBe('ringing');
  });

  it('serialises concurrent OS events so an arrival rings exactly once', async () => {
    const f = fakePorts();
    const engine = new MonitoringEngine(f.ports);
    const alarm = await engine.createAlarm(draft());
    await Promise.all([
      engine.handleGeofenceEvent(`ny:arrival:${alarm.id}`, 'enter'),
      engine.handleLocationFixes([fixAt(200, f.now())]),
      engine.handleGeofenceEvent(`ny:arrival:${alarm.id}`, 'enter'),
    ]);
    expect(f.log.filter((l) => l.startsWith('ring'))).toHaveLength(1);
  });

  it('persists state so a fresh runtime (headless boot) continues correctly', async () => {
    const f = fakePorts();
    const alarm = await new MonitoringEngine(f.ports).createAlarm(draft());
    const saved = alarmsPersistence.store.getState().alarms;
    // Simulate a new process: wipe memory, keep storage.
    alarmsPersistence.store.setState({ alarms: [] });
    alarmsPersistence.store.setState({ alarms: saved });
    await new MonitoringEngine(f.ports).handleGeofenceEvent(`ny:arrival:${alarm.id}`, 'enter');
    expect(f.log).toEqual([`ring:${alarm.id}`]);
  });

  it('falls back to occasional GPS checks while offline, and stops them back online', async () => {
    const f = fakePorts();
    f.state.online = false;
    const engine = new MonitoringEngine(f.ports);
    const alarm = await engine.createAlarm(draft(), fixAt(200_000, f.now()));
    expect(f.state.tracking).toMatchObject({ tier: 'backup', accuracy: 'high', timeIntervalMs: 120_000 });
    expect(engine.getHealth()).toBe('backup');
    // Far away, a lost signal (underground) is not worth a warning yet.
    expect(f.state.watchdog).toBeNull();

    f.advance(40 * 60_000);
    await engine.handleLocationFixes([fixAt(9_000, f.now())]);
    expect(f.state.tracking?.timeIntervalMs).toBe(15_000);

    f.advance(30_000);
    await engine.handleLocationFixes([fixAt(5_000, f.now())]);
    expect(f.state.tracking).toMatchObject({ tier: 'approach', accuracy: 'high' });
    expect(f.state.watchdog).not.toBeNull();

    f.state.online = true;
    f.advance(30_000);
    await engine.handleLocationFixes([fixAt(4_500, f.now())]);
    expect(f.state.tracking).toMatchObject({ tier: 'approach', accuracy: 'balanced' });

    await engine.dispatch(alarm.id, { type: 'cancel' });
    expect(f.state.tracking).toBeNull();
  });

  it('uses no location hardware far away while online', async () => {
    const f = fakePorts();
    const engine = new MonitoringEngine(f.ports);
    await engine.createAlarm(draft(), fixAt(200_000, f.now()));
    expect(f.state.tracking).toBeNull();
    expect(engine.getHealth()).toBe('geofences');
  });

  describe('Android whole-journey service', () => {
    it('starts the service with the alarm and reconfigures it from the background', async () => {
      const f = fakePorts();
      f.state.android = true;
      const engine = new MonitoringEngine(f.ports);
      const alarm = await engine.createAlarm(draft(), fixAt(200_000, f.now())); // on screen
      expect(f.state.tracking).toMatchObject({ tier: 'cruise' });
      expect(engine.getHealth()).toBe('journey');

      // Phone locked, then the train loses its connection.
      f.state.foreground = false;
      f.state.online = false;
      f.advance(60_000);
      await engine.handleLocationFixes([fixAt(197_000, f.now())]);
      expect(f.state.tracking).toMatchObject({ tier: 'backup', accuracy: 'high' });
      expect(engine.getHealth()).toBe('backup');

      f.advance(50 * 60_000);
      await engine.handleLocationFixes([fixAt(1_500, f.now())]);
      expect(f.state.tracking?.tier).toBe('final');
      await engine.handleLocationFixes([fixAt(800, f.now() + 5_000)]);
      expect(f.log).toContain(`ring:${alarm.id}`);
      expect(f.log).not.toContain('blocked');
    });

    it('reports throttled tracking once, and recovers when the app is opened', async () => {
      const f = fakePorts();
      f.state.android = true;
      f.state.foreground = false; // e.g. a recurring alarm's window opened in the background
      const engine = new MonitoringEngine(f.ports);
      await engine.createAlarm(draft(), fixAt(200_000, f.now()));
      expect(engine.getHealth()).toBe('limited');
      await engine.handleLocationFixes([fixAt(198_000, f.now() + 60_000)]);
      await engine.handleLocationFixes([fixAt(196_000, f.now() + 120_000)]);
      expect(f.log.filter((l) => l === 'blocked')).toHaveLength(1);
      expect(f.state.applies).toHaveLength(1); // no retry loop in the background

      f.state.foreground = true;
      await engine.tick();
      expect(engine.getHealth()).toBe('journey');
    });
  });

  it('delete-all stops monitoring and erases data', async () => {
    const f = fakePorts();
    const engine = new MonitoringEngine(f.ports);
    await engine.createAlarm(draft());
    await engine.deleteAllData();
    expect(f.state.regions).toEqual([]);
    expect(f.log).toContain('cancelAll');
    expect(alarmsPersistence.store.getState().alarms).toEqual([]);
  });
});
