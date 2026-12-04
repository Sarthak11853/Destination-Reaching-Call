import { Platform } from 'react-native';
import { NearYetNative } from '../../../modules/nearyet-native';
import { SOUNDS } from '../../config/alertCatalog';
import { parseRingId } from '../../domain/monitoring/rings';
import type { RegionBackupPort } from '../../engine/ports';
import { arrivalNotificationId, ARRIVAL_CATEGORY } from './notificationIds';

/** iOS-only safety net; see modules/nearyet-native. No-op elsewhere. */
export const regionBackups: RegionBackupPort = {
  supported: Platform.OS === 'ios' && NearYetNative != null,
  async apply(regions, alarms) {
    if (!NearYetNative) return;
    const requests = regions.flatMap((r) => {
      const alarmId = parseRingId(r.id)?.alarmId;
      const alarm = alarmId ? alarms.get(alarmId) : undefined;
      if (!alarm) return [];
      return [
        {
          identifier: arrivalNotificationId(alarm.id),
          alarmId: alarm.id,
          latitude: r.center.latitude,
          longitude: r.center.longitude,
          radius: r.radiusM,
          title: `Wake up — ${alarm.place.name} is near`,
          body: `You're approaching ${alarm.place.name}. Time to get ready.`,
          sound: SOUNDS[alarm.settings.sound].file,
          categoryIdentifier: ARRIVAL_CATEGORY,
        },
      ];
    });
    await NearYetNative.syncRegionNotifications(requests);
  },
};
