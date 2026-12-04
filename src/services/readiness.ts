import * as Battery from 'expo-battery';
import * as IntentLauncher from 'expo-intent-launcher';
import { Platform } from 'react-native';
import {
  openAppSettings,
  readPermissions,
  requestExactAlarms,
  requestLocationAccess,
  requestNotificationAccess,
} from './location/permissions';

/**
 * Pre-flight check shown before activating an alarm and on the Settings screen.
 * 'blocking' items mean the alarm cannot work; 'warning' items reduce reliability.
 * Copy is deliberately honest about what the OS does and doesn't allow.
 */
export type ReadinessStatus = 'ok' | 'warning' | 'blocking';

export interface ReadinessItem {
  id: string;
  status: ReadinessStatus;
  title: string;
  detail: string;
  action?: { label: string; run: () => Promise<unknown> };
}

const isAndroid = Platform.OS === 'android';
const openLocationSettings = () =>
  isAndroid ? IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.LOCATION_SOURCE_SETTINGS) : openAppSettings();

export async function checkReadiness(): Promise<ReadinessItem[]> {
  const p = await readPermissions();
  const items: ReadinessItem[] = [];

  items.push(
    p.locationServicesOn
      ? { id: 'services', status: 'ok', title: 'Location services on', detail: 'Your phone can determine its location.' }
      : { id: 'services', status: 'blocking', title: 'Location services are off', detail: 'Turn on location so NearYet can tell when you arrive.', action: { label: 'Open settings', run: openLocationSettings } },
  );

  if (p.location === 'none') {
    items.push({
      id: 'location',
      status: 'blocking',
      title: 'Location access needed',
      detail: 'NearYet uses your location only to detect arrival. It never leaves your phone.',
      action: { label: p.canAskLocationAgain ? 'Allow location' : 'Open settings', run: p.canAskLocationAgain ? requestLocationAccess : openAppSettings },
    });
  } else if (p.location === 'foreground') {
    items.push({
      id: 'location',
      status: isAndroid ? 'blocking' : 'warning',
      title: isAndroid ? 'Allow location "All the time"' : 'Allow location "Always"',
      detail: isAndroid
        ? 'Without it Android stops reporting arrival once you leave the app or lock the screen.'
        : 'With "While Using" only, iOS can still deliver a basic arrival alert, but precise tracking and early warnings need "Always".',
      action: { label: p.canAskLocationAgain ? 'Allow' : 'Open settings', run: p.canAskLocationAgain ? requestLocationAccess : openAppSettings },
    });
  } else {
    items.push({ id: 'location', status: 'ok', title: 'Background location allowed', detail: 'Arrival is detected with the screen locked.' });
  }

  if (p.reducedAccuracy) {
    items.push({
      id: 'precise',
      status: 'warning',
      title: 'Precise location is off',
      detail: 'Approximate location can be off by over a kilometre. Use a larger radius or turn precise location on.',
      action: { label: 'Open settings', run: openAppSettings },
    });
  }

  items.push(
    p.notifications
      ? { id: 'notifications', status: 'ok', title: 'Notifications allowed', detail: 'The alarm can ring on your lock screen.' }
      : {
          id: 'notifications',
          status: 'blocking',
          title: 'Notifications are off',
          detail: 'NearYet rings through notifications when the app is in the background.',
          action: { label: p.canAskNotificationsAgain ? 'Allow notifications' : 'Open settings', run: p.canAskNotificationsAgain ? requestNotificationAccess : openAppSettings },
        },
  );

  if (isAndroid && !p.exactAlarms) {
    items.push({
      id: 'exactAlarms',
      status: 'warning',
      title: 'Allow alarms & reminders',
      detail: 'Lets snoozes and repeat alerts ring exactly on time, even in battery-saving Doze mode.',
      action: { label: 'Allow', run: requestExactAlarms },
    });
  }

  const [optimized, lowPower] = await Promise.all([
    isAndroid ? Battery.isBatteryOptimizationEnabledAsync().catch(() => false) : Promise.resolve(false),
    Battery.isLowPowerModeEnabledAsync().catch(() => false),
  ]);
  if (optimized) {
    items.push({
      id: 'battery',
      status: 'warning',
      title: 'Battery optimisation is on',
      detail: 'Some phones delay or block background location for optimised apps. Set NearYet to "Unrestricted" / "Don\'t optimise" for the most reliable alarms.',
      action: { label: 'Open battery settings', run: () => IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.IGNORE_BATTERY_OPTIMIZATION_SETTINGS) },
    });
  }
  if (lowPower) {
    items.push({
      id: 'lowPower',
      status: 'warning',
      title: isAndroid ? 'Battery saver is on' : 'Low Power Mode is on',
      detail: 'The system may update your location less often, so the alarm can ring later. A larger radius helps.',
    });
  }
  return items;
}

export const worstStatus = (items: ReadinessItem[]): ReadinessStatus =>
  items.some((i) => i.status === 'blocking') ? 'blocking' : items.some((i) => i.status === 'warning') ? 'warning' : 'ok';
