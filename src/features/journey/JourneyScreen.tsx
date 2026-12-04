import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Alert, StyleSheet, View } from 'react-native';
import { describeRecurrence } from '../../domain/alarm/recurrence';
import { TRAVEL_MODES } from '../../domain/alarm/travelModes';
import { formatDistance, formatDuration } from '../../domain/geo/format';
import { distanceM } from '../../domain/geo/geo';
import { arrivalRadiusM, earlyRadiusM, hasPendingEarlyWarning } from '../../domain/monitoring/rings';
import { engine } from '../../engine';
import { useAlarm, usePreferences } from '../../state/hooks';
import { Banner, Button, Card, EmptyState, Icon, Screen, Text } from '../../ui/components';
import { DestinationMap } from '../../ui/map/DestinationMap';
import { spacing } from '../../ui/theme';
import { alarmStatus, TRAVEL_MODE_ICONS } from '../shared/presentation';
import { useCurrentLocation } from '../shared/useCurrentLocation';
import { useMonitoringHealth } from '../shared/useMonitoringHealth';

const WEAK_SIGNAL_M = 250;

export function JourneyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const alarm = useAlarm(id);
  const { units } = usePreferences();
  const health = useMonitoringHealth();
  const { fix, status: locationStatus } = useCurrentLocation({ live: true });

  if (!alarm) {
    return (
      <Screen edges={['bottom']}>
        <EmptyState icon="checkmark-done-circle-outline" title="This alarm has finished" body="You'll find it in History." action={{ label: 'Back to alarms', onPress: () => router.dismissTo('/') }} />
      </Screen>
    );
  }

  const { runtime, settings, place } = alarm;
  const status = alarmStatus(alarm);
  const distance = fix ? distanceM(fix, place.coordinate) : runtime.lastDistanceM;
  const radius = arrivalRadiusM(alarm);
  const speed = TRAVEL_MODES[settings.travelMode].typicalSpeedMps;
  const remaining = distance != null ? Math.max(0, distance - radius) : null;
  const weakSignal = locationStatus === 'unavailable' || (fix?.accuracyM != null && fix.accuracyM > WEAK_SIGNAL_M);

  const confirmCancel = () =>
    Alert.alert('Cancel this alarm?', `You won't be woken for ${place.name}.`, [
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
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: place.name }} />
      <DestinationMap
        destination={place.coordinate}
        radiusM={radius}
        earlyRadiusM={hasPendingEarlyWarning(alarm) ? earlyRadiusM(alarm) : null}
        user={fix}
        fitKey={`${alarm.id}-${fix ? 'u' : 'n'}`}
        height={300}
      />

      <Card>
        <View style={styles.distanceRow}>
          <View style={styles.flex}>
            <Text variant="caption" color="textMuted">
              Straight-line distance
            </Text>
            <Text variant="display" accessibilityLiveRegion="polite">
              {distance != null ? formatDistance(distance, units) : '—'}
            </Text>
          </View>
          <Icon name={TRAVEL_MODE_ICONS[settings.travelMode]} size={32} color="primary" />
        </View>
        <Text color="textMuted">
          {remaining == null
            ? 'Waiting for your location…'
            : remaining === 0
              ? "You're inside the alarm radius."
              : `Alarm in about ${formatDistance(remaining, units)} — roughly ${formatDuration(remaining / speed)} by ${TRAVEL_MODES[settings.travelMode].label.toLowerCase()}.`}
        </Text>
      </Card>

      <Card>
        <View style={styles.statusRow}>
          <Icon name={status.icon} color={status.tone} />
          <Text variant="heading" color={status.tone}>
            {status.label}
          </Text>
        </View>
        <Text variant="caption" color="textMuted">
          Rings within {formatDistance(radius, units)}
          {settings.earlyWarning.enabled ? ` · early warning at ${formatDistance(settings.radiusM + settings.earlyWarning.leadM, units)}` : ''}
          {settings.sleepMode ? ' · sleep mode' : ''}
          {settings.recurrence ? ` · ${describeRecurrence(settings.recurrence)}` : ''}
        </Text>
        {runtime.status === 'snoozed' && runtime.snoozeUntil && (
          <Text variant="caption" color="warning">
            Snoozed until {new Date(runtime.snoozeUntil).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </Text>
        )}
        <Text variant="caption" color="textMuted">
          {health === 'tracking'
            ? 'Close to your destination: location is checked frequently.'
            : 'Far from your destination: the phone watches a low-power geofence. You can lock your screen.'}
        </Text>
      </Card>

      {weakSignal && (
        <Banner tone="warning" title="Weak location signal" body="Underground or in tunnels, arrival may be detected late. Keep an eye on the stops, or use a larger radius." />
      )}
      {health === 'blocked' && (
        <Banner tone="warning" title="Precise tracking was blocked" body="Keep NearYet open for a moment so tracking can restart, or check battery settings." action={{ label: 'Retry now', onPress: () => void engine.reconcile() }} />
      )}

      <View style={styles.actions}>
        {runtime.status === 'paused' ? (
          <Button label="Resume" icon="play" flex onPress={() => void engine.dispatch(alarm.id, { type: 'resume' })} />
        ) : (
          <Button label="Pause" icon="pause" variant="secondary" flex disabled={runtime.status === 'ringing'} onPress={() => void engine.dispatch(alarm.id, { type: 'pause' })} />
        )}
        <Button
          label="Edit"
          icon="create-outline"
          variant="secondary"
          flex
          disabled={runtime.status !== 'armed' && runtime.status !== 'paused'}
          onPress={() => router.push({ pathname: '/create', params: { alarmId: alarm.id } })}
        />
      </View>
      <Button label="Cancel alarm" icon="close-circle-outline" variant="danger" onPress={confirmCancel} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  distanceRow: { flexDirection: 'row', alignItems: 'center' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xs },
  actions: { flexDirection: 'row', gap: spacing.md },
});
