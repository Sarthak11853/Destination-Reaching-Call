import { Redirect, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { defaultAlarmSettings } from '../../domain/alarm/factory';
import { useActiveAlarms, usePreferences, useSavedPlaces } from '../../state/hooks';
import type { SavedPlace } from '../../state/stores';
import { Button, EmptyState, Screen, Section, Text } from '../../ui/components';
import { spacing } from '../../ui/theme';
import { startAlarm } from '../shared/startAlarm';
import { ActiveAlarmCard } from './ActiveAlarmCard';
import { MonitoringStatus } from './MonitoringStatus';

export function HomeScreen() {
  const prefs = usePreferences();
  const alarms = useActiveAlarms();
  const places = useSavedPlaces();
  const [starting, setStarting] = useState<string | null>(null);

  // Favourites most likely to be wanted: most used, then most recent.
  const quick = useMemo(
    () => [...places].sort((a, b) => b.useCount - a.useCount || (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0)).slice(0, 6),
    [places],
  );

  if (!prefs.onboardingComplete) return <Redirect href="/onboarding" />;

  const quickStart = async (place: SavedPlace) => {
    setStarting(place.id);
    try {
      await startAlarm({
        place,
        savedPlaceId: place.id,
        settings: defaultAlarmSettings(prefs, { radiusM: place.radiusM, travelMode: place.travelMode }),
      });
    } finally {
      setStarting(null);
    }
  };

  return (
    <Screen>
      <View style={styles.header}>
        <Text variant="display" accessibilityRole="header">
          NearYet
        </Text>
        <Text color="textMuted">Sleep on the way. We’ll wake you before your stop.</Text>
      </View>

      <MonitoringStatus />

      <Button label="New arrival alarm" icon="add" size="lg" onPress={() => router.push('/create')} />

      {quick.length > 0 && (
        <Section title="Quick alarm">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quick}>
            {quick.map((p) => (
              <Button
                key={p.id}
                label={p.name}
                icon="flash"
                variant="secondary"
                loading={starting === p.id}
                disabled={starting != null && starting !== p.id}
                accessibilityHint={`Starts an alarm for ${p.name} right away`}
                onPress={() => void quickStart(p)}
              />
            ))}
          </ScrollView>
          <Text variant="caption" color="textMuted">
            One tap starts an alarm with that place’s saved radius and travel mode.
          </Text>
        </Section>
      )}

      <Section title={alarms.length ? `Active alarms (${alarms.length})` : 'Active alarms'}>
        {alarms.length === 0 ? (
          <EmptyState
            icon="navigate-circle-outline"
            title="No active alarms"
            body="Pick a destination and a radius. When you get close, your phone rings — even if it's locked."
          />
        ) : (
          alarms.map((a) => <ActiveAlarmCard key={a.id} alarm={a} />)
        )}
      </Section>

      {__DEV__ && <Button label="Location simulator (dev)" icon="construct-outline" variant="ghost" onPress={() => router.push('/dev/simulator')} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.xs, paddingTop: spacing.sm },
  quick: { gap: spacing.sm },
});
