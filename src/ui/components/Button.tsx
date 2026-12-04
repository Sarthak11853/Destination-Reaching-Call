import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { haptics } from '../haptics';
import { type ColorName, radii, spacing, useTheme } from '../theme';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

const VARIANTS: Record<Variant, { bg: ColorName | null; fg: ColorName; border?: ColorName }> = {
  primary: { bg: 'primary', fg: 'onPrimary' },
  secondary: { bg: 'surfaceAlt', fg: 'text' },
  ghost: { bg: null, fg: 'primary' },
  danger: { bg: 'dangerMuted', fg: 'danger' },
};

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: Variant;
  icon?: IconName;
  size?: 'md' | 'lg';
  loading?: boolean;
  disabled?: boolean;
  flex?: boolean;
  accessibilityHint?: string;
}

export function Button({ label, onPress, variant = 'primary', icon, size = 'md', loading, disabled, flex, accessibilityHint }: ButtonProps) {
  const { colors } = useTheme();
  const v = VARIANTS[variant];
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={({ pressed }) => [
        styles.base,
        size === 'lg' && styles.lg,
        flex && styles.flex,
        { backgroundColor: v.bg ? colors[v.bg] : 'transparent', opacity: inactive ? 0.5 : pressed ? 0.85 : 1 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors[v.fg]} />
      ) : (
        <View style={styles.row}>
          {icon && <Icon name={icon} size={size === 'lg' ? 22 : 18} color={v.fg} />}
          <Text variant={size === 'lg' ? 'heading' : 'label'} color={v.fg} numberOfLines={1}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: 44, borderRadius: radii.md, paddingHorizontal: spacing.lg, alignItems: 'center', justifyContent: 'center' },
  lg: { minHeight: 56, borderRadius: radii.lg },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
