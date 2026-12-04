import * as Haptics from 'expo-haptics';

/** Haptics never throw into UI code (unsupported devices, simulators). */
export const haptics = {
  tap: () => void Haptics.selectionAsync().catch(() => undefined),
  confirm: () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined),
  warn: () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined),
  impact: () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined),
};
