import { type AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { Vibration } from 'react-native';
import { SOUNDS, VIBRATIONS } from '../../config/alertCatalog';
import type { SoundId, VibrationId } from '../../domain/alarm/types';

/**
 * In-app alarm playback (Alarm screen and "Test alarm"). Loops until stopped.
 * Only one sound plays at a time; starting a new one stops the previous.
 * Background alerting is done by notifications, not by this player.
 */
let player: AudioPlayer | null = null;
let stopTimer: ReturnType<typeof setTimeout> | null = null;

export async function startAlarmPlayback(sound: SoundId, vibration: VibrationId, opts: { durationMs?: number } = {}) {
  stopAlarmPlayback();
  // An alarm the user is looking at should be audible even with the ringer switch off.
  await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false, interruptionMode: 'doNotMix' }).catch(() => undefined);
  player = createAudioPlayer(SOUNDS[sound].asset);
  player.loop = true;
  player.volume = 1;
  player.play();
  const pattern = VIBRATIONS[vibration].pattern;
  if (pattern) Vibration.vibrate(pattern, true);
  if (opts.durationMs) stopTimer = setTimeout(stopAlarmPlayback, opts.durationMs);
}

export function stopAlarmPlayback() {
  if (stopTimer) clearTimeout(stopTimer);
  stopTimer = null;
  Vibration.cancel();
  if (player) {
    player.pause();
    player.remove();
    player = null;
  }
}
