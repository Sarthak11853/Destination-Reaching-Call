import { ALERTS } from '../../config/constants';

/**
 * Notification identifiers. The arrival id is shared by the app's own alert, the
 * snooze reminder and the iOS location-triggered backup, so whichever fires first is
 * replaced — never duplicated — by the next.
 */
export const arrivalNotificationId = (alarmId: string) => `arrival:${alarmId}`;
export const followUpNotificationId = (alarmId: string, k: number) => `arrival:${alarmId}:r${k}`;
export const earlyNotificationId = (alarmId: string) => `early:${alarmId}`;
export const SIGNAL_WATCHDOG_ID = 'signal-watchdog';
export const TRACKING_BLOCKED_ID = 'tracking-blocked';

const MAX_FOLLOW_UPS = Math.max(ALERTS.sleepModeRepeat.count, ALERTS.normalRepeat.count);

export const allArrivalNotificationIds = (alarmId: string) => [
  arrivalNotificationId(alarmId),
  ...Array.from({ length: MAX_FOLLOW_UPS }, (_, k) => followUpNotificationId(alarmId, k + 1)),
];

export type NotificationKind = 'arrival' | 'early' | 'signal' | 'tracking';

export interface NotificationData extends Record<string, unknown> {
  kind: NotificationKind;
  alarmId?: string;
}

export const ACTION_ACKNOWLEDGE = 'ack';
export const ACTION_SNOOZE = 'snooze';
export const ARRIVAL_CATEGORY = 'arrival';
