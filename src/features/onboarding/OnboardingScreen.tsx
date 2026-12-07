import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { requestLocationAccess, requestNotificationAccess } from '../../services/location/permissions';
import { preferencesActions } from '../../state/stores';
import { Button, Icon, type IconName, Screen, Text } from '../../ui/components';
import { radii, spacing, useTheme } from '../../ui/theme';

interface Step {
  icon: IconName;
  title: string;
  body: string;
  primary: string;
  run?: () => Promise<unknown>;
}

const STEPS: Step[] = [
  {
    icon: 'navigate-outline',
    title: 'Never miss your stop',
    body: 'Pick where you’re going and how close you want to be. NearYet rings as you get near, on a train, bus or in a taxi, even with the screen locked. No internet needed on the way.',
    primary: 'Get started',
  },
  {
    icon: 'notifications-outline',
    title: 'Allow notifications',
    body: 'The alarm rings through a notification when NearYet is in the background. Without this, it can only ring while the app is open.',
    primary: 'Allow notifications',
    run: requestNotificationAccess,
  },
  {
    icon: 'location-outline',
    title: 'Allow location all the time',
    body: 'To notice your arrival while the phone is in your pocket, choose “Allow all the time” or “Always” on the next screen. NearYet checks location only while an alarm is active, stays low-power until you’re close, and never uploads it.',
    primary: 'Allow location',
    run: requestLocationAccess,
  },
];

export function OnboardingScreen() {
  const { colors } = useTheme();
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const step = STEPS[index]!;

  const finish = () => {
    preferencesActions.update({ onboardingComplete: true });
    router.replace('/');
  };
  const next = async () => {
    setBusy(true);
    try {
      await step.run?.();
    } catch (e) {
      console.warn('[onboarding]', e);
    } finally {
      setBusy(false);
    }
    if (index + 1 < STEPS.length) setIndex(index + 1);
    else finish();
  };

  return (
    <Screen scroll={false} edges={['top', 'bottom']}>
      <View style={styles.body}>
        <View style={[styles.icon, { backgroundColor: colors.accentMuted }]}>
          <Icon name={step.icon} size={34} color="accent" />
        </View>
        <Text variant="largeTitle" align="center" accessibilityRole="header">
          {step.title}
        </Text>
        <Text variant="body" color="textMuted" align="center">
          {step.body}
        </Text>
      </View>
      <View style={styles.dots} accessibilityLabel={`Step ${index + 1} of ${STEPS.length}`}>
        {STEPS.map((_, i) => (
          <View key={i} style={[styles.dot, { backgroundColor: i === index ? colors.text : colors.surfaceAlt, width: i === index ? 20 : 6 }]} />
        ))}
      </View>
      <View style={styles.actions}>
        <Button label={step.primary} size="lg" loading={busy} onPress={() => void next()} />
        {index > 0 && <Button label="Not now" variant="ghost" onPress={() => (index + 1 < STEPS.length ? setIndex(index + 1) : finish())} />}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, paddingHorizontal: spacing.sm },
  icon: { width: 72, height: 72, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xs + 2, marginBottom: spacing.lg },
  dot: { height: 6, borderRadius: radii.pill },
  actions: { gap: spacing.sm },
});
