import { reduceAlarm, type AlarmEffect, type AlarmEvent } from '../alarm/reducer';
import type { Alarm } from '../alarm/types';
import { clock, fixAt, makeAlarm, T0 } from './fixtures';

const types = (effects: AlarmEffect[]) => effects.map((e) => e.type);

function run(alarm: Alarm, events: AlarmEvent[], now = T0) {
  const effects: AlarmEffect[] = [];
  let a = alarm;
  for (const e of events) {
    const r = reduceAlarm(a, e, clock(now));
    a = r.alarm;
    effects.push(...r.effects);
  }
  return { alarm: a, effects };
}

describe('alarm reducer — arrival', () => {
  it('rings once when an accurate fix is inside the radius', () => {
    const { alarm, effects } = run(makeAlarm(), [{ type: 'fix', fix: fixAt(900) }, { type: 'fix', fix: fixAt(500) }]);
    expect(alarm.runtime.status).toBe('ringing');
    expect(types(effects)).toEqual(['ring']);
  });

  it('does not ring outside the radius', () => {
    const { alarm, effects } = run(makeAlarm(), [{ type: 'fix', fix: fixAt(1500) }]);
    expect(alarm.runtime.status).toBe('armed');
    expect(effects).toEqual([]);
    expect(alarm.runtime.lastDistanceM).toBeCloseTo(1500, -1);
  });

  it('needs two ambiguous fixes before ringing on poor accuracy', () => {
    const poor = { accuracyM: 1500 };
    const first = run(makeAlarm(), [{ type: 'fix', fix: fixAt(800, poor) }]);
    expect(first.alarm.runtime.status).toBe('armed');
    const second = run(first.alarm, [{ type: 'fix', fix: fixAt(780, poor) }]);
    expect(second.alarm.runtime.status).toBe('ringing');
  });

  it('a clear outside fix resets the ambiguity counter', () => {
    const poor = { accuracyM: 1500 };
    const { alarm } = run(makeAlarm(), [
      { type: 'fix', fix: fixAt(800, poor) },
      { type: 'fix', fix: fixAt(1200) },
      { type: 'fix', fix: fixAt(800, poor) },
    ]);
    expect(alarm.runtime.status).toBe('armed');
  });

  it('ignores repeated enter events after ringing (no duplicate alarms)', () => {
    const { effects } = run(makeAlarm(), [
      { type: 'regionEnter', ring: 'arrival' },
      { type: 'regionEnter', ring: 'arrival' },
      { type: 'fix', fix: fixAt(100) },
    ]);
    expect(types(effects)).toEqual(['ring']);
  });

  it('lets a recent fix veto a geofence enter that is clearly wrong', () => {
    // 10 s old fix 5 km away; a train could have moved at most 900 m since.
    const cachedFix = fixAt(5000, { timestamp: T0 - 10_000 });
    const { alarm, effects } = run(makeAlarm({ travelMode: 'train' }), [{ type: 'regionEnter', ring: 'arrival', cachedFix }]);
    expect(effects).toEqual([]);
    expect(alarm.runtime.insideApproach).toBe(true);
  });

  it('trusts the geofence when the cached fix is old', () => {
    const cachedFix = fixAt(5000, { timestamp: T0 - 5 * 60_000 });
    const { effects } = run(makeAlarm(), [{ type: 'regionEnter', ring: 'arrival', cachedFix }]);
    expect(types(effects)).toEqual(['ring']);
  });
});

describe('alarm reducer — early warning', () => {
  const settings = { earlyWarning: { enabled: true, leadM: 2000 } };

  it('warns once inside the early ring, then rings at arrival', () => {
    const { alarm, effects } = run(makeAlarm(settings), [
      { type: 'fix', fix: fixAt(2900) },
      { type: 'fix', fix: fixAt(2500) },
      { type: 'regionEnter', ring: 'early' },
      { type: 'fix', fix: fixAt(400) },
    ]);
    expect(types(effects)).toEqual(['earlyWarning', 'ring']);
    expect(alarm.runtime.status).toBe('ringing');
  });

  it('skips the early warning when jumping straight inside the arrival radius', () => {
    const { effects } = run(makeAlarm(settings), [{ type: 'fix', fix: fixAt(300) }, { type: 'regionEnter', ring: 'early' }]);
    expect(types(effects)).toEqual(['ring']);
  });
});

describe('alarm reducer — user actions', () => {
  const ringing = () => run(makeAlarm(), [{ type: 'fix', fix: fixAt(800) }, { type: 'fix', fix: fixAt(700) }]).alarm;

  it('acknowledging a one-off alarm completes it and records history', () => {
    const { alarm, effects } = run(ringing(), [{ type: 'acknowledge' }]);
    expect(alarm.runtime.status).toBe('done');
    expect(effects).toEqual([
      { type: 'silence', alarmId: 'a1' },
      { type: 'history', alarmId: 'a1', outcome: 'arrived' },
    ]);
  });

  it('snooze for minutes schedules a reminder and rings again when it expires', () => {
    const snoozed = run(ringing(), [{ type: 'snoozeFor', minutes: 2 }]);
    expect(snoozed.alarm.runtime.status).toBe('snoozed');
    expect(snoozed.effects).toEqual([
      { type: 'silence', alarmId: 'a1' },
      { type: 'scheduleSnooze', alarmId: 'a1', at: T0 + 120_000 },
    ]);
    expect(run(snoozed.alarm, [{ type: 'tick' }], T0 + 60_000).alarm.runtime.status).toBe('snoozed');
    const woke = run(snoozed.alarm, [{ type: 'tick' }], T0 + 121_000);
    expect(woke.alarm.runtime.status).toBe('ringing');
    expect(types(woke.effects)).toEqual(['ring']);
  });

  it('snooze until closer re-arms with half the remaining distance', () => {
    const { alarm } = run(ringing(), [{ type: 'snoozeUntilCloser' }]);
    expect(alarm.runtime.status).toBe('armed');
    expect(alarm.runtime.closerRadiusM).toBe(350);
    expect(run(alarm, [{ type: 'fix', fix: fixAt(500) }]).alarm.runtime.status).toBe('armed');
    expect(run(alarm, [{ type: 'fix', fix: fixAt(300) }]).alarm.runtime.status).toBe('ringing');
  });

  it('pause stops monitoring and resume re-arms', () => {
    const paused = run(makeAlarm(), [{ type: 'pause' }]).alarm;
    expect(paused.runtime.status).toBe('paused');
    expect(run(paused, [{ type: 'fix', fix: fixAt(100) }]).alarm.runtime.status).toBe('paused');
    expect(run(paused, [{ type: 'resume' }]).alarm.runtime.status).toBe('armed');
  });

  it('cancel is terminal and idempotent', () => {
    const { alarm, effects } = run(makeAlarm(), [{ type: 'cancel' }, { type: 'cancel' }, { type: 'fix', fix: fixAt(10) }]);
    expect(alarm.runtime.status).toBe('cancelled');
    expect(types(effects)).toEqual(['silence', 'cancelSnooze', 'history']);
  });
});

describe('alarm reducer — recurring', () => {
  const weekdays = { recurrence: { days: [1, 2, 3, 4, 5] as (1 | 2 | 3 | 4 | 5)[], window: null } };

  it('re-arms only after leaving the area, and rings once per day', () => {
    let a = run(makeAlarm(weekdays), [{ type: 'fix', fix: fixAt(500) }]).alarm;
    expect(a.runtime.status).toBe('ringing');
    a = run(a, [{ type: 'acknowledge' }]).alarm;
    expect(a.runtime).toMatchObject({ status: 'armed', awaitingExit: true });

    // Bouncing around the boundary does not re-arm or ring again.
    a = run(a, [{ type: 'fix', fix: fixAt(1100) }, { type: 'fix', fix: fixAt(900) }]).alarm;
    expect(a.runtime.status).toBe('armed');
    expect(a.runtime.awaitingExit).toBe(true);

    // Leaving beyond r × 1.2 + 100 m re-arms, but the same day it stays quiet.
    a = run(a, [{ type: 'fix', fix: fixAt(1400) }]).alarm;
    expect(a.runtime.awaitingExit).toBe(false);
    a = run(a, [{ type: 'fix', fix: fixAt(500) }]).alarm;
    expect(a.runtime.status).toBe('armed');

    // Next day it rings again.
    const nextDay = T0 + 24 * 3600_000;
    a = run(a, [{ type: 'regionExit', ring: 'arrival' }], nextDay).alarm;
    expect(run(a, [{ type: 'fix', fix: fixAt(500, { timestamp: nextDay }) }], nextDay).alarm.runtime.status).toBe('ringing');
  });

  it('stays quiet outside the configured days and time window', () => {
    const saturday = new Date(2026, 11, 5, 8, 30).getTime();
    expect(run(makeAlarm(weekdays), [{ type: 'fix', fix: fixAt(100, { timestamp: saturday }) }], saturday).alarm.runtime.status).toBe('armed');

    const morning = { recurrence: { days: [3] as 3[], window: { startMinute: 7 * 60, endMinute: 8 * 60 } } };
    const r = run(makeAlarm(morning), [{ type: 'fix', fix: fixAt(100) }]); // 08:30 Wednesday
    expect(r.alarm.runtime).toMatchObject({ status: 'armed', awaitingExit: true });
  });
});
