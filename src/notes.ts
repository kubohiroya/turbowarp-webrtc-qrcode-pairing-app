import type { Role } from './record.js';

/** Do, mi, so, do, and on upwards for longer messages. High enough for a phone's speaker. */
const STEPS = [523.25, 659.26, 783.99, 1046.5, 1318.51, 1567.98, 2093] as const;
export interface Note {
  readonly pitch: number;
  /** Seconds from the start of the sound. */
  readonly at: number;
  readonly seconds: number;
  /** Compared with a note that shares the device with three others. */
  readonly loudness?: number;
}

const chord = (voices: number, seconds: number): Note[] =>
  STEPS.slice(0, voices).map((pitch) => ({ pitch, at: 0, seconds }));

/**
 * When they are connected, the two devices play one chord together, at the same moment:
 * mi and the upper do on the one that showed its code first, do and so on the other.
 */
export const connectedNotes = (role: Role): Note[] =>
  chord(4, 2.4)
    .filter((_, voice) => voice % 2 === (role === 'show' ? 1 : 0))
    // Two voices leave room for more, up to where a speaker would start to crackle.
    .map((note) => ({ ...note, loudness: 1.8 }));

/** One step up for every code read. The last one gathers the steps before it into a chord of three or four voices. */
export function readingNotes(received: number, whole: boolean): Note[] {
  if (whole) return chord(Math.min(4, Math.max(3, received - 1)), 1.2);
  return [
    {
      pitch: STEPS[Math.min(received, STEPS.length) - 1] ?? STEPS[0],
      at: 0,
      seconds: 0.7,
    },
  ];
}
