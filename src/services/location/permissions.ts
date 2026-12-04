import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';

export type LocationAccess = 'none' | 'foreground' | 'background';

export interface PermissionSnapshot {
  location: LocationAccess;
  /** Android "approximate" only. (iOS reports this via fix accuracy; see readiness.) */
  reducedAccuracy: boolean;
  locationServicesOn: boolean;
  notifications: boolean;
  /** Android 12+: exact alarms allowed (on-time snooze and repeat alerts). */
  exactAlarms: boolean;
  canAskLocationAgain: boolean;
  canAskNotificationsAgain: boolean;
}

export async function readPermissions(): Promise<PermissionSnapshot> {
  const [fg, bg, servicesOn, notif, exact] = await Promise.all([
    Location.getForegroundPermissionsAsync(),
    Location.getBackgroundPermissionsAsync(),
    Location.hasServicesEnabledAsync(),
    Notifications.getPermissionsAsync(),
    Platform.OS === 'android' ? Notifications.getExactAlarmPermissionsAsync().catch(() => null) : Promise.resolve(null),
  ]);
  const location: LocationAccess = !fg.granted ? 'none' : bg.granted ? 'background' : 'foreground';
  const reducedAccuracy = fg.android?.accuracy === 'coarse';
  return {
    location,
    reducedAccuracy: fg.granted && reducedAccuracy,
    locationServicesOn: servicesOn,
    notifications: notif.granted,
    exactAlarms: exact ? exact.granted : true,
    canAskLocationAgain: fg.granted ? bg.canAskAgain : fg.canAskAgain,
    canAskNotificationsAgain: notif.canAskAgain,
  };
}

/**
 * Requests location in the order both stores require: foreground first, then
 * background ("Allow all the time"), which on Android 11+ opens system settings.
 */
export async function requestLocationAccess(): Promise<LocationAccess> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (!fg.granted) return 'none';
  const bg = await Location.requestBackgroundPermissionsAsync();
  return bg.granted ? 'background' : 'foreground';
}

export async function requestNotificationAccess(): Promise<boolean> {
  const r = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
  return r.granted;
}

export async function requestExactAlarms(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const r = await Notifications.requestExactAlarmPermissionsAsync().catch(() => null);
  return r?.granted ?? false;
}

export const openAppSettings = () => Linking.openSettings();
