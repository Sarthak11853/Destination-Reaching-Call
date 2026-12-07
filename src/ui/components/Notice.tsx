import { StyleSheet, View } from 'react-native';
import { type ColorName, radii, spacing, useTheme } from '../theme';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type NoticeTone = 'info' | 'success' | 'warning' | 'danger' | 'neutral';

const TONES: Record<NoticeTone, { bg: ColorName; fg: ColorName; icon: IconName }> = {
  neutral: { bg: 'surface', fg: 'textMuted', icon: 'information-circle-outline' },
  info: { bg: 'accentMuted', fg: 'accent', icon: 'information-circle-outline' },
  success: { bg: 'successMuted', fg: 'success', icon: 'checkmark-circle-outline' },
  warning: { bg: 'warningMuted', fg: 'warning', icon: 'alert-circle-outline' },
  danger: { bg: 'dangerMuted', fg: 'danger', icon: 'alert-circle-outline' },
};

/** A quiet inline message. Use sparingly: one at a time is best. */
export function Notice({
  tone = 'neutral',
  title,
  body,
  icon,
  action,
}: {
  tone?: NoticeTone;
  title: string;
  body?: string;
  icon?: IconName;
  action?: { label: string; onPress: () => void };
}) {
  const { colors } = useTheme();
  const t = TONES[tone];
  return (
    <View style={[styles.box, { backgroundColor: colors[t.bg] }]} accessibilityRole={tone === 'danger' || tone === 'warning' ? 'alert' : 'summary'}>
      <Icon name={icon ?? t.icon} size={20} color={t.fg} />
      <View style={styles.text}>
        <Text variant="callout">{title}</Text>
        {body ? (
          <Text variant="subhead" color="textMuted">
            {body}
          </Text>
        ) : null}
        {action && (
          <Text variant="callout" color={tone === 'neutral' ? 'accent' : t.fg} onPress={action.onPress} accessibilityRole="button" suppressHighlighting style={styles.action}>
            {action.label}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', gap: spacing.md, padding: spacing.md + 2, borderRadius: radii.lg, alignItems: 'flex-start' },
  text: { flex: 1, gap: 2 },
  action: { marginTop: spacing.xs },
});
