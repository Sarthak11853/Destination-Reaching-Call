import { Redirect, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { defaultAlarmSettings } from '../../domain/alarm/factory';
import { useOnline } from '../../services/network/connectivity';
import { useActiveAlarms, usePreferences, useSavedPlaces } from '../../state/hooks';
import type { SavedPlace } from '../../state/stores';
import { Button, EmptyState, Icon, Screen, Section, Tappable, Text } from '../../ui/components';
import { PAGE, radii, softShadow, spacing, useTheme } from '../../ui/theme';
import { startAlarm } from '../shared/startAlarm';
import { useCurrentLocation } from '../shared/useCurrentLocation';
import { ActiveAlarmCard } from './ActiveAlarmCard';
import { MonitoringLine, ReadinessNotice } from './MonitoringStatus';

const today = () => new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

function greeting(): { text: string; icon: 'sunny-outline' | 'partly-sunny-outline' | 'moon-outline' } {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return { text: 'Good morning', icon: 'sunny-outline' };
  if (h >= 12 && h < 18) return { text: 'Good afternoon', icon: 'partly-sunny-outline' };
  return { text: 'Good evening', icon: 'moon-outline' };
}

export function HomeScreen() {
  const prefs = usePreferences();
  const alarms = useActiveAlarms();
  const places = useSavedPlaces();
  const online = useOnline();
  // One bounded read (a cached fix if recent), only to show distances on the cards.
  const { fix } = useCurrentLocation();
  const { colors, dark } = useTheme();
  const hello = greeting();
  const [starting, setStarting] = useState<string | null>(null);

  // Favourites most likely to be wanted: most used, then most recent.
  const quick = useMemo(
    () => [...places].sort((a, b) => b.useCount - a.useCount || (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0)).slice(0, 8),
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
        <View style={styles.headerText}>
          <Text variant="overline" color="textMuted">
            {today()}
          </Text>
          <Text variant="largeTitle" accessibilityRole="header">
            {hello.text}
          </Text>
          <Text variant="body" color="textMuted">
            {online ? 'Where are we heading?' : 'You’re offline, and alarms still work.'}
          </Text>
        </View>
        <View style={[styles.hello, { backgroundColor: online ? colors.accentMuted : colors.blush }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Icon name={online ? hello.icon : 'cloud-offline-outline'} size={24} color={online ? 'accent' : 'warning'} />
        </View>
      </View>

      <Tappable accessibilityRole="search" accessibilityLabel="Search for a destination" onPress={() => router.push('/create')} style={[styles.search, { backgroundColor: colors.surface }, softShadow(dark)]}>
        <Icon name="search" size={20} color="accent" />
        <Text variant="body" color="textFaint" style={styles.flex}>
          Station, address or place
        </Text>
        <View style={[styles.plus, { backgroundColor: colors.primary }]}>
          <Icon name="add" size={20} color="onPrimary" />
        </View>
      </Tappable>

      <ReadinessNotice />

      {quick.length > 0 && (
        <Section title="Quick start">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quick} style={styles.bleed}>
            {quick.map((p) => (
              <Tappable
                key={p.id}
                accessibilityRole="button"
                accessibilityLabel={`Start alarm for ${p.name}`}
                accessibilityHint="Starts right away with this place's saved radius and travel mode"
                disabled={starting != null}
                onPress={() => void quickStart(p)}
                style={[styles.quickChip, { backgroundColor: colors.surface }, softShadow(dark)]}
              >
                {starting === p.id ? <ActivityIndicator size="small" color={colors.textMuted} /> : <Icon name="flash-outline" size={15} color="accent" />}
                <Text variant="callout" numberOfLines={1} style={styles.quickLabel}>
                  {p.name}
                </Text>
              </Tappable>
            ))}
          </ScrollView>
        </Section>
      )}

      <Section title={alarms.length ? `Active · ${alarms.length}` : 'Active'}>
        {alarms.length === 0 ? (
          <EmptyState icon="navigate-outline" title="No alarms yet" body="Pick a destination and drift off. NearYet gently wakes you as you get close, even with the screen locked or offline." />
        ) : (
          <>
            <View style={styles.statusLine}>
              <MonitoringLine />
            </View>
            {alarms.map((a) => (
              <ActiveAlarmCard key={a.id} alarm={a} here={fix} />
            ))}
          </>
        )}
      </Section>

      {__DEV__ && <Button label="Location simulator (dev)" icon="construct-outline" variant="ghost" size="sm" onPress={() => router.push('/dev/simulator')} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.lg },
  headerText: { flex: 1, gap: spacing.xxs },
  hello: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60, borderRadius: radii.pill, paddingLeft: spacing.xl, paddingRight: spacing.sm },
  plus: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  bleed: { marginHorizontal: -PAGE },
  quick: { gap: spacing.sm, paddingHorizontal: PAGE },
  quickChip: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm - 2, minHeight: 40, paddingHorizontal: spacing.md + 2, borderRadius: radii.pill, maxWidth: 220 },
  quickLabel: { flexShrink: 1 },
  statusLine: { paddingHorizontal: spacing.xs, marginTop: -spacing.xs },
});
