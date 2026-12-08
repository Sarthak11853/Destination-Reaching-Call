import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Alert, StyleSheet, View } from 'react-native';
import { describeRecurrence } from '../../domain/alarm/recurrence';
import { TRAVEL_MODES } from '../../domain/alarm/travelModes';
import { formatDistance, formatDuration } from '../../domain/geo/format';
import { distanceM } from '../../domain/geo/geo';
import { arrivalRadiusM, earlyRadiusM, hasPendingEarlyWarning } from '../../domain/monitoring/rings';
import { engine } from '../../engine';
import { useOnline } from '../../services/network/connectivity';
import { useAlarm, usePreferences } from '../../state/hooks';
import { Button, EmptyState, ListGroup, ListItem, Notice, Screen, StatusDot, Text } from '../../ui/components';
import { DestinationMap } from '../../ui/map/DestinationMap';
import { spacing } from '../../ui/theme';
import { alarmStatus, monitoringLine, TRAVEL_MODE_ICONS } from '../shared/presentation';
import { useCurrentLocation } from '../shared/useCurrentLocation';
import { useMonitoringHealth } from '../shared/useMonitoringHealth';

const WEAK_SIGNAL_M = 250;

const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export function JourneyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const alarm = useAlarm(id);
  const { units } = usePreferences();
  const health = useMonitoringHealth();
  const online = useOnline();
  const { fix, status: locationStatus } = useCurrentLocation({ live: true });

  if (!alarm) {
    return (
      <Screen edges={['bottom']}>
        <EmptyState icon="checkmark-done-outline" title="This alarm has finished" body="You’ll find it in History." action={{ label: 'Back to alarms', onPress: () => router.dismissTo('/') }} />
      </Screen>
    );
  }

  const { runtime, settings, place } = alarm;
  const status = alarmStatus(alarm);
  const mode = TRAVEL_MODES[settings.travelMode];
  const distance = fix ? distanceM(fix, place.coordinate) : runtime.lastDistanceM;
  const radius = arrivalRadiusM(alarm);
  const remaining = distance != null ? Math.max(0, distance - radius) : null;
  const weakSignal = locationStatus === 'unavailable' || (fix?.accuracyM != null && fix.accuracyM > WEAK_SIGNAL_M);
  const line = monitoringLine(health);
  const editable = runtime.status === 'armed' || runtime.status === 'paused';

  const confirmCancel = () =>
    Alert.alert('Cancel this alarm?', `You won’t be woken for ${place.name}.`, [
      { text: 'Keep alarm', style: 'cancel' },
      {
        text: 'Cancel alarm',
        style: 'destructive',
        onPress: async () => {
          await engine.dispatch(alarm.id, { type: 'cancel' });
          router.dismissTo('/');
        },
      },
    ]);

  return (
    <Screen
      edges={['bottom']}
      footer={
        <View style={styles.actions}>
          {runtime.status === 'paused' ? (
            <Button label="Resume" icon="play" flex onPress={() => void engine.dispatch(alarm.id, { type: 'resume' })} />
          ) : (
            <Button label="Pause" icon="pause" variant="secondary" flex disabled={runtime.status === 'ringing'} onPress={() => void engine.dispatch(alarm.id, { type: 'pause' })} />
          )}
          <Button label="End" icon="close" variant="secondary" flex onPress={confirmCancel} />
        </View>
      }
    >
      <Stack.Screen options={{ title: '' }} />

      <View style={styles.hero}>
        <StatusDot tone={status.tone} label={runtime.status === 'snoozed' && runtime.snoozeUntil ? `Snoozed until ${time(runtime.snoozeUntil)}` : status.label} />
        <Text variant="title" numberOfLines={2} accessibilityRole="header">
          {place.name}
        </Text>
        <Text variant="hero" accessibilityLiveRegion="polite" accessibilityLabel={distance != null ? `${formatDistance(distance, units)} away` : 'Distance unknown'}>
          {distance != null ? formatDistance(distance, units) : '—'}
        </Text>
        <Text variant="subhead" color="textMuted">
          {remaining == null
            ? 'Waiting for your location…'
            : remaining === 0
              ? 'You’re inside the alarm radius.'
              : `Rings in about ${formatDistance(remaining, units)} · roughly ${formatDuration(remaining / mode.typicalSpeedMps)} by ${mode.label.toLowerCase()}`}
        </Text>
      </View>

      <DestinationMap
        destination={place.coordinate}
        radiusM={radius}
        earlyRadiusM={hasPendingEarlyWarning(alarm) ? earlyRadiusM(alarm) : null}
        user={fix}
        fitKey={`${alarm.id}-${fix ? 'u' : 'n'}`}
        height={260}
      />

      {line && <StatusDot tone={line.tone} label={line.label} />}

      {weakSignal && (
        <Notice tone="warning" title="Weak location signal" body="Underground or in tunnels, arrival can be detected late. Keep an eye on the stops, or use a larger radius." />
      )}
      {health === 'backup' && (
        <Notice
          tone="info"
          title="You’re offline, and that’s fine"
          body="NearYet follows you with GPS, every 15 s to 2 min, more often as you get close. GPS needs a view of the sky: deep inside a building or underground it can lose you for a while."
          icon="cloud-offline-outline"
        />
      )}
      {!online && health !== 'backup' && health !== 'tracking' && (
        <Notice title="You’re offline" body="Your alarm works without internet. Only map streets and search need a connection." icon="cloud-offline-outline" />
      )}
      {(health === 'limited' || health === 'blocked') && (
        <Notice
          tone="warning"
          title={health === 'limited' ? 'Android is holding tracking back' : 'Location updates were refused'}
          body={
            health === 'limited'
              ? 'The location service couldn’t start in the background, so updates are rare. It restarts now that NearYet is open.'
              : 'Check that location is set to “Allow all the time” and battery use is “Unrestricted”.'
          }
          action={{ label: health === 'limited' ? 'Restart tracking' : 'Check settings', onPress: () => (health === 'limited' ? void engine.reconcile() : router.push('/readiness')) }}
        />
      )}

      <ListGroup>
        <ListItem icon={TRAVEL_MODE_ICONS[settings.travelMode]} title="Travelling by" value={mode.label} />
        <ListItem icon="radio-button-on-outline" title="Rings within" value={formatDistance(radius, units)} />
        {settings.earlyWarning.enabled ? (
          <ListItem icon="notifications-outline" title="Early warning" value={formatDistance(settings.radiusM + settings.earlyWarning.leadM, units)} />
        ) : null}
        {settings.sleepMode ? <ListItem icon="moon-outline" title="Sleep mode" value="On" /> : null}
        {settings.recurrence ? <ListItem icon="repeat-outline" title="Repeats" value={describeRecurrence(settings.recurrence)} /> : null}
        {editable ? <ListItem icon="create-outline" title="Edit alarm" chevron onPress={() => router.push({ pathname: '/create', params: { alarmId: alarm.id } })} /> : null}
      </ListGroup>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { gap: spacing.xs, paddingTop: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.md },
});
