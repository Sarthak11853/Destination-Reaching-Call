import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { haptics } from '../haptics';
import { type ColorName, radii, softShadow, spacing, useTheme } from '../theme';
import { Icon, type IconName } from './Icon';
import { Tappable } from './Pressable';
import { Text } from './Text';

/** Rows grouped on one soft panel, separated by inset hairlines (settings-style). */
export function ListGroup({ children }: { children: ReactNode }) {
  const { colors, dark } = useTheme();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={[styles.group, { backgroundColor: colors.surface }, softShadow(dark)]}>
      {rows.map((row, i) => (
        <Fragment key={row.key ?? i}>
          {i > 0 && <View style={[styles.separator, { backgroundColor: colors.border }]} />}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

export interface ListItemProps {
  title: string;
  subtitle?: string;
  icon?: IconName;
  iconColor?: ColorName;
  /** Short trailing text, e.g. the current value of a setting. */
  value?: string;
  right?: ReactNode;
  /** Content shown under the row, inside the same group cell (e.g. a slider). */
  below?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  chevron?: boolean;
  tone?: 'default' | 'danger';
  accessibilityLabel?: string;
}

export function ListItem({ title, subtitle, icon, iconColor, value, right, below, onPress, onLongPress, chevron, tone = 'default', accessibilityLabel }: ListItemProps) {
  const danger = tone === 'danger';
  const row = (
    <View style={styles.row}>
      {icon && <Icon name={icon} size={20} color={iconColor ?? (danger ? 'danger' : 'textMuted')} />}
      <View style={styles.text}>
        <Text variant="body" color={danger ? 'danger' : 'text'} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="subhead" color="textMuted" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="subhead" color="textMuted" numberOfLines={1} style={styles.value}>
          {value}
        </Text>
      ) : null}
      {right}
      {chevron && <Icon name="chevron-forward" size={16} color="textFaint" />}
    </View>
  );
  const content = below ? (
    <View style={styles.cell}>
      {row}
      <View style={styles.below}>{below}</View>
    </View>
  ) : (
    <View style={styles.cell}>{row}</View>
  );
  if (!onPress) return content;
  return (
    <Tappable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? [title, value, subtitle].filter(Boolean).join(', ')}
      onPress={onPress}
      onLongPress={onLongPress}
      pressedStyle={styles.pressed}
    >
      {content}
    </Tappable>
  );
}

export function SwitchItem({ title, subtitle, value, onChange, icon, below }: { title: string; subtitle?: string; value: boolean; onChange: (v: boolean) => void; icon?: IconName; below?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <ListItem
      title={title}
      subtitle={subtitle}
      icon={icon}
      below={value ? below : undefined}
      // The whole row toggles, not just the small switch.
      onPress={() => onChange(!value)}
      accessibilityLabel={`${title}, ${value ? 'on' : 'off'}`}
      right={
        <Switch
          accessibilityLabel={title}
          value={value}
          onValueChange={(v) => {
            haptics.tap();
            onChange(v);
          }}
          trackColor={{ true: colors.accent, false: colors.surfaceAlt }}
          thumbColor="#FFFFFF"
          ios_backgroundColor={colors.surfaceAlt}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  group: { borderRadius: radii.lg, overflow: 'hidden' },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: spacing.lg },
  cell: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md + 1, minHeight: 52, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  text: { flex: 1, gap: 1 },
  value: { maxWidth: '45%' },
  below: { marginTop: spacing.md },
  pressed: { opacity: 0.6 },
});
