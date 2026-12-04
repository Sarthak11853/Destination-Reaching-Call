import type { Alarm, TravelMode } from '../../domain/alarm/types';
import type { IconName } from '../../ui/components';
import type { ColorName } from '../../ui/theme';

export const TRAVEL_MODE_ICONS: Record<TravelMode, IconName> = {
  walk: 'walk',
  bicycle: 'bicycle',
  car: 'car',
  bus: 'bus',
  metro: 'subway',
  train: 'train',
};

export function alarmStatus(alarm: Alarm): { label: string; tone: ColorName; icon: IconName } {
  const r = alarm.runtime;
  switch (r.status) {
    case 'ringing':
      return { label: 'Ringing', tone: 'danger', icon: 'alarm' };
    case 'snoozed':
      return { label: 'Snoozed', tone: 'warning', icon: 'moon' };
    case 'paused':
      return { label: 'Paused', tone: 'textMuted', icon: 'pause' };
    case 'armed':
      if (r.awaitingExit) return { label: 'Rings next trip', tone: 'textMuted', icon: 'repeat' };
      if (r.closerRadiusM) return { label: 'Snoozed until closer', tone: 'warning', icon: 'navigate' };
      return { label: 'Armed', tone: 'success', icon: 'radio-button-on' };
    default:
      return { label: 'Finished', tone: 'textMuted', icon: 'checkmark' };
  }
}
