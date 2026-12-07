import { StyleSheet, View } from 'react-native';
import { WEEKDAY_SHORT } from '../../domain/alarm/recurrence';
import type { Recurrence, Weekday } from '../../domain/alarm/types';
import { Chips, IconButton, ListGroup, SwitchItem, Text } from '../../ui/components';
import { spacing } from '../../ui/theme';

const DAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 0];
const STEP = 15;
const fmt = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const wrap = (m: number) => (m + 1440) % 1440;

function TimeStepper({ label, minute, onChange }: { label: string; minute: number; onChange: (m: number) => void }) {
  return (
    <View
      style={styles.stepper}
      accessible
      accessibilityLabel={`${label} ${fmt(minute)}`}
      accessibilityRole="adjustable"
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onChange(wrap(minute + (e.nativeEvent.actionName === 'increment' ? STEP : -STEP)))}
    >
      <Text variant="caption" color="textMuted">
        {label}
      </Text>
      <View style={styles.stepRow}>
        <IconButton icon="remove" label={`Earlier ${label}`} size={32} background="background" onPress={() => onChange(wrap(minute - STEP))} />
        <Text variant="number">{fmt(minute)}</Text>
        <IconButton icon="add" label={`Later ${label}`} size={32} background="background" onPress={() => onChange(wrap(minute + STEP))} />
      </View>
    </View>
  );
}

/** Repeat on chosen weekdays, optionally only inside a time window (e.g. the morning commute). */
export function RecurrenceEditor({ value, onChange }: { value: Recurrence | null; onChange: (r: Recurrence | null) => void }) {
  return (
    <ListGroup>
      <SwitchItem
        icon="repeat"
        title="Repeat"
        subtitle="Stays set after it rings, for your next trip"
        value={value != null}
        onChange={(on) => onChange(on ? { days: [1, 2, 3, 4, 5], window: null } : null)}
        below={
          value && (
            <Chips
              inset
              accessibilityLabel="Repeat on days"
              options={DAYS.map((d) => ({ value: d, label: WEEKDAY_SHORT[d] }))}
              selected={value.days}
              onChange={(d) => onChange({ ...value, days: value.days.includes(d) ? value.days.filter((x) => x !== d) : [...value.days, d] })}
            />
          )
        }
      />
      {value && (
        <SwitchItem
          icon="time-outline"
          title="Only at certain times"
          subtitle="Won’t ring when you pass by at other times"
          value={value.window != null}
          onChange={(on) => onChange({ ...value, window: on ? { startMinute: 7 * 60, endMinute: 10 * 60 } : null })}
          below={
            value.window && (
              <View style={styles.window}>
                <TimeStepper label="From" minute={value.window.startMinute} onChange={(startMinute) => onChange({ ...value, window: { ...value.window!, startMinute } })} />
                <TimeStepper label="Until" minute={value.window.endMinute} onChange={(endMinute) => onChange({ ...value, window: { ...value.window!, endMinute } })} />
              </View>
            )
          }
        />
      )}
    </ListGroup>
  );
}

const styles = StyleSheet.create({
  window: { flexDirection: 'row', justifyContent: 'space-around' },
  stepper: { alignItems: 'center', gap: spacing.xs },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
