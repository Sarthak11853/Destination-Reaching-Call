/**
 * Synthesises the bundled alarm tones as small 16 kHz mono 16-bit PCM WAV files.
 * Generated (not downloaded) so the app ships no third-party audio and no licence
 * questions arise. Re-run with `node scripts/generate-sounds.mjs` after editing.
 *
 * Size budget: ~5 s per tone ≈ 160 KB each. WAV/PCM is used because it is the one
 * format both Android notification channels and iOS notification sounds accept.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SAMPLE_RATE = 16000;
const OUT_DIR = join(import.meta.dirname, '..', 'assets', 'sounds');

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), i * 2));
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

/** Renders `seconds` of audio from a sample function f(t) -> [-1, 1]. */
function render(seconds, f) {
  const n = Math.floor(seconds * SAMPLE_RATE);
  return Array.from({ length: n }, (_, i) => f(i / SAMPLE_RATE));
}

/** Short attack/release envelope to avoid clicks. */
const envelope = (t, len, attack = 0.01, release = 0.03) =>
  t < 0 || t > len ? 0 : Math.min(1, t / attack, (len - t) / release);

const tone = (freq, t) => Math.sin(2 * Math.PI * freq * t);

// Beacon: alternating two-tone beeps, the default "wake up" tone.
const beacon = render(5, (t) => {
  const period = 0.5;
  const k = Math.floor(t / period);
  const local = t - k * period;
  const freq = k % 2 === 0 ? 880 : 1320;
  return 0.8 * envelope(local, 0.32) * (0.8 * tone(freq, t) + 0.2 * tone(freq * 2, t));
});

// Chime: soft decaying bell chord, used for early warnings and gentle alarms.
const chime = render(5, (t) => {
  const period = 1.25;
  const local = t % period;
  const decay = Math.exp(-local * 3.2) * envelope(local, period, 0.005, 0.05);
  return 0.7 * decay * (0.5 * tone(659.25, t) + 0.3 * tone(987.77, t) + 0.2 * tone(1318.5, t));
});

// Pulse: rapid urgent triplets for heavy sleepers.
const pulse = render(5, (t) => {
  const period = 0.9;
  const local = t % period;
  const beep = Math.floor(local / 0.15);
  if (beep > 2) return 0;
  const inBeep = local - beep * 0.15;
  // Soft-clipped square-ish wave: harsher and more penetrating than a sine.
  return 0.75 * envelope(inBeep, 0.1, 0.004, 0.01) * Math.tanh(3 * tone(1000, t));
});

for (const [name, samples] of Object.entries({ beacon, chime, pulse })) {
  writeFileSync(join(OUT_DIR, `${name}.wav`), wav(samples));
  console.log(`wrote assets/sounds/${name}.wav`);
}
