import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SOUNDS, VIBRATIONS } from '../../config/alertCatalog';
import type { SoundId, VibrationId } from '../../domain/alarm/types';
import { formatDistance, type UnitSystem } from '../../domain/geo/format';
import { startAlarmPlayback, stopAlarmPlayback } from '../../services/alerts/alarmPlayer';
import { Button, Chips, Section, SwitchRow, Text } from '../../ui/components';
import { spacing } from '../../ui/theme';
import { RecurrenceEditor } from './RecurrenceEditor';
import type { DraftDispatch, DraftState } from './useAlarmDraft';

const EARLY_MINUTES = [2, 5, 10, 15];
const PREVIEW_MS = 4_000;

/** Lets the user hear exactly what will wake them, before travelling. */
export function TestAlarmButton({ sound, vibration }: { sound: SoundId; vibration: VibrationId }) {
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setPlaying(false), PREVIEW_MS);
    return () => clearTimeout(t);
  }, [playing]);
  useEffect(() => () => stopAlarmPlayback(), []);
  return (
    <Button
      label={playing ? 'Stop preview' : 'Test alarm sound'}
      icon={playing ? 'stop' : 'volume-high-outline'}
      variant="secondary"
      onPress={() => {
        if (playing) {
          stopAlarmPlayback();
          setPlaying(false);
        } else {
          void startAlarmPlayback(sound, vibration, { durationMs: PREVIEW_MS });
          setPlaying(true);
        }
      }}
    />
  );
}

export function AlarmOptions({ state, dispatch, units }: { state: DraftState; dispatch: DraftDispatch; units: UnitSystem }) {
  const { settings } = state;
  return (
    <View style={styles.wrap}>
      <Section title="Warnings">
        <SwitchRow
          icon="notifications-outline"
          title="Early warning"
          subtitle={
            settings.earlyWarning.enabled
              ? `A gentle alert about ${state.earlyMinutes} min (${formatDistance(settings.earlyWarning.leadM, units)}) before the main alarm.`
              : 'Two-stage alarm: a heads-up first, then the main alarm.'
          }
          value={settings.earlyWarning.enabled}
          onChange={(enabled) => dispatch({ type: 'early', enabled })}
        />
        {settings.earlyWarning.enabled && (
          <Chips options={EARLY_MINUTES.map((m) => ({ value: m, label: `${m} min` }))} selected={state.earlyMinutes} onChange={(minutes) => dispatch({ type: 'early', minutes })} />
        )}
        <SwitchRow
          icon="bed-outline"
          title="Sleep mode"
          subtitle="Keeps re-alerting every 30 s for up to 5 minutes until you respond."
          value={settings.sleepMode}
          onChange={(on) => dispatch({ type: 'sleepMode', on })}
        />
      </Section>

      <Section title="Sound & vibration">
        <Chips options={(Object.keys(SOUNDS) as SoundId[]).map((id) => ({ value: id, label: SOUNDS[id].label }))} selected={settings.sound} onChange={(sound) => dispatch({ type: 'sound', sound })} />
        <Chips
          options={(Object.keys(VIBRATIONS) as VibrationId[]).map((id) => ({ value: id, label: VIBRATIONS[id].label, icon: 'phone-portrait-outline' as const }))}
          selected={settings.vibration}
          onChange={(vibration) => dispatch({ type: 'vibration', vibration })}
        />
        <TestAlarmButton sound={settings.sound} vibration={settings.vibration} />
        <Text variant="caption" color="textMuted">
          Notification sounds follow your phone’s sound settings. On iPhone the ring/silent switch and Focus can mute them; on Android the alarm volume is used.
        </Text>
      </Section>

      <Section title="Repeat">
        <RecurrenceEditor value={settings.recurrence} onChange={(recurrence) => dispatch({ type: 'recurrence', recurrence })} />
      </Section>
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: spacing.xl } });
