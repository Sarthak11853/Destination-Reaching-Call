import { router } from 'expo-router';
import { usePreferences } from '../../state/hooks';
import { Banner, Button, Screen, Section, Text } from '../../ui/components';
import { TestAlarmButton } from '../create/AlarmOptions';
import { useReadiness } from '../shared/useReadiness';
import { ReadinessList } from './ReadinessList';

export function ReadinessScreen() {
  const { items, status, refresh } = useReadiness();
  const prefs = usePreferences();
  return (
    <Screen edges={['bottom']}>
      <Text color="textMuted">NearYet depends on a few phone settings. Fix anything marked red before you travel.</Text>
      {status === 'ok' && <Banner tone="success" title="All set" body="Your alarm can ring with the screen locked." />}
      {status === 'blocking' && <Banner tone="danger" title="Alarms can't ring yet" body="At least one required setting is missing." />}
      <ReadinessList items={items} onChanged={() => void refresh()} />
      <Section title="Before you travel">
        <TestAlarmButton sound={prefs.sound} vibration={prefs.vibration} />
        <Text variant="caption" color="textMuted">
          Check the alarm is loud enough. Silent mode, Do Not Disturb and Focus can still mute notification sounds — NearYet can’t override them.
        </Text>
      </Section>
      {status !== 'blocking' && router.canGoBack() && <Button label="Done" onPress={() => router.back()} />}
    </Screen>
  );
}
