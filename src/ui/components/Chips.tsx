import { ScrollView, StyleSheet, View } from 'react-native';
import { radii, spacing, useTheme } from '../theme';
import { Icon, type IconName } from './Icon';
import { Tappable } from './Pressable';
import { Text } from './Text';

export interface ChipOption<T extends string | number> {
  value: T;
  label: string;
  icon?: IconName;
}

/** Pill choices: single-select, or multi-select when `selected` is an array. */
export function Chips<T extends string | number>({
  options,
  selected,
  onChange,
  scrollable,
  inset,
  accessibilityLabel,
}: {
  options: ChipOption<T>[];
  selected: T | T[];
  onChange: (value: T) => void;
  scrollable?: boolean;
  /** Inside a ListGroup (already on a surface): unselected chips use the page colour. */
  inset?: boolean;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const isMulti = Array.isArray(selected);
  const chips = options.map((o) => {
    const active = isMulti ? selected.includes(o.value) : selected === o.value;
    return (
      <Tappable
        key={String(o.value)}
        accessibilityRole={isMulti ? 'checkbox' : 'radio'}
        accessibilityState={isMulti ? { checked: active } : { selected: active }}
        accessibilityLabel={o.label}
        onPress={() => onChange(o.value)}
        style={[styles.chip, { backgroundColor: active ? colors.primary : inset ? colors.background : colors.surface }]}
      >
        {o.icon && <Icon name={o.icon} size={16} color={active ? 'onPrimary' : 'textMuted'} />}
        <Text variant="callout" color={active ? 'onPrimary' : 'text'}>
          {o.label}
        </Text>
      </Tappable>
    );
  });
  return scrollable ? (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} accessibilityLabel={accessibilityLabel} style={styles.bleed}>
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
  bleed: { flexGrow: 0 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2, paddingHorizontal: spacing.md + 2, minHeight: 38, borderRadius: radii.pill },
});
