import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { haptics } from '../haptics';
import { radii, spacing, useTheme } from '../theme';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export interface ChipOption<T extends string | number> {
  value: T;
  label: string;
  icon?: IconName;
}

/** Single-select (or multi-select with `multiple`) chip row; accessible as radio/checkbox items. */
export function Chips<T extends string | number>({
  options,
  selected,
  onChange,
  scrollable,
  accessibilityLabel,
}: {
  options: ChipOption<T>[];
  selected: T | T[];
  onChange: (value: T) => void;
  scrollable?: boolean;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const isMulti = Array.isArray(selected);
  const chips = options.map((o) => {
    const active = isMulti ? selected.includes(o.value) : selected === o.value;
    return (
      <Pressable
        key={String(o.value)}
        accessibilityRole={isMulti ? 'checkbox' : 'radio'}
        accessibilityState={isMulti ? { checked: active } : { selected: active }}
        accessibilityLabel={o.label}
        onPress={() => {
          haptics.tap();
          onChange(o.value);
        }}
        style={[styles.chip, { backgroundColor: active ? colors.primary : colors.surfaceAlt }]}
      >
        {o.icon && <Icon name={o.icon} size={16} color={active ? 'onPrimary' : 'text'} />}
        <Text variant="label" color={active ? 'onPrimary' : 'text'}>
          {o.label}
        </Text>
      </Pressable>
    );
  });
  return scrollable ? (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} accessibilityLabel={accessibilityLabel}>
      {chips}
    </ScrollView>
  ) : (
    <View style={[styles.row, styles.wrap]} accessibilityLabel={accessibilityLabel}>
      {chips}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  wrap: { flexWrap: 'wrap' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, minHeight: 36, borderRadius: radii.pill },
});
