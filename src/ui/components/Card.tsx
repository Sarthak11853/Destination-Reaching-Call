import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { type ColorName, radii, softShadow, spacing, useTheme } from '../theme';
import { Tappable } from './Pressable';

/** A soft, borderless panel. */
export function Card({
  children,
  onPress,
  onLongPress,
  tone = 'surface',
  style,
  accessibilityLabel,
}: {
  children: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  tone?: ColorName;
  style?: ViewStyle;
  accessibilityLabel?: string;
}) {
  const { colors, dark } = useTheme();
  const base = [styles.card, { backgroundColor: colors[tone] }, tone === 'surface' && softShadow(dark), style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Tappable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} onLongPress={onLongPress} style={base}>
      {children}
    </Tappable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radii.lg, padding: spacing.lg + 2 },
});
