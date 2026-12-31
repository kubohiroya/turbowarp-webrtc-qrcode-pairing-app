import { describe, expect, it } from 'vitest';
import { RATE, ROUND_SECONDS, shepardTone } from '../src/shepard.js';

/** How much of a pitch there is around a moment. */
const share = (wave: Float32Array, pitch: number, at: number): number => {
  let [real, imaginary] = [0, 0];
  const width = 0.05 * RATE;
  for (let step = 0; step < width; step += 1) {
    const value = wave[Math.round(at * RATE) + step] ?? 0;
    const angle = (2 * Math.PI * pitch * step) / RATE;
    real += value * Math.cos(angle);
    imaginary += value * Math.sin(angle);
  }
  return Math.hypot(real, imaginary) / width;
};

describe('a tone that rises for ever', () => {
  const wave = shepardTone(ROUND_SECONDS + 1);

  it('goes on after one round without a jump', () => {
    const round = ROUND_SECONDS * RATE;
    for (let step = 0; step < RATE; step += 7)
      expect(wave[round + step]).toBeCloseTo(wave[step] ?? 0, 3);
    let widest = 0;
    for (let step = 1; step < wave.length; step += 1)
      widest = Math.max(
        widest,
        Math.abs((wave[step] ?? 0) - (wave[step - 1] ?? 0)),
      );
    const seam = Math.abs((wave[round] ?? 0) - (wave[round - 1] ?? 0));
    expect(seam).toBeLessThanOrEqual(widest);
    expect(widest).toBeLessThan(0.5);
  });

  it('rises by half an octave in half a round, and keeps within bounds', () => {
    expect(share(wave, 440, 0)).toBeGreaterThan(5 * share(wave, 622, 0));
    const half = ROUND_SECONDS / 2;
    expect(share(wave, 622, half)).toBeGreaterThan(5 * share(wave, 440, half));
    expect(Math.max(...wave.subarray(0, 60_000))).toBeLessThanOrEqual(1);
  });
});
