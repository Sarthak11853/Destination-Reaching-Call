import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ALERTS } from '../../config/constants';
import { canSnoozeUntilCloser, closerRadiusFor } from '../../domain/alarm/reducer';
import { formatDistance } from '../../domain/geo/format';
import { engine } from '../../engine';
import { startAlarmPlayback, stopAlarmPlayback } from '../../services/alerts/alarmPlayer';
import { useAlarm, usePreferences } from '../../state/hooks';
import { Icon, Tappable, Text } from '../../ui/components';
import { PAGE, radii, spacing, useTheme } from '../../ui/theme';

/**
 * Full-screen arrival alarm. Shown whenever an alarm is ringing (see useRingingRedirect).
 * Plays the looping in-app alarm; the OS notification keeps alerting if the user leaves.
 */
export function AlarmScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const alarm = useAlarm(id);
  const { units } = usePreferences();
  const { colors, dark } = useTheme();
  const [pulse] = useState(() => new Animated.Value(0));
  const pulseStyle = useMemo(
    () => ({
      transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.2] }) }],
      opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
    }),
    [pulse],
  );
  const ringing = alarm?.runtime.status === 'ringing';

  useEffect(() => {
    if (!ringing || !alarm) return;
    void startAlarmPlayback(alarm.settings.sound, alarm.settings.vibration);
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: true }));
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

  // On the accent background, "onAccent" is the foreground in both themes.
  const fg = colors.onAccent;
  const ghost = dark ? 'rgba(11,11,13,0.14)' : 'rgba(255,255,255,0.18)';

  return (
    <View style={[styles.fill, { backgroundColor: colors.accent }]}>
      <StatusBar style={dark ? 'dark' : 'light'} />
      <SafeAreaView style={styles.fill} edges={['top', 'bottom']}>
        <View style={styles.hero} accessibilityLiveRegion="assertive">
          <View style={styles.pulseWrap}>
            <Animated.View style={[styles.pulse, pulseStyle, { borderColor: fg }]} />
            <View style={[styles.dot, { backgroundColor: fg }]} />
          </View>
          <Text variant="overline" align="center" style={[styles.dim, { color: fg }]}>
            You’re nearly there
          </Text>
          <Text variant="largeTitle" align="center" numberOfLines={3} style={{ color: fg }}>
            {alarm.place.name}
          </Text>
          <Text variant="body" align="center" style={[styles.dim, { color: fg }]}>
            {alarm.runtime.lastDistanceM != null ? `About ${formatDistance(alarm.runtime.lastDistanceM, units)} away. Time to get ready.` : 'Time to get ready.'}
          </Text>
        </View>

        <View style={styles.actions}>
          <Tappable
            accessibilityRole="button"
            accessibilityLabel="I’m awake, stop the alarm"
            onPress={() => act({ type: 'acknowledge' })}
            style={[styles.primary, { backgroundColor: fg }]}
          >
            <Text variant="headline" style={{ color: colors.accent }}>
              I’m awake
            </Text>
          </Tappable>
          <Text variant="caption" align="center" style={[styles.dim, { color: fg }]}>
            Snooze
          </Text>
          <View style={styles.row}>
            {ALERTS.snoozeMinutesOptions.slice(0, 3).map((m) => (
              <Tappable
                key={m}
                accessibilityRole="button"
                accessibilityLabel={`Snooze for ${m} minutes`}
                onPress={() => act({ type: 'snoozeFor', minutes: m })}
                style={[styles.pill, styles.flex, { backgroundColor: ghost }]}
              >
                <Text variant="callout" style={{ color: fg }}>
                  {m} min
                </Text>
              </Tappable>
            ))}
          </View>
          {canSnoozeUntilCloser(alarm) && (
            <Tappable accessibilityRole="button" onPress={() => act({ type: 'snoozeUntilCloser' })} style={[styles.pill, { backgroundColor: ghost }]}>
              <Icon name="navigate-outline" size={16} color="onAccent" />
              <Text variant="callout" style={{ color: fg }}>
                Until {formatDistance(closerRadiusFor(alarm), units)} away
              </Text>
            </Tappable>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  dim: { opacity: 0.8 },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingHorizontal: PAGE + spacing.sm },
  pulseWrap: { width: 120, height: 120, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xxl },
  pulse: { position: 'absolute', width: 56, height: 56, borderRadius: radii.pill, borderWidth: 2 },
  dot: { width: 56, height: 56, borderRadius: radii.pill },
  actions: { gap: spacing.md, paddingHorizontal: PAGE, paddingBottom: spacing.lg },
  primary: { height: 60, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  pill: { height: 48, borderRadius: radii.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs + 2 },
});
