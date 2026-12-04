import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { ALERTS } from '../../config/constants';
import { canSnoozeUntilCloser, closerRadiusFor } from '../../domain/alarm/reducer';
import { formatDistance } from '../../domain/geo/format';
import { engine } from '../../engine';
import { startAlarmPlayback, stopAlarmPlayback } from '../../services/alerts/alarmPlayer';
import { useAlarm, usePreferences } from '../../state/hooks';
import { Button, Icon, Screen, Text } from '../../ui/components';
import { radii, spacing, useTheme } from '../../ui/theme';

/**
 * Full-screen arrival alarm. Shown whenever an alarm is ringing (see useRingingRedirect).
 * Plays the looping in-app alarm; the OS notification keeps alerting if the user leaves.
 */
export function AlarmScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const alarm = useAlarm(id);
  const { units } = usePreferences();
  const { colors } = useTheme();
  const [pulse] = useState(() => new Animated.Value(0));
  const pulseStyle = useMemo(
    () => ({
      transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }],
      opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
    }),
    [pulse],
  );
  const ringing = alarm?.runtime.status === 'ringing';

  useEffect(() => {
    if (!ringing || !alarm) return;
    void startAlarmPlayback(alarm.settings.sound, alarm.settings.vibration);
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.out(Easing.ease), useNativeDriver: true }));
    loop.start();
    return () => {
      loop.stop();
      stopAlarmPlayback();
    };
    // Restart playback only when the ringing state or the alarm changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ringing, alarm?.id]);

  useEffect(() => {
    if (ringing) return;
    if (router.canDismiss()) router.dismiss();
    else router.replace('/');
  }, [ringing]);

  if (!alarm || !ringing) return null;

  const act = (action: Parameters<typeof engine.dispatch>[1]) => {
    stopAlarmPlayback();
    void engine.dispatch(alarm.id, action);
  };

  return (
    <Screen scroll={false} edges={['top', 'bottom']}>
      <View style={styles.hero} accessibilityLiveRegion="assertive">
        <View style={styles.pulseWrap}>
          <Animated.View style={[styles.pulse, pulseStyle, { backgroundColor: colors.danger }]} />
          <View style={[styles.badge, { backgroundColor: colors.danger }]}>
            <Icon name="alarm" size={56} color="onPrimary" />
          </View>
        </View>
        <Text variant="title" align="center">
          Wake up!
        </Text>
        <Text variant="display" align="center" numberOfLines={2}>
          {alarm.place.name}
        </Text>
        <Text color="textMuted" align="center">
          {alarm.runtime.lastDistanceM != null
            ? `About ${formatDistance(alarm.runtime.lastDistanceM, units)} away. Time to get ready.`
            : "You're approaching your destination. Time to get ready."}
        </Text>
      </View>

      <View style={styles.actions}>
        <Button label="I'm awake" icon="checkmark-circle" size="lg" onPress={() => act({ type: 'acknowledge' })} />
        <View style={styles.row}>
          {ALERTS.snoozeMinutesOptions.slice(0, 3).map((m) => (
            <Button key={m} label={`${m} min`} icon="moon-outline" variant="secondary" flex onPress={() => act({ type: 'snoozeFor', minutes: m })} />
          ))}
        </View>
        {canSnoozeUntilCloser(alarm) && (
          <Button
            label={`Snooze until ${formatDistance(closerRadiusFor(alarm), units)} away`}
            icon="navigate-outline"
            variant="secondary"
            onPress={() => act({ type: 'snoozeUntilCloser' })}
          />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingHorizontal: spacing.lg },
  pulseWrap: { width: 140, height: 140, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.lg },
  pulse: { position: 'absolute', width: 140, height: 140, borderRadius: radii.pill },
  badge: { width: 120, height: 120, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  actions: { gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.sm },
});
