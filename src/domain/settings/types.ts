import type { UnitSystem } from '../geo/format';
import type { SoundId, TravelMode, VibrationId } from '../alarm/types';

export type ThemePreference = 'system' | 'light' | 'dark';

/** App-wide defaults. Each new alarm copies these; editing them never changes existing alarms. */
export interface Preferences {
  defaultRadiusM: number;
  defaultTravelMode: TravelMode;
  /** "Wake me about N minutes before arrival" — feeds the smart radius. */
  warningMinutes: number;
  earlyWarningEnabled: boolean;
  /** Early warning rings this many minutes before the main alarm. */
  earlyWarningMinutes: number;
  sound: SoundId;
  vibration: VibrationId;
  sleepMode: boolean;
  signalLossWarnings: boolean;
  /**
   * Android: keep the location service running for the whole journey, started when the
   * alarm is set. Android forbids starting it later from the background, so this is
   * what makes offline tracking and the approach phase dependable.
   */
  continuousTracking: boolean;
  theme: ThemePreference;
  units: UnitSystem;
  onboardingComplete: boolean;
}

export const DEFAULT_PREFERENCES: Preferences = {
  defaultRadiusM: 1_000,
  defaultTravelMode: 'train',
  warningMinutes: 3,
  earlyWarningEnabled: false,
  earlyWarningMinutes: 5,
  sound: 'beacon',
  vibration: 'standard',
  sleepMode: true,
  signalLossWarnings: true,
  continuousTracking: true,
  theme: 'system',
  units: 'metric',
  onboardingComplete: false,
};
