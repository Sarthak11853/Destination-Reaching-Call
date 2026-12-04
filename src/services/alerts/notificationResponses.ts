import * as Notifications from 'expo-notifications';
import { engine } from '../../engine';
import { ACTION_ACKNOWLEDGE, ACTION_SNOOZE, type NotificationData } from './notificationIds';

/**
 * Foreground presentation: while the app is open, the Alarm screen itself plays the
 * alarm, so arrival notifications are listed silently instead of doubling the sound.
 */
export function installForegroundHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async (n) => {
      const data = n.request.content.data as Partial<NotificationData>;
      const inAppAlarm = data.kind === 'arrival';
      return { shouldShowBanner: !inAppAlarm, shouldShowList: true, shouldPlaySound: !inAppAlarm, shouldSetBadge: false };
    },
  });
}

export type NotificationRoute = { pathname: '/alarm/[id]' | '/journey/[id]'; params: { id: string } } | '/' | null;

/** Applies a notification tap/action to the engine and returns where to navigate. */
export async function handleNotificationResponse(response: Notifications.NotificationResponse): Promise<NotificationRoute> {
  const data = response.notification.request.content.data as Partial<NotificationData>;
  const alarmId = typeof data.alarmId === 'string' ? data.alarmId : undefined;
  switch (data.kind) {
    case 'arrival': {
      if (!alarmId) return '/';
      const action =
        response.actionIdentifier === ACTION_ACKNOWLEDGE ? 'acknowledge' : response.actionIdentifier === ACTION_SNOOZE ? 'snooze' : 'open';
      await engine.handleArrivalNotification(alarmId, action);
      return action === 'open' ? { pathname: '/alarm/[id]', params: { id: alarmId } } : '/';
    }
    case 'early':
    case 'signal':
      return alarmId ? { pathname: '/journey/[id]', params: { id: alarmId } } : '/';
    case 'tracking':
      // The app is now in the foreground, where starting precise tracking is allowed.
      await engine.reconcile();
      return '/';
    default:
      return null;
  }
}
