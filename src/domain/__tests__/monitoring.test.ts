import { reduceAlarm } from '../alarm/reducer';
import { clockAt, isRecurrenceActive } from '../alarm/recurrence';
import { filterFixes } from '../monitoring/fixAssessment';
import { planRegions } from '../monitoring/regionPlanner';
import { parseRingId, ringId } from '../monitoring/rings';
import { backupIntervalMs, planTracking, tierForAlarm } from '../monitoring/trackingPolicy';
import { clock, fixAt, makeAlarm, T0 } from './fixtures';

describe('ring ids', () => {
  it('round-trips', () => {
    expect(parseRingId(ringId('abc:1', 'approach'))).toEqual({ alarmId: 'abc:1', kind: 'approach' });
    expect(parseRingId('other:arrival:1')).toBeNull();
  });
});

describe('region planner', () => {
  it('plans arrival, approach and early rings for an armed alarm', () => {
    const alarm = makeAlarm({ travelMode: 'train', earlyWarning: { enabled: true, leadM: 2000 } });
    const { geofences, backups } = planRegions([alarm], { includeBackups: true });
    const byKind = Object.fromEntries(geofences.map((g) => [parseRingId(g.id)!.kind, g.radiusM]));
    expect(byKind.arrival).toBe(1000);
    expect(byKind.early).toBe(3000);
    expect(byKind.approach).toBe(3000 + 4800); // 20 m/s × 240 s
    expect(backups).toHaveLength(1);
  });

  it('registers nothing for paused, ringing or finished alarms', () => {
    const paused = reduceAlarm(makeAlarm(), { type: 'pause' }, clock()).alarm;
    expect(planRegions([paused], { includeBackups: true })).toEqual({ geofences: [], backups: [] });
  });

  it('respects the region budget by priority', () => {
    const alarms = Array.from({ length: 6 }, (_, i) => ({ ...makeAlarm({ earlyWarning: { enabled: true, leadM: 1000 } }), id: `a${i}`, createdAt: i }));
    const { geofences, backups } = planRegions(alarms, { includeBackups: true, budget: 19 });
    expect(geofences.length + backups.length).toBe(19);
    expect(geofences.filter((g) => g.id.includes(':arrival:'))).toHaveLength(6);
    expect(backups).toHaveLength(6);
    expect(geofences.filter((g) => g.id.includes(':early:'))).toHaveLength(1);
  });

  it('uses a wider exit-only ring for recurring alarms awaiting exit', () => {
    const base = makeAlarm({ recurrence: { days: [3], window: null } });
    const alarm = { ...base, runtime: { ...base.runtime, awaitingExit: true } };
    const { geofences, backups } = planRegions([alarm], { includeBackups: true });
    expect(geofences).toEqual([expect.objectContaining({ radiusM: 1300, notifyOnEnter: false, notifyOnExit: true })]);
    expect(backups).toEqual([]);
  });
});

describe('tracking policy', () => {
  const withFix = (meters: number) => reduceAlarm(makeAlarm({ travelMode: 'train' }), { type: 'fix', fix: fixAt(meters) }, clock()).alarm;

  it('uses no location hardware far away', () => {
    expect(tierForAlarm(makeAlarm(), clock(), 'off')).toBe('off');
    expect(tierForAlarm(withFix(20_000), clock(), 'off')).toBe('off');
  });

  it('escalates from approach (balanced) to final (GPS) as the user nears', () => {
    expect(tierForAlarm(withFix(5_000), clock(), 'off')).toBe('approach');
    expect(tierForAlarm(withFix(2_100), clock(), 'approach')).toBe('final');
    expect(planTracking([withFix(2_100)], clock(), 'off')).toMatchObject({ tier: 'final', accuracy: 'high' });
  });

  it('applies hysteresis before switching off', () => {
    // approach limit = 1000 + 4800 = 5800 m; with hysteresis ×1.3 = 7240 m
    expect(tierForAlarm(withFix(6_500), clock(), 'off')).toBe('off');
    expect(tierForAlarm(withFix(6_500), clock(), 'approach')).toBe('approach');
  });

  it('falls back to the OS approach-ring state when no fix is known', () => {
    const inside = reduceAlarm(makeAlarm(), { type: 'regionEnter', ring: 'approach' }, clock()).alarm;
    expect(tierForAlarm(inside, clock(), 'off')).toBe('approach');
  });

  describe('offline (no Wi-Fi/cell positioning)', () => {
    const offline = { coarseAvailable: false, holdService: false };

    it('checks GPS occasionally instead of trusting geofences when far away', () => {
      expect(tierForAlarm(makeAlarm(), clock(), 'off', offline)).toBe('backup');
      expect(planTracking([withFix(60_000)], clock(), 'off', offline)).toMatchObject({ tier: 'backup', accuracy: 'high' });
    });

    it('spaces checks by how soon the approach ring could be reached', () => {
      // train: top speed 90 m/s; approach edge 1000 + 4800 m
      expect(backupIntervalMs(withFix(200_000), clock())).toBe(120_000); // ~36 min away: capped at 2 min
      expect(backupIntervalMs(withFix(20_000), clock())).toBe(60_000); // ~2.6 min away
      expect(backupIntervalMs(withFix(7_000), clock())).toBe(15_000);
      expect(backupIntervalMs(makeAlarm(), clock())).toBe(30_000); // distance unknown
    });

    it('uses GPS for the approach tier, since balanced accuracy needs internet', () => {
      expect(planTracking([withFix(5_000)], clock(), 'off', offline)).toMatchObject({ tier: 'approach', accuracy: 'high' });
      expect(planTracking([withFix(5_000)], clock(), 'off')).toMatchObject({ tier: 'approach', accuracy: 'balanced' });
    });

    it('still uses nothing for alarms that cannot ring', () => {
      const paused = reduceAlarm(makeAlarm(), { type: 'pause' }, clock()).alarm;
      expect(planTracking([paused], clock(), 'off', offline).tier).toBe('off');
    });
  });

  describe('whole-journey service (Android)', () => {
    const held = { coarseAvailable: true, holdService: true };

    it('keeps a low-power service far away instead of nothing', () => {
      expect(planTracking([withFix(60_000)], clock(), 'off', held)).toMatchObject({ tier: 'cruise', accuracy: 'low', timeIntervalMs: 120_000 });
      expect(planTracking([withFix(5_000)], clock(), 'cruise', held)).toMatchObject({ tier: 'approach', accuracy: 'balanced' });
    });

    it('switches the held service to GPS when offline', () => {
      expect(planTracking([withFix(60_000)], clock(), 'cruise', { ...held, coarseAvailable: false })).toMatchObject({ tier: 'backup', accuracy: 'high' });
    });

    it('holds the service through a snooze, but not while paused', () => {
      const ringing = reduceAlarm(makeAlarm(), { type: 'regionEnter', ring: 'arrival' }, clock()).alarm;
      const snoozed = reduceAlarm(ringing, { type: 'snoozeFor', minutes: 5 }, clock()).alarm;
      expect(snoozed.runtime.status).toBe('snoozed');
      expect(planTracking([snoozed], clock(), 'final', held).tier).toBe('cruise');
      const paused = reduceAlarm(makeAlarm(), { type: 'pause' }, clock()).alarm;
      expect(planTracking([paused], clock(), 'cruise', held).tier).toBe('off');
    });
  });

  it('never tracks recurring alarms outside their schedule', () => {
    const sunday = new Date(2026, 11, 6, 9).getTime();
    const alarm = reduceAlarm(makeAlarm({ recurrence: { days: [1], window: null } }), { type: 'regionEnter', ring: 'approach' }, clockAt(sunday)).alarm;
    expect(tierForAlarm(alarm, clockAt(sunday), 'off')).toBe('off');
  });
});

describe('fix filtering', () => {
  it('drops stale, out-of-order and teleporting fixes', () => {
    const good = fixAt(5000, { timestamp: T0 - 10_000 });
    const stale = fixAt(4000, { timestamp: T0 - 10 * 60_000 });
    const teleport = fixAt(-50_000, { timestamp: T0 - 5_000 });
    const next = fixAt(4800, { timestamp: T0 });
    expect(filterFixes([next, stale, teleport, good], null, T0)).toEqual([good, next]);
  });
});

describe('recurrence windows', () => {
  it('handles windows that wrap past midnight', () => {
    const r = { days: [5] as 5[], window: { startMinute: 22 * 60, endMinute: 2 * 60 } }; // Friday night
    expect(isRecurrenceActive(r, clockAt(new Date(2026, 11, 4, 23, 0).getTime()))).toBe(true); // Fri 23:00
    expect(isRecurrenceActive(r, clockAt(new Date(2026, 11, 5, 1, 0).getTime()))).toBe(true); // Sat 01:00 → Friday's window
    expect(isRecurrenceActive(r, clockAt(new Date(2026, 11, 5, 23, 0).getTime()))).toBe(false); // Sat 23:00
  });
});
