import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Alert, Linking, Platform, StyleSheet, View } from 'react-native';
import { MAP_ATTRIBUTION } from '../../config/providers';
import { TRAVEL_MODE_ORDER, TRAVEL_MODES } from '../../domain/alarm/travelModes';
import { formatDistance } from '../../domain/geo/format';
import { engine } from '../../engine';
import { clearOfflineMaps } from '../../services/maps/offlineAreas';
import { usePreferences } from '../../state/hooks';
import { preferencesActions } from '../../state/stores';
import { Chips, ListGroup, ListItem, RadiusSlider, Screen, Section, Segmented, SwitchItem, Text } from '../../ui/components';
import { spacing } from '../../ui/theme';
import { SOUND_OPTIONS, VIBRATION_OPTIONS } from '../create/AlarmOptions';
import { TRAVEL_MODE_ICONS } from '../shared/presentation';
import { TestSoundItem } from '../shared/TestSound';
import { useReadiness } from '../shared/useReadiness';

const WARNING_MINUTES = [1, 2, 3, 5, 10];
const EARLY_MINUTES = [2, 5, 10, 15];

export function SettingsScreen() {
  const prefs = usePreferences();
  const update = preferencesActions.update;
  const { status } = useReadiness();

  const deleteAll = () =>
    Alert.alert('Delete all data?', 'This stops every alarm and erases saved places, history, offline maps and settings from this device. It can’t be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete everything',
        style: 'destructive',
        onPress: async () => {
          await engine.deleteAllData();
          await clearOfflineMaps().catch((e: unknown) => console.warn('[settings] offline maps not cleared', e));
          router.replace('/onboarding');
        },
      },
    ]);

  return (
    <Screen title="Settings">
      <Section title="Reliability">
        <ListGroup>
          <ListItem
            icon={status === 'ok' ? 'shield-checkmark-outline' : 'shield-outline'}
            iconColor={status === 'ok' ? 'success' : status === 'blocking' ? 'danger' : 'warning'}
            title="Alarm readiness check"
            subtitle={status === 'ok' ? 'Everything needed is allowed' : status === 'blocking' ? 'Something stops alarms from ringing' : 'Some settings may delay alarms'}
            chevron
            onPress={() => router.push('/readiness')}
          />
          <SwitchItem
            icon="cellular-outline"
            title="Signal-loss warning"
            subtitle="Tells you if location stops arriving near your destination (tunnels, underground)"
            value={prefs.signalLossWarnings}
            onChange={(signalLossWarnings: boolean) => update({ signalLossWarnings })}
          />
          {Platform.OS === 'android' ? (
            <SwitchItem
              icon="footsteps-outline"
              title="Follow the whole journey"
              subtitle={
                prefs.continuousTracking
                  ? 'Recommended. Keeps tracking offline and when locked. Shows a notification during trips and uses a little more battery.'
                  : 'Saves battery, but offline Android can’t restart tracking in the background, so alarms may ring late.'
              }
              value={prefs.continuousTracking}
              onChange={(continuousTracking: boolean) => {
                update({ continuousTracking });
                void engine.reconcile();
              }}
            />
          ) : null}
        </ListGroup>
      </Section>

      <Section title="New alarms">
        <ListGroup>
          <ListItem
            icon="radio-button-on-outline"
            title="Default radius"
            value={formatDistance(prefs.defaultRadiusM, prefs.units)}
            below={<RadiusSlider value={prefs.defaultRadiusM} onChange={(defaultRadiusM) => update({ defaultRadiusM })} units={prefs.units} />}
          />
          <ListItem
            icon={TRAVEL_MODE_ICONS[prefs.defaultTravelMode]}
            title="Travel mode"
            value={TRAVEL_MODES[prefs.defaultTravelMode].label}
            below={
              <Chips
                scrollable
                inset
                options={TRAVEL_MODE_ORDER.map((m) => ({ value: m, label: TRAVEL_MODES[m].label }))}
                selected={prefs.defaultTravelMode}
                onChange={(defaultTravelMode) => update({ defaultTravelMode })}
              />
            }
          />
          <ListItem
            icon="sparkles-outline"
            title="Smart radius warns me"
            value={`${prefs.warningMinutes} min ahead`}
            below={<Chips inset scrollable options={WARNING_MINUTES.map((m) => ({ value: m, label: `${m} min` }))} selected={prefs.warningMinutes} onChange={(warningMinutes) => update({ warningMinutes })} />}
          />
          <SwitchItem
            icon="notifications-outline"
            title="Early warning"
            value={prefs.earlyWarningEnabled}
            onChange={(earlyWarningEnabled: boolean) => update({ earlyWarningEnabled })}
            below={<Chips inset options={EARLY_MINUTES.map((m) => ({ value: m, label: `${m} min` }))} selected={prefs.earlyWarningMinutes} onChange={(earlyWarningMinutes) => update({ earlyWarningMinutes })} />}
          />
          <SwitchItem icon="bed-outline" title="Sleep mode" subtitle="Repeat alerts until you respond" value={prefs.sleepMode} onChange={(sleepMode: boolean) => update({ sleepMode })} />
        </ListGroup>
      </Section>

      <Section title="Sound">
        <ListGroup>
          <ListItem icon="musical-notes-outline" title="Sound" below={<Segmented options={SOUND_OPTIONS} selected={prefs.sound} onChange={(sound) => update({ sound })} accessibilityLabel="Alarm sound" />} />
          <ListItem
            icon="phone-portrait-outline"
            title="Vibration"
            below={<Segmented options={VIBRATION_OPTIONS} selected={prefs.vibration} onChange={(vibration) => update({ vibration })} accessibilityLabel="Vibration" />}
          />
          <TestSoundItem sound={prefs.sound} vibration={prefs.vibration} />
        </ListGroup>
      </Section>

      <Section title="Appearance">
        <ListGroup>
          <ListItem
            icon="contrast-outline"
            title="Theme"
            below={
              <Segmented
                options={[
                  { value: 'system', label: 'System' },
                  { value: 'light', label: 'Light' },
                  { value: 'dark', label: 'Dark' },
                ]}
                selected={prefs.theme}
                onChange={(theme) => update({ theme })}
                accessibilityLabel="Theme"
              />
            }
          />
          <ListItem
            icon="resize-outline"
            title="Units"
            below={
              <Segmented
                options={[
                  { value: 'metric', label: 'Kilometres' },
                  { value: 'imperial', label: 'Miles' },
                ]}
                selected={prefs.units}
                onChange={(units) => update({ units })}
                accessibilityLabel="Units"
              />
            }
          />
        </ListGroup>
      </Section>

      <Section
        title="Privacy"
        footer="No account and no tracking. Your location stays on this phone and is never stored as a trail. Search sends only the text you type to Photon (OpenStreetMap). Maps come from OpenFreeMap; the area around each active alarm is saved for offline use."
      >
        <ListGroup>
          <ListItem icon="trash-outline" title="Delete all data" tone="danger" onPress={deleteAll} />
        </ListGroup>
      </Section>

      <Section
        title="Good to know"
        footer="NearYet can’t ring if the phone is off or, on Android, if you force-stop it, and notifications follow your silent and Do Not Disturb settings. Underground, arrival can be detected late. For critical trips, also set a regular alarm."
      >
        <ListGroup>
          <ListItem icon="cloud-offline-outline" title="Works offline" subtitle="Alarms, GPS, saved and recent places, and maps of active alarms need no internet" />
        </ListGroup>
      </Section>

      {__DEV__ && (
        <ListGroup>
          <ListItem icon="construct-outline" title="Location simulator" value="Dev" chevron onPress={() => router.push('/dev/simulator')} />
        </ListGroup>
      )}

      <View style={styles.about}>
        <Text variant="caption" color="textFaint" align="center">
          NearYet {Constants.expoConfig?.version ?? ''} · {MAP_ATTRIBUTION}
        </Text>
        <Text variant="caption" color="textMuted" align="center" accessibilityRole="link" onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')}>
          OpenStreetMap copyright and licence
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ about: { gap: spacing.xs } });
