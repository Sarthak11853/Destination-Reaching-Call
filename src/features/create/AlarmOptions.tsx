import { StyleSheet, View } from 'react-native';
import { SOUNDS, VIBRATIONS } from '../../config/alertCatalog';
import type { SoundId, VibrationId } from '../../domain/alarm/types';
import { formatDistance, type UnitSystem } from '../../domain/geo/format';
import { Chips, ListGroup, ListItem, Section, Segmented, SwitchItem } from '../../ui/components';
import { spacing } from '../../ui/theme';
import { TestSoundItem } from '../shared/TestSound';
import { RecurrenceEditor } from './RecurrenceEditor';
import type { DraftDispatch, DraftState } from './useAlarmDraft';

const EARLY_MINUTES = [2, 5, 10, 15];

export const SOUND_OPTIONS = (Object.keys(SOUNDS) as SoundId[]).map((id) => ({ value: id, label: SOUNDS[id].label }));
export const VIBRATION_OPTIONS = (Object.keys(VIBRATIONS) as VibrationId[]).map((id) => ({ value: id, label: VIBRATIONS[id].label }));

export function AlarmOptions({ state, dispatch, units }: { state: DraftState; dispatch: DraftDispatch; units: UnitSystem }) {
  const { settings } = state;
  return (
    <View style={styles.wrap}>
      <Section title="Alerts">
        <ListGroup>
          <SwitchItem
            icon="notifications-outline"
            title="Early warning"
            subtitle={
              settings.earlyWarning.enabled
                ? `A gentle heads-up ${state.earlyMinutes} min (${formatDistance(settings.earlyWarning.leadM, units)}) before`
                : 'A gentle heads-up before the main alarm'
            }
            value={settings.earlyWarning.enabled}
            onChange={(enabled) => dispatch({ type: 'early', enabled })}
            below={<Chips inset options={EARLY_MINUTES.map((m) => ({ value: m, label: `${m} min` }))} selected={state.earlyMinutes} onChange={(minutes) => dispatch({ type: 'early', minutes })} />}
          />
          <SwitchItem
            icon="bed-outline"
            title="Sleep mode"
            subtitle="Keeps ringing every 30 s for 5 min until you respond"
            value={settings.sleepMode}
            onChange={(on) => dispatch({ type: 'sleepMode', on })}
          />
        </ListGroup>
      </Section>

      <Section title="Sound" footer="Notification sounds follow your phone’s sound settings: the silent switch and Focus can mute them on iPhone; Android uses the alarm volume.">
        <ListGroup>
          <ListItem title="Sound" below={<Segmented options={SOUND_OPTIONS} selected={settings.sound} onChange={(sound) => dispatch({ type: 'sound', sound })} accessibilityLabel="Alarm sound" />} />
          <ListItem
            title="Vibration"
            below={<Segmented options={VIBRATION_OPTIONS} selected={settings.vibration} onChange={(vibration) => dispatch({ type: 'vibration', vibration })} accessibilityLabel="Vibration" />}
          />
          <TestSoundItem sound={settings.sound} vibration={settings.vibration} />
        </ListGroup>
      </Section>

      <Section title="Repeat">
        <RecurrenceEditor value={settings.recurrence} onChange={(recurrence) => dispatch({ type: 'recurrence', recurrence })} />
      </Section>
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: spacing.xxl } });
