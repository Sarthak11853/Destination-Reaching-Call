import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { type ColorName, radii, spacing, useTheme } from '../theme';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export function EmptyState({ icon, title, body, action }: { icon: IconName; title: string; body: string; action?: { label: string; onPress: () => void } }) {
  const { colors } = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.primaryMuted }]}>
        <Icon name={icon} size={28} color="primary" />
      </View>
      <Text variant="heading" align="center">
        {title}
      </Text>
      <Text color="textMuted" align="center">
        {body}
      </Text>
      {action && <Button label={action.label} onPress={action.onPress} variant="secondary" />}
    </View>
  );
}

export function LoadingState({ label }: { label?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.center} accessibilityLiveRegion="polite">
      <ActivityIndicator color={colors.primary} />
      {label && <Text color="textMuted">{label}</Text>}
    </View>
  );
}

const TONES: Record<'info' | 'warning' | 'danger' | 'success', { bg: ColorName; fg: ColorName; icon: IconName }> = {
  info: { bg: 'primaryMuted', fg: 'primary', icon: 'information-circle' },
  warning: { bg: 'warningMuted', fg: 'warning', icon: 'warning' },
  danger: { bg: 'dangerMuted', fg: 'danger', icon: 'alert-circle' },
  success: { bg: 'successMuted', fg: 'success', icon: 'checkmark-circle' },
};

export function Banner({ tone, title, body, action }: { tone: keyof typeof TONES; title: string; body?: string; action?: { label: string; onPress: () => void } }) {
  const { colors } = useTheme();
  const t = TONES[tone];
  return (
    <View style={[styles.banner, { backgroundColor: colors[t.bg] }]} accessibilityRole="alert">
      <Icon name={t.icon} size={20} color={t.fg} />
      <View style={styles.bannerText}>
        <Text variant="label">{title}</Text>
        {body && (
          <Text variant="caption" color="textMuted">
            {body}
          </Text>
        )}
        {action && (
          <Text variant="label" color={t.fg} onPress={action.onPress} accessibilityRole="button" style={styles.bannerAction}>
            {action.label}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl, paddingHorizontal: spacing.xl },
  emptyIcon: { width: 64, height: 64, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl },
  banner: { flexDirection: 'row', gap: spacing.md, padding: spacing.md, borderRadius: radii.md, alignItems: 'flex-start' },
  bannerText: { flex: 1, gap: 2 },
  bannerAction: { marginTop: spacing.xs },
});
