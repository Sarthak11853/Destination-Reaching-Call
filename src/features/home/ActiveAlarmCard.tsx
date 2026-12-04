import { router } from 'expo-router';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { describeRecurrence } from '../../domain/alarm/recurrence';
import type { Alarm } from '../../domain/alarm/types';
import { formatDistance } from '../../domain/geo/format';
import { arrivalRadiusM } from '../../domain/monitoring/rings';
import { engine } from '../../engine';
import { usePreferences } from '../../state/hooks';
import { Card, Icon, IconButton, Text } from '../../ui/components';
import { radii, spacing, useTheme } from '../../ui/theme';
import { alarmStatus, TRAVEL_MODE_ICONS } from '../shared/presentation';

export const ActiveAlarmCard = memo(function ActiveAlarmCard({ alarm }: { alarm: Alarm }) {
  const { units } = usePreferences();
  const { colors } = useTheme();
  const status = alarmStatus(alarm);
  const { runtime, settings } = alarm;
  const distance = runtime.lastDistanceM != null ? `${formatDistance(runtime.lastDistanceM, units)} away · ` : '';
  const canPause = runtime.status === 'armed' || runtime.status === 'snoozed';

  return (
    <Card
      onPress={() => router.push({ pathname: '/journey/[id]', params: { id: alarm.id } })}
      accessibilityLabel={`${alarm.place.name}, ${status.label}`}
    >
      <View style={styles.row}>
        <View style={[styles.mode, { backgroundColor: colors.primaryMuted }]}>
          <Icon name={TRAVEL_MODE_ICONS[settings.travelMode]} color="primary" />
        </View>
        <View style={styles.text}>
          <Text variant="heading" numberOfLines={1}>
            {alarm.place.name}
          </Text>
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {distance}rings within {formatDistance(arrivalRadiusM(alarm), units)}
          </Text>
          <View style={styles.status}>
            <Icon name={status.icon} size={14} color={status.tone} />
            <Text variant="caption" color={status.tone}>
              {status.label}
              {settings.recurrence ? ` · ${describeRecurrence(settings.recurrence)}` : ''}
            </Text>
          </View>
        </View>
        {canPause ? (
          <IconButton icon="pause" label={`Pause alarm for ${alarm.place.name}`} onPress={() => void engine.dispatch(alarm.id, { type: 'pause' })} />
        ) : runtime.status === 'paused' ? (
          <IconButton icon="play" color="onPrimary" background="primary" label={`Resume alarm for ${alarm.place.name}`} onPress={() => void engine.dispatch(alarm.id, { type: 'resume' })} />
        ) : null}
      </View>
    </Card>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  mode: { width: 44, height: 44, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  status: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
