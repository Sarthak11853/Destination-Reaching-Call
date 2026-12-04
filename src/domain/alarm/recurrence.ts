import type { Recurrence, TimeWindow, Weekday } from './types';

/** Calendar facts about "now", computed once so the reducer stays pure and testable. */
export interface Clock {
  now: number;
  weekday: Weekday;
  /** YYYY-MM-DD in local time. */
  dayKey: string;
  minuteOfDay: number;
}

export function clockAt(now: number): Clock {
  const d = new Date(now);
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    now,
    weekday: d.getDay() as Weekday,
    dayKey: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    minuteOfDay: d.getHours() * 60 + d.getMinutes(),
  };
}

export function isWithinWindow(window: TimeWindow, minuteOfDay: number): boolean {
  const { startMinute: s, endMinute: e } = window;
  return s <= e ? minuteOfDay >= s && minuteOfDay <= e : minuteOfDay >= s || minuteOfDay <= e;
}

/** For windows that wrap midnight, the early-morning part belongs to the previous day's schedule. */
function scheduleWeekday(recurrence: Recurrence, clock: Clock): Weekday {
  const w = recurrence.window;
  if (w && w.startMinute > w.endMinute && clock.minuteOfDay <= w.endMinute) {
    return ((clock.weekday + 6) % 7) as Weekday;
  }
  return clock.weekday;
}

export function isRecurrenceActive(recurrence: Recurrence, clock: Clock): boolean {
  if (!recurrence.days.includes(scheduleWeekday(recurrence, clock))) return false;
  return recurrence.window ? isWithinWindow(recurrence.window, clock.minuteOfDay) : true;
}

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function describeRecurrence(r: Recurrence): string {
  const days = [...r.days].sort();
  const key = days.join(',');
  const dayText =
    key === '0,1,2,3,4,5,6' ? 'Every day' : key === '1,2,3,4,5' ? 'Weekdays' : key === '0,6' ? 'Weekends' : days.map((d) => WEEKDAY_SHORT[d]).join(' ');
  if (!r.window) return dayText;
  const t = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  return `${dayText}, ${t(r.window.startMinute)}–${t(r.window.endMinute)}`;
}
