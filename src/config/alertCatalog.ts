import type { SoundId, VibrationId } from '../domain/alarm/types';

/** Bundled tones (see scripts/generate-sounds.mjs). `file` is the native resource name. */
export const SOUNDS: Record<SoundId, { label: string; file: string; asset: number }> = {
  beacon: { label: 'Beacon', file: 'beacon.wav', asset: require('../../assets/sounds/beacon.wav') },
  chime: { label: 'Chime', file: 'chime.wav', asset: require('../../assets/sounds/chime.wav') },
  pulse: { label: 'Pulse (loud)', file: 'pulse.wav', asset: require('../../assets/sounds/pulse.wav') },
};

/**
 * Android vibration patterns: [delay, on, off, on, …] in ms. iOS ignores custom patterns
 * in notifications (system vibration) but honours them in-app approximately.
 */
export const VIBRATIONS: Record<VibrationId, { label: string; pattern: number[] | null }> = {
  standard: { label: 'Standard', pattern: [0, 500, 500, 500, 500] },
  strong: { label: 'Strong', pattern: [0, 1000, 300, 1000, 300, 1000] },
  gentle: { label: 'Gentle', pattern: [0, 200, 800, 200] },
  off: { label: 'Off', pattern: null },
};

export const EARLY_WARNING_SOUND: SoundId = 'chime';
