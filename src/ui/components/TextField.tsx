import { ActivityIndicator, StyleSheet, TextInput, type TextInputProps, View } from 'react-native';
import { radii, spacing, typography, useTheme } from '../theme';
import { Icon, type IconName } from './Icon';
import { IconButton } from './IconButton';

/** Soft filled input with an optional leading icon, spinner and clear button. */
export function TextField({ icon, loading, onClear, style, value, ...rest }: TextInputProps & { icon?: IconName; loading?: boolean; onClear?: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.box, { backgroundColor: colors.surface }]}>
      {icon && <Icon name={icon} size={18} color="textMuted" />}
      <TextInput
        value={value}
        placeholderTextColor={colors.textFaint}
        selectionColor={colors.accent}
        style={[typography.body, styles.input, { color: colors.text }, style]}
        {...rest}
      />
      {loading && <ActivityIndicator size="small" color={colors.textMuted} />}
      {onClear && !!value && <IconButton icon="close" label="Clear" size={26} background="surfaceAlt" color="textMuted" onPress={onClear} />}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2, borderRadius: radii.md, paddingHorizontal: spacing.md + 2, minHeight: 48 },
  input: { flex: 1, paddingVertical: spacing.sm },
});
