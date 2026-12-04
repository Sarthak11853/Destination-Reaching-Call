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
    icon: 'navigate-circle',
    title: 'Never miss your stop',
    body: 'Choose where you\'re going and how close you want to be. NearYet rings when you get there — on a train, bus, metro or taxi — even with your screen locked.',
    primary: 'Get started',
  },
  {
    icon: 'notifications',
    title: 'Allow notifications',
    body: 'The alarm rings through a notification when NearYet is in the background. Without this, it can only ring while the app is open.',
    primary: 'Allow notifications',
    run: requestNotificationAccess,
  },
  {
    icon: 'location',
    title: 'Allow location — "All the time"',
    body: 'Your phone needs to notice your arrival while it\'s in your pocket, so choose "Allow all the time" / "Always" on the next screen. NearYet only checks location while an alarm is active, uses low-power geofencing until you\'re close, and never uploads your location.',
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
        <View style={[styles.icon, { backgroundColor: colors.primaryMuted }]}>
          <Icon name={step.icon} size={48} color="primary" />
        </View>
        <Text variant="title" align="center" accessibilityRole="header">
          {step.title}
        </Text>
        <Text color="textMuted" align="center">
          {step.body}
        </Text>
      </View>
      <View style={styles.dots} accessibilityLabel={`Step ${index + 1} of ${STEPS.length}`}>
        {STEPS.map((_, i) => (
          <View key={i} style={[styles.dot, { backgroundColor: i === index ? colors.primary : colors.border }]} />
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
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, paddingHorizontal: spacing.md },
  icon: { width: 96, height: 96, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm, marginBottom: spacing.lg },
  dot: { width: 8, height: 8, borderRadius: radii.pill },
  actions: { gap: spacing.sm },
});
