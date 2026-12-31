export const RATE = 22_050;
/** In this time the tone rises by one octave, and is then where it was at the start. */
export const ROUND_SECONDS = 8;
/** From 27.5 Hz up to 7040 Hz. */
const LOWEST = 27.5;
const OCTAVES = 8;

/**
 * Shepard's tone, which seems to rise for ever: the same note in eight octaves, all rising together.
 * The highest fades out while a new one fades in at the bottom. Every value lies between -1 and 1,
 * and what follows after `ROUND_SECONDS` is the same again, so it can be played in a loop.
 */
export function shepardTone(seconds: number = ROUND_SECONDS): Float32Array {
  const wave = new Float32Array(Math.round(seconds * RATE));
  // Turns of the lowest voice when its pitch is 2 ** height times the lowest one.
  const turns = (LOWEST * ROUND_SECONDS) / Math.LN2;
  let highest = 0;
  for (let step = 0; step < wave.length; step += 1) {
    const risen = (step / RATE / ROUND_SECONDS) % 1;
    let value = 0;
    for (let octave = 0; octave < OCTAVES; octave += 1) {
      const height = octave + risen;
      value +=
        Math.sin((Math.PI * height) / OCTAVES) ** 4 *
        Math.sin(2 * Math.PI * turns * 2 ** height);
    }
    wave[step] = value;
    highest = Math.max(highest, Math.abs(value));
  }
  return wave.map((value) => value / highest);
}
