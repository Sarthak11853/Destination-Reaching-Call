import { router } from 'expo-router';
import { Alert, SectionList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TRAVEL_MODES } from '../../domain/alarm/travelModes';
import type { HistoryEntry } from '../../domain/alarm/types';
import { formatDistance, formatDuration } from '../../domain/geo/format';
import { distanceM } from '../../domain/geo/geo';
import { useHistory, usePreferences, useSavedPlaces } from '../../state/hooks';
import { historyActions, placesActions } from '../../state/stores';
import { Button, EmptyState, ListRow, Text } from '../../ui/components';
import { spacing, useTheme } from '../../ui/theme';

function groupByDay(entries: HistoryEntry[]) {
  const groups = new Map<string, HistoryEntry[]>();
  for (const e of entries) {
    const key = new Date(e.endedAt).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  return [...groups].map(([title, data]) => ({ title, data }));
}

export function HistoryScreen() {
  const entries = useHistory();
  const saved = useSavedPlaces();
  const { units } = usePreferences();
  const { colors } = useTheme();

  const open = (e: HistoryEntry) => {
    const existing = saved.find((p) => distanceM(p.coordinate, e.place.coordinate) < 25);
    const saveEntry = () => placesActions.save({ ...e.place, radiusM: e.radiusM, travelMode: e.travelMode });
    Alert.alert(e.place.name, undefined, [
      {
        text: 'Set this alarm again',
        onPress: () =>
          router.push({
            pathname: '/create',
            params: existing
              ? { placeId: existing.id }
              : { name: e.place.name, lat: String(e.place.coordinate.latitude), lng: String(e.place.coordinate.longitude), radius: String(e.radiusM), mode: e.travelMode },
          }),
      },
      ...(existing ? [] : [{ text: 'Save to places', onPress: () => void saveEntry() }]),
      { text: 'Delete entry', style: 'destructive' as const, onPress: () => historyActions.remove(e.id) },
      { text: 'Close', style: 'cancel' as const },
    ]);
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.flex, { backgroundColor: colors.background }]}>
      <SectionList
        contentContainerStyle={styles.content}
        sections={groupByDay(entries)}
        keyExtractor={(e) => e.id}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text variant="title" accessibilityRole="header">
              History
            </Text>
            {entries.length > 0 && (
              <Button
                label="Clear"
                variant="ghost"
                onPress={() =>
                  Alert.alert('Clear history?', 'This removes all past alarms from this device.', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Clear', style: 'destructive', onPress: historyActions.clear },
                  ])
                }
              />
            )}
          </View>
        }
        ListEmptyComponent={<EmptyState icon="time-outline" title="No past alarms" body="Completed and cancelled alarms appear here. Only the destination is kept — never your route." />}
        renderSectionHeader={({ section }) => (
          <Text variant="label" color="textMuted" style={styles.section}>
            {section.title}
          </Text>
        )}
        renderItem={({ item: e }) => (
          <ListRow
            icon={e.outcome === 'arrived' ? 'checkmark-circle' : 'close-circle'}
            iconColor={e.outcome === 'arrived' ? 'success' : 'textMuted'}
            title={e.place.name}
            subtitle={[
              e.outcome === 'arrived' ? 'Arrived' : 'Cancelled',
              new Date(e.endedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              formatDuration((e.endedAt - e.startedAt) / 1000),
              `${formatDistance(e.radiusM, units)} · ${TRAVEL_MODES[e.travelMode].label}`,
              e.recurring ? 'repeating' : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            onPress={() => open(e)}
          />
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  section: { marginTop: spacing.lg, marginBottom: spacing.xs },
});
