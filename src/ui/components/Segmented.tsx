import { StyleSheet, View } from 'react-native';
import { radii, spacing, useTheme } from '../theme';
import { Tappable } from './Pressable';
import { Text } from './Text';

/** Equal-width choice for a few short options (theme, units, sound…). */
export function Segmented<T extends string | number>({
  options,
  selected,
  onChange,
  accessibilityLabel,
}: {
  options: { value: T; label: string }[];
  selected: T;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
}) {
  const { colors, dark } = useTheme();
  return (
    <View style={[styles.track, { backgroundColor: dark ? colors.background : colors.surfaceAlt }]} accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}>
      {options.map((o) => {
        const active = o.value === selected;
        return (
          <Tappable
            key={String(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            accessibilityLabel={o.label}
            onPress={() => onChange(o.value)}
            style={[styles.segment, active && [styles.active, { backgroundColor: dark ? colors.surfaceAlt : colors.elevated }]]}
            pressedStyle={styles.pressed}
          >
            <Text variant="callout" color={active ? 'text' : 'textMuted'} numberOfLines={1}>
              {o.label}
            </Text>
          </Tappable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: radii.md, padding: 3 },
  segment: { flex: 1, minHeight: 34, borderRadius: radii.md - 3, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xs },
  active: { shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  pressed: { opacity: 0.7 },
});
