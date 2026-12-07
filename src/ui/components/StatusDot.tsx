import { StyleSheet, View } from 'react-native';
import { type ColorName, spacing, useTheme } from '../theme';
import { Text } from './Text';

/** A small coloured dot and a quiet label: the app's one way of showing state. Only problems colour the text. */
export function StatusDot({ tone, label }: { tone: ColorName; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row} accessibilityLabel={label}>
      <View style={[styles.dot, { backgroundColor: colors[tone] }]} />
      <Text variant="subhead" color={tone === 'warning' || tone === 'danger' ? tone : 'textMuted'} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm - 2 },
  dot: { width: 7, height: 7, borderRadius: 4 },
});
