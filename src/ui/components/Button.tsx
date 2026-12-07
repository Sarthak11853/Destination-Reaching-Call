import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { type ColorName, radii, spacing, type TypographyVariant, useTheme } from '../theme';
import { Icon, type IconName } from './Icon';
import { Tappable } from './Pressable';
import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent';
type Size = 'sm' | 'md' | 'lg';

const VARIANTS: Record<Variant, { bg: ColorName | null; fg: ColorName }> = {
  primary: { bg: 'primary', fg: 'onPrimary' },
  accent: { bg: 'accent', fg: 'onAccent' },
  secondary: { bg: 'surface', fg: 'text' },
  ghost: { bg: null, fg: 'text' },
  danger: { bg: null, fg: 'danger' },
};

const SIZES: Record<Size, { height: number; pad: number; icon: number; text: TypographyVariant }> = {
  sm: { height: 36, pad: spacing.md + 2, icon: 16, text: 'callout' },
  md: { height: 48, pad: spacing.lg + 2, icon: 18, text: 'callout' },
  lg: { height: 56, pad: spacing.xl, icon: 20, text: 'headline' },
};

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: Variant;
  icon?: IconName;
  size?: Size;
  loading?: boolean;
  disabled?: boolean;
  flex?: boolean;
  accessibilityHint?: string;
}

export function Button({ label, onPress, variant = 'primary', icon, size = 'md', loading, disabled, flex, accessibilityHint }: ButtonProps) {
  const { colors } = useTheme();
  const v = VARIANTS[variant];
  const s = SIZES[size];
  const inactive = disabled || loading;
  return (
    <Tappable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={[
        styles.base,
        { minHeight: s.height, paddingHorizontal: v.bg ? s.pad : spacing.sm, backgroundColor: v.bg ? colors[v.bg] : 'transparent' },
        flex && styles.flex,
        inactive && styles.inactive,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors[v.fg]} />
      ) : (
        <View style={styles.row}>
          {icon && <Icon name={icon} size={s.icon} color={v.fg} />}
          <Text variant={s.text} color={v.fg} numberOfLines={1}>
            {label}
          </Text>
        </View>
      )}
    </Tappable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  inactive: { opacity: 0.4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
