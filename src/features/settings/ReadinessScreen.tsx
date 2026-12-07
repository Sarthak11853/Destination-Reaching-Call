import { router } from 'expo-router';
import { usePreferences } from '../../state/hooks';
import { Button, ListGroup, Notice, Screen, Section, Text } from '../../ui/components';
import { TestSoundItem } from '../shared/TestSound';
import { useReadiness } from '../shared/useReadiness';
import { ReadinessList } from './ReadinessList';

export function ReadinessScreen() {
  const { items, status, refresh } = useReadiness();
  const prefs = usePreferences();
  return (
    <Screen edges={['bottom']} footer={status !== 'blocking' && router.canGoBack() ? <Button label="Done" size="lg" onPress={() => router.back()} /> : undefined}>
      <Text variant="subhead" color="textMuted">
        NearYet relies on a few phone settings. Fix anything marked red before you travel.
      </Text>
      {status === 'ok' && <Notice tone="success" title="All set" body="Your alarm can ring with the screen locked." />}
      {status === 'blocking' && <Notice tone="danger" title="Alarms can’t ring yet" body="At least one required setting is missing." />}
      <ReadinessList items={items} onChanged={() => void refresh()} />
      <Section
        title="Before you travel"
        footer="Silent mode, Do Not Disturb and Focus can still mute notification sounds. NearYet can’t override them."
      >
        <ListGroup>
          <TestSoundItem sound={prefs.sound} vibration={prefs.vibration} />
        </ListGroup>
      </Section>
    </Screen>
  );
}
