import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { EARLY_WARNING_SOUND, SOUNDS, VIBRATIONS } from '../../config/alertCatalog';
import { ALERTS } from '../../config/constants';
import type { Alarm, SoundId, VibrationId } from '../../domain/alarm/types';
import { formatDistance } from '../../domain/geo/format';
import { arrivalRadiusM } from '../../domain/monitoring/rings';
import type { AlertPort } from '../../engine/ports';
import { preferencesPersistence } from '../../state/stores';
import {
  ACTION_ACKNOWLEDGE,
  ACTION_SNOOZE,
  ARRIVAL_CATEGORY,
  allArrivalNotificationIds,
  arrivalNotificationId,
  earlyNotificationId,
  followUpNotificationId,
  type NotificationData,
  SIGNAL_WATCHDOG_ID,
  TRACKING_BLOCKED_ID,
} from './notificationIds';

/**
 * Local notifications via expo-notifications. No push, no server.
 *
 * Android channel sound and vibration are immutable once created, so arrival channels
 * are keyed by (sound, vibration) and created on demand. Arrival channels use the
 * ALARM audio stream so they follow the alarm volume rather than the ringer.
 */

const isAndroid = Platform.OS === 'android';
const CHANNEL_VERSION = 'v1';
const EARLY_CHANNEL = `early_${CHANNEL_VERSION}`;
const STATUS_CHANNEL = `status_${CHANNEL_VERSION}`;

export const arrivalChannelId = (sound: SoundId, vibration: VibrationId) => `arrival_${sound}_${vibration}_${CHANNEL_VERSION}`;

let setup: Promise<void> | null = null;
const ensuredChannels = new Set<string>();

/** Idempotent; safe to call from headless boots. */
export function ensureNotificationSetup(): Promise<void> {
  setup ??= (async () => {
    await Notifications.setNotificationCategoryAsync(ARRIVAL_CATEGORY, [
      { identifier: ACTION_ACKNOWLEDGE, buttonTitle: "I'm awake", options: { opensAppToForeground: true } },
      { identifier: ACTION_SNOOZE, buttonTitle: `Snooze ${ALERTS.defaultSnoozeMinutes} min`, options: { opensAppToForeground: true } },
    ]);
    if (!isAndroid) return;
    await Notifications.setNotificationChannelAsync(EARLY_CHANNEL, {
      name: 'Early warnings',
      description: 'A gentle heads-up a few minutes before your arrival alarm.',
      importance: Notifications.AndroidImportance.HIGH,
      sound: SOUNDS[EARLY_WARNING_SOUND].file,
      vibrationPattern: VIBRATIONS.gentle.pattern,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
    await Notifications.setNotificationChannelAsync(STATUS_CHANNEL, {
      name: 'Monitoring status',
      description: 'Warnings about lost location signal or restricted background tracking.',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  })().catch((e) => {
    setup = null;
    throw e;
  });
  return setup;
}

async function ensureArrivalChannel(sound: SoundId, vibration: VibrationId): Promise<string> {
  const id = arrivalChannelId(sound, vibration);
  if (!isAndroid || ensuredChannels.has(id)) return id;
  const pattern = VIBRATIONS[vibration].pattern;
  await Notifications.setNotificationChannelAsync(id, {
    name: `Arrival alarm · ${SOUNDS[sound].label} · ${VIBRATIONS[vibration].label} vibration`,
    description: 'Rings when you reach your destination.',
    importance: Notifications.AndroidImportance.MAX,
    sound: SOUNDS[sound].file,
    audioAttributes: {
      usage: Notifications.AndroidAudioUsage.ALARM,
      contentType: Notifications.AndroidAudioContentType.SONIFICATION,
    },
    enableVibrate: pattern != null,
    vibrationPattern: pattern,
    // Only takes effect if the user grants Do Not Disturb access; never assumed.
    bypassDnd: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
  ensuredChannels.add(id);
  return id;
}

function arrivalContent(alarm: Alarm, title: string): Notifications.NotificationContentInput {
  const { sound } = alarm.settings;
  const data: NotificationData = { kind: 'arrival', alarmId: alarm.id };
  return {
    title,
    body: `You're within ${formatDistance(arrivalRadiusM(alarm), preferencesPersistence.store.getState().prefs.units)} of ${alarm.place.name}. Time to get ready.`,
    data,
    sound: SOUNDS[sound].file,
    vibrate: VIBRATIONS[alarm.settings.vibration].pattern ?? undefined,
    priority: Notifications.AndroidNotificationPriority.MAX,
    categoryIdentifier: ARRIVAL_CATEGORY,
    interruptionLevel: 'timeSensitive',
    sticky: true,
    autoDismiss: false,
  };
}

const dateTrigger = (at: number, channelId: string): Notifications.DateTriggerInput => ({
  type: Notifications.SchedulableTriggerInputTypes.DATE,
  date: at,
  channelId,
  // setAlarmClock(): not deferred by Doze/OEM battery savers. Falls back to best
  // effort automatically when the user has not allowed exact alarms.
  delivery: 'alarmClock',
});

/** Presents (or schedules at `startAt`) the arrival alert plus its follow-up alerts. */
async function scheduleArrival(alarm: Alarm, title: string, startAt: number | null) {
  await ensureNotificationSetup();
  const channelId = await ensureArrivalChannel(alarm.settings.sound, alarm.settings.vibration);
  const content = arrivalContent(alarm, title);
  await Notifications.scheduleNotificationAsync({
    identifier: arrivalNotificationId(alarm.id),
    content,
    trigger: startAt == null ? (isAndroid ? { channelId } : null) : dateTrigger(startAt, channelId),
  });
  const { intervalSeconds, count } = alarm.settings.sleepMode ? ALERTS.sleepModeRepeat : ALERTS.normalRepeat;
  const base = startAt ?? Date.now();
  for (let k = 1; k <= count; k++) {
    await Notifications.scheduleNotificationAsync({
      identifier: followUpNotificationId(alarm.id, k),
      content: { ...content, title: `${title} (reminder ${k})` },
      trigger: dateTrigger(base + k * intervalSeconds * 1000, channelId),
    });
  }
}

async function cancelArrival(alarmId: string, dismissPresented: boolean) {
  for (const id of allArrivalNotificationIds(alarmId)) {
    await Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined);
    if (dismissPresented) await Notifications.dismissNotificationAsync(id).catch(() => undefined);
  }
}

export const notificationAlerts: AlertPort = {
  ring: (alarm) => scheduleArrival(alarm, `Wake up — ${alarm.place.name} is near`, null),

  silence: (alarmId) => cancelArrival(alarmId, true),

  async earlyWarning(alarm) {
    await ensureNotificationSetup();
    const data: NotificationData = { kind: 'early', alarmId: alarm.id };
    await Notifications.scheduleNotificationAsync({
      identifier: earlyNotificationId(alarm.id),
      content: {
        title: `Getting close to ${alarm.place.name}`,
        body: 'Your arrival alarm will ring soon. Start getting ready.',
        data,
        sound: SOUNDS[EARLY_WARNING_SOUND].file,
        interruptionLevel: 'timeSensitive',
      },
      trigger: isAndroid ? { channelId: EARLY_CHANNEL } : null,
    });
  },

  scheduleSnooze: (alarm, at) => scheduleArrival(alarm, `Snooze over — ${alarm.place.name}`, at),

  cancelSnooze: (alarmId) => cancelArrival(alarmId, false),

  async setSignalWatchdog(at, destinations) {
    await Notifications.cancelScheduledNotificationAsync(SIGNAL_WATCHDOG_ID).catch(() => undefined);
    if (at == null) return;
    await ensureNotificationSetup();
    const data: NotificationData = { kind: 'signal' };
    await Notifications.scheduleNotificationAsync({
      identifier: SIGNAL_WATCHDOG_ID,
      content: {
        title: 'Location signal lost',
        body: `No location update for a few minutes on the way to ${destinations.join(', ') || 'your destination'}. Underground or in a tunnel your alarm may ring late — keep an eye on the stops.`,
        data,
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: STATUS_CHANNEL },
    });
  },

  async trackingBlocked(destinations) {
    await ensureNotificationSetup();
    const data: NotificationData = { kind: 'tracking' };
    await Notifications.scheduleNotificationAsync({
      identifier: TRACKING_BLOCKED_ID,
      content: {
        title: 'Tap once to keep following your trip',
        body: `Android paused NearYet's location service (after a restart or by battery saving). Your alarm for ${destinations.join(', ') || 'your destination'} is still set, but may ring late until you open NearYet once.`,
        data,
      },
      trigger: isAndroid ? { channelId: STATUS_CHANNEL } : null,
    });
  },

  clearTrackingBlocked: () => Notifications.dismissNotificationAsync(TRACKING_BLOCKED_ID).catch(() => undefined),

  async cancelAll() {
    await Notifications.cancelAllScheduledNotificationsAsync();
    await Notifications.dismissAllNotificationsAsync();
  },
};
