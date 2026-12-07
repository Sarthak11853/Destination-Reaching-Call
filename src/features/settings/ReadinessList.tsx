import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { ReadinessItem } from '../../services/readiness';
import { Button, Icon, ListGroup, LoadingState, Text } from '../../ui/components';
import { spacing } from '../../ui/theme';

const ICON = { ok: 'checkmark-circle', warning: 'alert-circle', blocking: 'close-circle' } as const;
const TONE = { ok: 'success', warning: 'warning', blocking: 'danger' } as const;
const ORDER = { blocking: 0, warning: 1, ok: 2 };

export function ReadinessList({ items, onChanged }: { items: ReadinessItem[] | null; onChanged: () => void }) {
  const [running, setRunning] = useState<string | null>(null);
  if (!items) return <LoadingState label="Checking your phone’s settings…" />;
  // Most urgent first.
  const sorted = [...items].sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  return (
    <ListGroup>
      {sorted.map((item) => (
        <View key={item.id} style={styles.item} accessible={!item.action} accessibilityLabel={`${item.title}. ${item.detail}`}>
          <Icon name={ICON[item.status]} size={20} color={TONE[item.status]} />
          <View style={styles.text}>
            <Text variant="body">{item.title}</Text>
            <Text variant="subhead" color="textMuted">
              {item.detail}
            </Text>
            {item.action && (
              <View style={styles.action}>
                <Button
                  label={item.action.label}
                  size="sm"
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
    </ListGroup>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md + 2 },
  text: { flex: 1, gap: 2 },
  action: { marginTop: spacing.sm, alignSelf: 'flex-start' },
});
