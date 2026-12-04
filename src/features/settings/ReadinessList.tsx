import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { ReadinessItem } from '../../services/readiness';
import { Button, Icon, LoadingState, Text } from '../../ui/components';
import { radii, spacing, useTheme } from '../../ui/theme';

const ICON = { ok: 'checkmark-circle', warning: 'warning', blocking: 'close-circle' } as const;
const TONE = { ok: 'success', warning: 'warning', blocking: 'danger' } as const;

export function ReadinessList({ items, onChanged }: { items: ReadinessItem[] | null; onChanged: () => void }) {
  const { colors } = useTheme();
  const [running, setRunning] = useState<string | null>(null);
  if (!items) return <LoadingState label="Checking your phone's settings…" />;
  // Most urgent first.
  const order = { blocking: 0, warning: 1, ok: 2 };
  const sorted = [...items].sort((a, b) => order[a.status] - order[b.status]);
  return (
    <View style={styles.list}>
      {sorted.map((item) => (
        <View key={item.id} style={[styles.item, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Icon name={ICON[item.status]} color={TONE[item.status]} />
          <View style={styles.text}>
            <Text variant="label">{item.title}</Text>
            <Text variant="caption" color="textMuted">
              {item.detail}
            </Text>
            {item.action && (
              <View style={styles.action}>
                <Button
                  label={item.action.label}
                  variant={item.status === 'blocking' ? 'primary' : 'secondary'}
                  loading={running === item.id}
                  onPress={async () => {
                    setRunning(item.id);
                    try {
                      await item.action!.run();
                    } catch (e) {
                      console.warn('[readiness action]', e);
                    } finally {
                      setRunning(null);
                      onChanged();
                    }
                  }}
                />
              </View>
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  item: { flexDirection: 'row', gap: spacing.md, padding: spacing.md, borderRadius: radii.md, borderWidth: StyleSheet.hairlineWidth },
  text: { flex: 1, gap: 2 },
  action: { marginTop: spacing.sm, alignSelf: 'flex-start' },
});
