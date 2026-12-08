import type { Alarm, TravelMode } from '../../domain/alarm/types';
import type { MonitoringHealth } from '../../engine';
import type { IconName } from '../../ui/components';
import type { ColorName } from '../../ui/theme';

export const TRAVEL_MODE_ICONS: Record<TravelMode, IconName> = {
  walk: 'walk-outline',
  bicycle: 'bicycle-outline',
  car: 'car-outline',
  bus: 'bus-outline',
  metro: 'subway-outline',
  train: 'train-outline',
};

export function alarmStatus(alarm: Alarm): { label: string; tone: ColorName } {
  const r = alarm.runtime;
  switch (r.status) {
    case 'ringing':
      return { label: 'Ringing', tone: 'danger' };
    case 'snoozed':
      return { label: 'Snoozed', tone: 'warning' };
    case 'paused':
      return { label: 'Paused', tone: 'textFaint' };
    case 'armed':
      if (r.awaitingExit) return { label: 'Rings on your next trip', tone: 'textFaint' };
      if (r.closerRadiusM) return { label: 'Snoozed until closer', tone: 'warning' };
      return { label: 'Armed', tone: 'success' };
    default:
      return { label: 'Finished', tone: 'textFaint' };
  }
}

/** One honest line about what monitoring is doing right now. */
export function monitoringLine(health: MonitoringHealth): { label: string; tone: ColorName } | null {
  switch (health) {
    case 'geofences':
      return { label: 'Resting · GPS wakes up as you get close', tone: 'success' };
    case 'journey':
      return { label: 'Riding along with you · low power', tone: 'success' };
    case 'backup':
      return { label: 'Offline · following you with GPS', tone: 'accent' };
    case 'tracking':
      return { label: 'Nearly there · watching closely', tone: 'accent' };
    case 'limited':
      return { label: 'Android is limiting tracking · open NearYet once', tone: 'warning' };
    case 'blocked':
      return { label: 'Location updates refused · relying on geofence', tone: 'warning' };
    case 'idle':
      return null;
  }
}
