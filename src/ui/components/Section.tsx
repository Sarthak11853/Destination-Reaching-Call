import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing } from '../theme';
import { Text } from './Text';

export function Section({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <View style={styles.section}>
      {(title || action) && (
        <View style={styles.header}>
          {title ? (
            <Text variant="label" color="textMuted" accessibilityRole="header" style={styles.title}>
              {title.toUpperCase()}
            </Text>
          ) : null}
          {action}
        </View>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { letterSpacing: 0.6 },
});
