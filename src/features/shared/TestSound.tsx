import { useEffect, useState } from 'react';
import type { SoundId, VibrationId } from '../../domain/alarm/types';
import { startAlarmPlayback, stopAlarmPlayback } from '../../services/alerts/alarmPlayer';
import { ListItem } from '../../ui/components';

const PREVIEW_MS = 4_000;

/** Lets the user hear exactly what will wake them, before travelling. */
export function TestSoundItem({ sound, vibration }: { sound: SoundId; vibration: VibrationId }) {
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setPlaying(false), PREVIEW_MS);
    return () => clearTimeout(t);
  }, [playing]);
  useEffect(() => () => stopAlarmPlayback(), []);
  return (
    <ListItem
      icon={playing ? 'stop-circle-outline' : 'play-circle-outline'}
      iconColor="accent"
      title={playing ? 'Stop' : 'Play test sound'}
      subtitle={playing ? undefined : 'Check it’s loud enough to wake you'}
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
