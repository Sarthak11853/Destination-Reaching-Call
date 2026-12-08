import { router } from 'expo-router';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { describeRecurrence } from '../../domain/alarm/recurrence';
import { TRAVEL_MODES } from '../../domain/alarm/travelModes';
import type { Alarm } from '../../domain/alarm/types';
import { formatDistance } from '../../domain/geo/format';
import { distanceM } from '../../domain/geo/geo';
import type { LatLng } from '../../domain/geo/types';
import { arrivalRadiusM } from '../../domain/monitoring/rings';
import { engine } from '../../engine';
import { usePreferences } from '../../state/hooks';
import { Card, Icon, IconButton, StatusDot, Text } from '../../ui/components';
import { spacing, useTheme } from '../../ui/theme';
import { alarmStatus, TRAVEL_MODE_ICONS } from '../shared/presentation';

export const ActiveAlarmCard = memo(function ActiveAlarmCard({ alarm, here }: { alarm: Alarm; here?: LatLng | null }) {
  const { units } = usePreferences();
  const { colors } = useTheme();
  const status = alarmStatus(alarm);
  const { runtime, settings } = alarm;
  const distance = here ? distanceM(here, alarm.place.coordinate) : runtime.lastDistanceM;
  const canPause = runtime.status === 'armed' || runtime.status === 'snoozed';
  const details = [
    `Rings within ${formatDistance(arrivalRadiusM(alarm), units)}`,
    TRAVEL_MODES[settings.travelMode].label,
    settings.recurrence ? describeRecurrence(settings.recurrence) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Card onPress={() => router.push({ pathname: '/journey/[id]', params: { id: alarm.id } })} accessibilityLabel={`${alarm.place.name}, ${status.label}`}>
      <View style={styles.top}>
        <View style={[styles.mode, { backgroundColor: colors.accentMuted }]}>
          <Icon name={TRAVEL_MODE_ICONS[settings.travelMode]} size={20} color="accent" />
        </View>
        <View style={styles.flex}>
          <Text variant="headline" numberOfLines={1}>
            {alarm.place.name}
          </Text>
          <Text variant="subhead" color="textMuted" numberOfLines={1}>
            {details}
          </Text>
        </View>
        {canPause ? (
          <IconButton icon="pause" size={36} background="surfaceAlt" label={`Pause alarm for ${alarm.place.name}`} onPress={() => void engine.dispatch(alarm.id, { type: 'pause' })} />
        ) : runtime.status === 'paused' ? (
          <IconButton icon="play" size={36} background="primary" color="onPrimary" label={`Resume alarm for ${alarm.place.name}`} onPress={() => void engine.dispatch(alarm.id, { type: 'resume' })} />
        ) : null}
      </View>
      <View style={styles.bottom}>
        <View style={styles.distance}>
          {distance != null ? (
            <>
              <Text variant="number">{formatDistance(distance, units)}</Text>
              <Text variant="subhead" color="textMuted">
                away
              </Text>
            </>
          ) : (
            <Text variant="subhead" color="textMuted">
              Distance shows once your location is known
            </Text>
          )}
        </View>
        <View style={styles.status}>
          <StatusDot tone={status.tone} label={status.label} />
        </View>
      </View>
    </Card>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  mode: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  bottom: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: spacing.lg },
  distance: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs + 2 },
  status: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingBottom: 4 },
});
