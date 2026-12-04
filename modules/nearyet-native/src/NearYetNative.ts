import { requireOptionalNativeModule } from 'expo-modules-core';

export interface RegionNotification {
  identifier: string;
  alarmId: string;
  latitude: number;
  longitude: number;
  radius: number;
  title: string;
  body: string;
  sound?: string;
  categoryIdentifier?: string;
}

interface NearYetNativeModule {
  syncRegionNotifications(regions: RegionNotification[]): Promise<number>;
  clearRegionNotifications(): Promise<number>;
}

/** Null on Android, web, Expo Go and in tests — callers must degrade gracefully. */
export const NearYetNative = requireOptionalNativeModule<NearYetNativeModule>('NearYetNative');
