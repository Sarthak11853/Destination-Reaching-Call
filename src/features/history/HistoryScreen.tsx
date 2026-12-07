import { router } from 'expo-router';
import { Alert } from 'react-native';
import { TRAVEL_MODES } from '../../domain/alarm/travelModes';
import type { HistoryEntry } from '../../domain/alarm/types';
import { formatDistance, formatDuration } from '../../domain/geo/format';
import { distanceM } from '../../domain/geo/geo';
import { useHistory, usePreferences, useSavedPlaces } from '../../state/hooks';
import { historyActions, placesActions } from '../../state/stores';
import { Button, EmptyState, ListGroup, ListItem, Screen, Section } from '../../ui/components';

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

  const confirmClear = () =>
    Alert.alert('Clear history?', 'This removes all past alarms from this device.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: historyActions.clear },
    ]);

  return (
    <Screen title="History" headerRight={entries.length > 0 ? <Button label="Clear" variant="ghost" size="sm" onPress={confirmClear} /> : undefined}>
      {entries.length === 0 ? (
        <EmptyState icon="time-outline" title="No past alarms" body="Finished and cancelled alarms appear here. Only the destination is kept, never your route." />
      ) : (
        groupByDay(entries).map((day) => (
          <Section key={day.title} title={day.title}>
            <ListGroup>
              {day.data.map((e) => (
                <ListItem
                  key={e.id}
                  icon={e.outcome === 'arrived' ? 'checkmark-circle-outline' : 'close-circle-outline'}
                  iconColor={e.outcome === 'arrived' ? 'success' : 'textFaint'}
                  title={e.place.name}
                  subtitle={[
                    e.outcome === 'arrived' ? 'Arrived' : 'Cancelled',
                    formatDuration((e.endedAt - e.startedAt) / 1000),
                    `${formatDistance(e.radiusM, units)} · ${TRAVEL_MODES[e.travelMode].label}`,
                    e.recurring ? 'Repeats' : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  value={new Date(e.endedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  onPress={() => open(e)}
                />
              ))}
            </ListGroup>
          </Section>
        ))
      )}
    </Screen>
  );
}
