import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Alert, Linking, StyleSheet, View } from 'react-native';
import { SOUNDS, VIBRATIONS } from '../../config/alertCatalog';
import { MAP_ATTRIBUTION } from '../../config/providers';
import { TRAVEL_MODE_ORDER, TRAVEL_MODES } from '../../domain/alarm/travelModes';
import type { SoundId, VibrationId } from '../../domain/alarm/types';
import { formatDistance } from '../../domain/geo/format';
import { engine } from '../../engine';
import { usePreferences } from '../../state/hooks';
import { preferencesActions } from '../../state/stores';
import { Banner, Button, Card, Chips, ListRow, RadiusSlider, Screen, Section, SwitchRow, Text } from '../../ui/components';
import { spacing } from '../../ui/theme';
import { TestAlarmButton } from '../create/AlarmOptions';
import { TRAVEL_MODE_ICONS } from '../shared/presentation';
import { useReadiness } from '../shared/useReadiness';

const WARNING_MINUTES = [1, 2, 3, 5, 10];
const EARLY_MINUTES = [2, 5, 10, 15];

export function SettingsScreen() {
  const prefs = usePreferences();
  const update = preferencesActions.update;
  const { status } = useReadiness();

  const deleteAll = () =>
    Alert.alert('Delete all data?', 'This stops every alarm and erases saved places, history and settings from this device. It cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete everything',
        style: 'destructive',
        onPress: async () => {
          await engine.deleteAllData();
          router.replace('/onboarding');
        },
      },
    ]);

  return (
    <Screen>
      <Text variant="title" accessibilityRole="header">
        Settings
      </Text>

      <Section title="Reliability">
        <Card onPress={() => router.push('/readiness')} accessibilityLabel="Alarm readiness check">
          <ListRow
            icon={status === 'ok' ? 'shield-checkmark' : 'shield-outline'}
            iconColor={status === 'ok' ? 'success' : status === 'blocking' ? 'danger' : 'warning'}
            title="Alarm readiness check"
            subtitle={status === 'ok' ? 'Everything needed is allowed.' : status === 'blocking' ? 'Something prevents alarms from ringing.' : 'Some settings may delay alarms.'}
            chevron
          />
        </Card>
        <SwitchRow
          icon="cellular-outline"
          title="Warn when location signal is lost"
          subtitle="Notifies you if no location arrives for several minutes near your destination (tunnels, underground)."
          value={prefs.signalLossWarnings}
          onChange={(signalLossWarnings) => update({ signalLossWarnings })}
        />
      </Section>

      <Section title="New alarm defaults">
        <Text variant="label">Default radius · {formatDistance(prefs.defaultRadiusM, prefs.units)}</Text>
        <RadiusSlider value={prefs.defaultRadiusM} onChange={(defaultRadiusM) => update({ defaultRadiusM })} units={prefs.units} />
        <Text variant="label">Travel mode</Text>
        <Chips
          scrollable
          options={TRAVEL_MODE_ORDER.map((m) => ({ value: m, label: TRAVEL_MODES[m].label, icon: TRAVEL_MODE_ICONS[m] }))}
          selected={prefs.defaultTravelMode}
          onChange={(defaultTravelMode) => update({ defaultTravelMode })}
        />
        <Text variant="label">Smart radius: warn me about</Text>
        <Chips options={WARNING_MINUTES.map((m) => ({ value: m, label: `${m} min` }))} selected={prefs.warningMinutes} onChange={(warningMinutes) => update({ warningMinutes })} />
        <SwitchRow icon="notifications-outline" title="Early warning" value={prefs.earlyWarningEnabled} onChange={(earlyWarningEnabled) => update({ earlyWarningEnabled })} />
        {prefs.earlyWarningEnabled && (
          <Chips options={EARLY_MINUTES.map((m) => ({ value: m, label: `${m} min before` }))} selected={prefs.earlyWarningMinutes} onChange={(earlyWarningMinutes) => update({ earlyWarningMinutes })} />
        )}
        <SwitchRow icon="bed-outline" title="Sleep mode" subtitle="Repeat alerts until you respond." value={prefs.sleepMode} onChange={(sleepMode) => update({ sleepMode })} />
      </Section>

      <Section title="Alarm sound">
        <Chips options={(Object.keys(SOUNDS) as SoundId[]).map((id) => ({ value: id, label: SOUNDS[id].label }))} selected={prefs.sound} onChange={(sound) => update({ sound })} />
        <Chips options={(Object.keys(VIBRATIONS) as VibrationId[]).map((id) => ({ value: id, label: VIBRATIONS[id].label }))} selected={prefs.vibration} onChange={(vibration) => update({ vibration })} />
        <TestAlarmButton sound={prefs.sound} vibration={prefs.vibration} />
      </Section>

      <Section title="Appearance">
        <Chips
          options={[
            { value: 'system', label: 'System' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
          selected={prefs.theme}
          onChange={(theme) => update({ theme })}
        />
        <Chips
          options={[
            { value: 'metric', label: 'Kilometres' },
            { value: 'imperial', label: 'Miles' },
          ]}
          selected={prefs.units}
          onChange={(units) => update({ units })}
        />
      </Section>

      <Section title="Privacy">
        <Text variant="caption" color="textMuted">
          No account. No tracking. Your location is used on this phone only to detect arrival — it is never uploaded or stored as a trail. Search sends just
          the text you type to Photon (OpenStreetMap); maps download tiles from OpenFreeMap.
        </Text>
        <Button label="Delete all data" icon="trash-outline" variant="danger" onPress={deleteAll} />
      </Section>

      <Section title="Good to know">
        <Banner
          tone="info"
          title="What NearYet can't do"
          body="It can't ring if the phone is off, if you force-stop/force-quit it on Android, or override silent mode and Do Not Disturb for notifications. Underground, arrival may be detected late. For critical trips, also set a regular time-based alarm."
        />
      </Section>

      <View style={styles.about}>
        <Text variant="caption" color="textMuted" align="center">
          NearYet {Constants.expoConfig?.version ?? ''} · {MAP_ATTRIBUTION}
        </Text>
        <Text variant="caption" color="primary" align="center" accessibilityRole="link" onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')}>
          OpenStreetMap copyright and licence
        </Text>
      </View>
      {__DEV__ && <Button label="Location simulator (dev)" icon="construct-outline" variant="ghost" onPress={() => router.push('/dev/simulator')} />}
    </Screen>
  );
}

const styles = StyleSheet.create({ about: { gap: spacing.xs, marginTop: spacing.lg } });
