import { router } from 'expo-router';
import { useState } from 'react';
import { ActionSheetIOS, Alert, Platform, StyleSheet, View } from 'react-native';
import { defaultAlarmSettings } from '../../domain/alarm/factory';
import { TRAVEL_MODES } from '../../domain/alarm/travelModes';
import { formatDistance } from '../../domain/geo/format';
import { usePreferences, useSavedPlaces } from '../../state/hooks';
import { placesActions, type SavedPlace } from '../../state/stores';
import { Button, Card, EmptyState, Icon, PromptModal, Screen, Text } from '../../ui/components';
import { spacing } from '../../ui/theme';
import { TRAVEL_MODE_ICONS } from '../shared/presentation';
import { startAlarm } from '../shared/startAlarm';

export function PlacesScreen() {
  const places = useSavedPlaces();
  const prefs = usePreferences();
  const [renaming, setRenaming] = useState<SavedPlace | null>(null);
  const [starting, setStarting] = useState<string | null>(null);

  const start = async (place: SavedPlace) => {
    setStarting(place.id);
    try {
      await startAlarm({ place, savedPlaceId: place.id, settings: defaultAlarmSettings(prefs, { radiusM: place.radiusM, travelMode: place.travelMode }) });
    } finally {
      setStarting(null);
    }
  };

  const remove = (place: SavedPlace) =>
    Alert.alert(`Remove ${place.name}?`, 'Active alarms for this place keep running.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => placesActions.remove(place.id) },
    ]);

  const more = (place: SavedPlace) => {
    const actions: [string, () => void][] = [
      ['Customise and start', () => router.push({ pathname: '/create', params: { placeId: place.id } })],
      ['Rename', () => setRenaming(place)],
      ['Remove', () => remove(place)],
    ];
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { title: place.name, options: [...actions.map((a) => a[0]), 'Cancel'], destructiveButtonIndex: 2, cancelButtonIndex: 3 },
        (i) => actions[i]?.[1](),
      );
    } else {
      Alert.alert(place.name, undefined, [...actions.map(([text, onPress]) => ({ text, onPress })), { text: 'Cancel', style: 'cancel' as const }]);
    }
  };

  return (
    <Screen>
      <Text variant="title" accessibilityRole="header">
        Saved places
      </Text>
      {places.length === 0 ? (
        <EmptyState
          icon="star-outline"
          title="No saved places yet"
          body='Turn on "Save to places" when creating an alarm. Saved places start an alarm with one tap.'
          action={{ label: 'Create an alarm', onPress: () => router.push('/create') }}
        />
      ) : (
        places.map((p) => (
          <Card key={p.id} onPress={() => router.push({ pathname: '/create', params: { placeId: p.id } })} onLongPress={() => more(p)} accessibilityLabel={p.name}>
            <View style={styles.row}>
              <Icon name={TRAVEL_MODE_ICONS[p.travelMode ?? prefs.defaultTravelMode]} color="primary" />
              <View style={styles.text}>
                <Text variant="heading" numberOfLines={1}>
                  {p.name}
                </Text>
                <Text variant="caption" color="textMuted" numberOfLines={1}>
                  {formatDistance(p.radiusM ?? prefs.defaultRadiusM, prefs.units)} · {TRAVEL_MODES[p.travelMode ?? prefs.defaultTravelMode].label}
                  {p.address ? ` · ${p.address}` : ''}
                </Text>
              </View>
              <Button label="Start" icon="flash" loading={starting === p.id} onPress={() => void start(p)} accessibilityHint={`Starts an alarm for ${p.name}`} />
              <Button label="•••" variant="ghost" onPress={() => more(p)} accessibilityHint="More options" />
            </View>
          </Card>
        ))
      )}
      <PromptModal
        visible={renaming != null}
        title="Rename place"
        initialValue={renaming?.name ?? ''}
        onCancel={() => setRenaming(null)}
        onSubmit={(name) => {
          if (renaming) placesActions.update(renaming.id, { name });
          setRenaming(null);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  text: { flex: 1, gap: 2 },
});
