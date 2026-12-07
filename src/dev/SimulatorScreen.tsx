import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { FIX_RULES } from '../config/constants';
import { TRAVEL_MODES } from '../domain/alarm/travelModes';
import { formatDistance } from '../domain/geo/format';
import { destinationPoint } from '../domain/geo/geo';
import type { LocationFix } from '../domain/geo/types';
import { ringId, type RingKind } from '../domain/monitoring/rings';
import { engine } from '../engine';
import { useMonitoringHealth } from '../features/shared/useMonitoringHealth';
import { useActiveAlarms } from '../state/hooks';
import { Button, Chips, EmptyState, Notice, Screen, Section, Text } from '../ui/components';
import { spacing } from '../ui/theme';

/**
 * DEVELOPMENT ONLY. Feeds synthetic fixes and geofence events into the *same*
 * MonitoringEngine entry points the OS background tasks use, so a full journey —
 * approach, tier changes, early warning, arrival, real notifications — can be tested
 * at a desk. It does not exercise the OS geofencing layer itself; for that, use mock
 * locations on an emulator/simulator (docs/TESTING.md).
 */

const START_KM = [2, 5, 10, 25];
const SPEED_UP = [1, 5, 10];
const TICK_MS = 1_000;

export function SimulatorScreen() {
  const alarms = useActiveAlarms().filter((a) => a.runtime.status === 'armed');
  const health = useMonitoringHealth();
  const [alarmId, setAlarmId] = useState<string | null>(null);
  const [startKm, setStartKm] = useState(5);
  const [speedUp, setSpeedUp] = useState(5);
  const [running, setRunning] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const alarm = alarms.find((a) => a.id === alarmId) ?? alarms[0];
  const note = (line: string) => setLog((l) => [`${new Date().toLocaleTimeString()}  ${line}`, ...l].slice(0, 40));

  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setRunning(false);
  };
  useEffect(() => stop, []);

  if (!alarm) {
    return (
      <Screen edges={['bottom']}>
        <EmptyState icon="construct-outline" title="No armed alarm" body="Create an alarm first, then come back to simulate the journey towards it." />
      </Screen>
    );
  }

  const mode = TRAVEL_MODES[alarm.settings.travelMode];
  // Keep simulated speed below the engine's plausibility filter.
  const speed = Math.min(mode.typicalSpeedMps * speedUp, FIX_RULES.maxPlausibleSpeedMps * 0.8);

  const simulate = () => {
    stop();
    const start = startKm * 1000;
    let travelled = 0;
    let tick = 0;
    note(`Journey: ${formatDistance(start)} out at ${Math.round(speed * 3.6)} km/h`);
    setRunning(true);
    timer.current = setInterval(() => {
      travelled += speed * (TICK_MS / 1000);
      tick += 1;
      const remaining = Math.max(0, start - travelled);
      const p = destinationPoint(alarm.place.coordinate, 200, remaining);
      const fix: LocationFix = { ...p, accuracyM: 12, speedMps: speed, timestamp: Date.now() };
      void engine.handleLocationFixes([fix]);
      if (tick % 5 === 0) note(`fix ${formatDistance(remaining)} from destination`);
      if (remaining === 0) {
        note('Reached destination');
        stop();
      }
    }, TICK_MS);
  };

  const fireRegion = (kind: RingKind) => {
    note(`geofence ENTER ${kind}`);
    void engine.handleGeofenceEvent(ringId(alarm.id, kind), 'enter');
  };

  return (
    <Screen edges={['bottom']}>
      <Notice tone="warning" title="Development tool" body="Not included in release builds. Real notifications will fire." />
      {alarms.length > 1 && (
        <Section title="Alarm">
          <Chips options={alarms.map((a) => ({ value: a.id, label: a.place.name }))} selected={alarm.id} onChange={setAlarmId} />
        </Section>
      )}
      <Text>
        {alarm.place.name} · radius {formatDistance(alarm.settings.radiusM)} · {mode.label} · engine: {health}
      </Text>

      <Section title="Simulated journey">
        <Chips options={START_KM.map((k) => ({ value: k, label: `Start ${k} km away` }))} selected={startKm} onChange={setStartKm} />
        <Chips options={SPEED_UP.map((s) => ({ value: s, label: `${s}× speed` }))} selected={speedUp} onChange={setSpeedUp} />
        <View style={styles.row}>
          <Button label={running ? 'Restart' : 'Start journey'} icon="play" flex onPress={simulate} />
          <Button label="Stop" icon="stop" variant="secondary" flex disabled={!running} onPress={stop} />
        </View>
      </Section>

      <Section title="Raw OS events">
        <View style={styles.row}>
          <Button label="Approach" variant="secondary" flex onPress={() => fireRegion('approach')} />
          <Button label="Early" variant="secondary" flex onPress={() => fireRegion('early')} />
          <Button label="Arrival" variant="secondary" flex onPress={() => fireRegion('arrival')} />
        </View>
        <Button
          label="Inaccurate fix inside radius (1.5 km accuracy)"
          variant="ghost"
          onPress={() => {
            note('ambiguous fix inside radius');
            const p = destinationPoint(alarm.place.coordinate, 90, alarm.settings.radiusM * 0.5);
            void engine.handleLocationFixes([{ ...p, accuracyM: 1500, speedMps: null, timestamp: Date.now() }]);
          }}
        />
      </Section>

      <Section title="Log">
        {log.length === 0 ? (
          <Text color="textMuted">Events will appear here.</Text>
        ) : (
          log.map((l, i) => (
            <Text key={i} variant="caption" color="textMuted">
              {l}
            </Text>
          ))
        )}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: spacing.sm } });
