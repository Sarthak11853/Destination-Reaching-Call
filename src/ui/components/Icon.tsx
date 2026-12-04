import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { type ColorName, useTheme } from '../theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Icon({ name, size = 22, color = 'text' }: { name: IconName; size?: number; color?: ColorName }) {
  const { colors } = useTheme();
  return <Ionicons name={name} size={size} color={colors[color]} accessibilityElementsHidden importantForAccessibility="no" />;
}
