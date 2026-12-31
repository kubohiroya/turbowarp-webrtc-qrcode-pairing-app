// SPDX-License-Identifier: MPL-2.0
import { RATE, ROUND_SECONDS, shepardTone } from '../../src/shepard.ts';

/** Bell-like, as on the page: a tone with two weaker ones above it. */
const PARTIALS = [
  [1, 0.7],
  [2, 0.18],
  [3, 0.08],
] as const;

export interface Tone {
  readonly pitch: number;
  readonly seconds: number;
  readonly at?: number;
}

/** A WAV file with the tones, as loud as it goes without crackling. */
export function wav(tones: readonly Tone[], loudness = 0.8) {
  const length = Math.ceil(
    Math.max(...tones.map(({ at = 0, seconds }) => at + seconds)) * RATE,
  );
  const wave = new Float64Array(length);
  for (const { pitch, seconds, at = 0 } of tones) {
    const from = Math.round(at * RATE);
    for (let step = 0; step < seconds * RATE && from + step < length; step++) {
      const time = step / RATE;
      const rise = Math.min(1, time / 0.006);
      for (const [multiple, share] of PARTIALS)
        wave[from + step] =
          (wave[from + step] ?? 0) +
          Math.sin(2 * Math.PI * pitch * multiple * time) *
            share *
            rise *
            Math.exp((-6 * time * multiple) / seconds) *
            Math.min(1, (seconds - time) / 0.01);
    }
  }
  return fileOf(wave, loudness);
}

/** Seconds in which one round of the endless tone gives way to the next. */
const OVERLAP = 0.5;
/** One round of the tone that rises for ever, to be started again every `ROUND_SECONDS`. */
export function shepard(loudness: number) {
  const wave = Float64Array.from(
    shepardTone(ROUND_SECONDS + OVERLAP),
    (value, step) => {
      const time = step / RATE;
      return (
        value *
        Math.min(1, time / OVERLAP, (ROUND_SECONDS + OVERLAP - time) / OVERLAP)
      );
    },
  );
  return fileOf(wave, loudness);
}

function fileOf(wave: Float64Array, loudness: number) {
  const { length } = wave;
  const highest = wave.reduce((most, at) => Math.max(most, Math.abs(at)), 0);
  const file = Buffer.alloc(44 + length * 2);
  file.write('RIFF', 0);
  file.writeUInt32LE(36 + length * 2, 4);
  file.write('WAVEfmt ', 8);
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(RATE, 24);
  file.writeUInt32LE(RATE * 2, 28);
  file.writeUInt16LE(2, 32);
  file.writeUInt16LE(16, 34);
  file.write('data', 36);
  file.writeUInt32LE(length * 2, 40);
  wave.forEach((value, index) =>
    file.writeInt16LE(
      Math.round((value / highest) * loudness * 32767),
      44 + index * 2,
    ),
  );
  return { data: file, rate: RATE, sampleCount: length };
}
