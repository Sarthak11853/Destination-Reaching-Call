import type { LatLng } from '../geo/types';

export type TravelMode = 'walk' | 'bicycle' | 'car' | 'bus' | 'metro' | 'train';
export type SoundId = 'beacon' | 'chime' | 'pulse';
export type VibrationId = 'standard' | 'strong' | 'gentle' | 'off';
/** 0 = Sunday … 6 = Saturday (matches Date#getDay). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface Place {
  name: string;
  address?: string;
  coordinate: LatLng;
}

export interface TimeWindow {
  /** Minutes after local midnight. A window may wrap past midnight (start > end). */
  startMinute: number;
  endMinute: number;
}

export interface Recurrence {
  days: Weekday[];
  window: TimeWindow | null;
}

export interface EarlyWarning {
  enabled: boolean;
  /** Extra distance beyond the arrival radius at which the early warning rings. */
  leadM: number;
}

/** Everything the user chooses for one alarm. */
export interface AlarmSettings {
  radiusM: number;
  travelMode: TravelMode;
  earlyWarning: EarlyWarning;
  sound: SoundId;
  vibration: VibrationId;
  /** Repeated, escalating alerts until acknowledged. */
  sleepMode: boolean;
  recurrence: Recurrence | null;
}

export type AlarmStatus = 'armed' | 'paused' | 'ringing' | 'snoozed' | 'done' | 'cancelled';

/** Mutable monitoring state of one alarm. Changed only by the reducer. */
export interface AlarmRuntime {
  status: AlarmStatus;
  /** Start of the current trip (activation, resume or recurring re-arm). */
  tripStartedAt: number;
  earlyWarned: boolean;
  ringingSince: number | null;
  snoozeUntil: number | null;
  /** "Snooze until closer": temporary smaller arrival radius. */
  closerRadiusM: number | null;
  /** Recurring alarms must leave the area before they can ring again. */
  awaitingExit: boolean;
  /** Local day key (YYYY-MM-DD) of the last ring; recurring alarms ring once per day. */
  lastRingDay: string | null;
  /** Consecutive ambiguous-but-probably-inside fixes. */
  ambiguousInside: number;
  /** Whether the OS reports us inside the approach ring (used before any fix arrives). */
  insideApproach: boolean;
  lastDistanceM: number | null;
  lastAccuracyM: number | null;
  lastSpeedMps: number | null;
  lastFixAt: number | null;
}

export interface Alarm {
  id: string;
  place: Place;
  settings: AlarmSettings;
  runtime: AlarmRuntime;
  savedPlaceId?: string;
  createdAt: number;
  updatedAt: number;
}

export type HistoryOutcome = 'arrived' | 'cancelled';

export interface HistoryEntry {
  id: string;
  alarmId: string;
  place: Place;
  radiusM: number;
  travelMode: TravelMode;
  recurring: boolean;
  outcome: HistoryOutcome;
  startedAt: number;
  endedAt: number;
}
