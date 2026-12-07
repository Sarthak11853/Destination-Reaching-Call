import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { type Edge, SafeAreaView } from 'react-native-safe-area-context';
import { PAGE, spacing, useTheme } from '../theme';
import { Text } from './Text';

/**
 * Page scaffold: safe area, scroll, consistent margins and rhythm, an optional large
 * title (tab screens) and an optional sticky footer for the main action.
 */
export function Screen({
  children,
  title,
  subtitle,
  headerRight,
  scroll = true,
  edges = ['top'],
  footer,
  padded = true,
}: {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  headerRight?: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  footer?: ReactNode;
  padded?: boolean;
}) {
  const { colors } = useTheme();
  const header = title ? (
    <View style={styles.header}>
      <View style={styles.flex}>
        <Text variant="largeTitle" accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text variant="subhead" color="textMuted">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {headerRight}
    </View>
  ) : null;
  const content = [padded && styles.padded, styles.content];
  return (
    <SafeAreaView edges={edges} style={[styles.flex, { backgroundColor: colors.background }]}>
      {scroll ? (
        <ScrollView contentContainerStyle={[content, styles.scrollEnd]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          {header}
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flex, content]}>
          {header}
          {children}
        </View>
      )}
      {footer && <View style={[styles.footer, { backgroundColor: colors.background }]}>{footer}</View>}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  padded: { paddingHorizontal: PAGE, paddingTop: spacing.sm },
  content: { gap: spacing.xxl },
  scrollEnd: { paddingBottom: spacing.xxxl },
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md, paddingTop: spacing.md },
  footer: { paddingHorizontal: PAGE, paddingTop: spacing.md, paddingBottom: spacing.md },
});
