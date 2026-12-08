import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { spacing, useTheme } from '../theme';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export function EmptyState({ icon, title, body, action }: { icon: IconName; title: string; body: string; action?: { label: string; onPress: () => void } }) {
  const { colors } = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.bubble, { backgroundColor: colors.accentMuted }]}>
        <Icon name={icon} size={30} color="accent" />
      </View>
      <View style={styles.copy}>
        <Text variant="headline" align="center">
          {title}
        </Text>
        <Text variant="subhead" color="textMuted" align="center">
          {body}
        </Text>
      </View>
      {action && <Button label={action.label} onPress={action.onPress} size="md" />}
    </View>
  );
}

export function LoadingState({ label }: { label?: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.center, { backgroundColor: colors.background }]} accessibilityLiveRegion="polite">
      <ActivityIndicator color={colors.textMuted} />
      {label && (
        <Text variant="subhead" color="textMuted">
          {label}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.xxxl, paddingHorizontal: spacing.xl },
  copy: { gap: spacing.xs, alignItems: 'center' },
  bubble: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl },
});
