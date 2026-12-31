import type { Role } from './record.js';
import { RATE, shepardTone } from './shepard.js';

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

/** Long enough for the word to reach the other device, too short to be felt as a delay. */
export const LEAD_MS = 300;
/** Overtone and its share of the loudness: a sine wave alone sounds like a test tone, not a bell. */
const PARTIALS = [
  [1, 0.18],
  [2, 0.045],
  [3, 0.02],
] as const;

/** Soft enough for the notes to be heard over it. */
const HUM = 0.12;

export type ChimeResult = 'rung' | 'silenced' | 'unsupported';

/** Draws the notes into the context, starting at the given time of its clock. */
export function ring(
  context: BaseAudioContext,
  output: AudioNode,
  notes: readonly Note[],
  start: number,
): void {
  for (const note of notes) {
    const at = start + note.at;
    for (const [multiple, loudness] of PARTIALS) {
      const tone = context.createOscillator();
      const level = context.createGain();
      tone.frequency.value = note.pitch * multiple;
      level.gain.setValueAtTime(0, at);
      level.gain.linearRampToValueAtTime(
        loudness * (note.loudness ?? 1),
        at + 0.008,
      );
      level.gain.exponentialRampToValueAtTime(
        0.0001,
        at + note.seconds / multiple,
      );
      tone.connect(level).connect(output);
      tone.start(at);
      tone.stop(at + note.seconds / multiple);
    }
  }
}

/**
 * Browsers keep a page silent until the user has touched it. The second device may never be touched,
 * as it opens from a QR code, but Safari and Firefox also allow sound while the camera is in use.
 */
export class Chime {
  private context: AudioContext | undefined;
  /** The sound before, which gives way to the next so that two chords do not add up to a crackle. */
  private last: GainNode | undefined;

  private humming: GainNode | undefined;

  public get ready(): boolean {
    return this.context?.state === 'running';
  }

  /** To be called on every touch, and while the camera is on. */
  public unlock(): void {
    if (typeof AudioContext === 'undefined') return;
    this.context ??= new AudioContext();
    if (!this.ready) void this.context.resume().catch(() => undefined);
  }

  public async play(notes: readonly Note[], inMs = 0): Promise<ChimeResult> {
    const due = performance.now() + inMs;
    if (typeof AudioContext === 'undefined') return 'unsupported';
    this.unlock();
    const context = this.context;
    if (!context) return 'unsupported';
    // A refused request to start stays open for ever.
    const patience = Math.max(due, performance.now() + 50);
    while (!this.ready && performance.now() < patience)
      await new Promise((resolve) => setTimeout(resolve, 10));
    if (!this.ready) return 'silenced';
    const latency = context.outputLatency || context.baseLatency || 0;
    const start =
      context.currentTime +
      Math.max(0, (due - performance.now()) / 1000 - latency);
    this.last?.gain.setTargetAtTime(0, start, 0.03);
    this.last = context.createGain();
    this.last.connect(context.destination);
    ring(context, this.last, notes, start);
    return 'rung';
  }

  /** A tone that rises for ever, for as long as it is wanted. */
  public hum(wanted: boolean): void {
    const { context } = this;
    if (!context) return;
    if (!this.humming) {
      if (!wanted) return;
      const wave = shepardTone();
      const buffer = context.createBuffer(1, wave.length, RATE);
      buffer.getChannelData(0).set(wave);
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      this.humming = context.createGain();
      this.humming.gain.value = 0;
      source.connect(this.humming).connect(context.destination);
      source.start();
    }
    this.humming.gain.setTargetAtTime(
      wanted ? HUM : 0,
      context.currentTime,
      0.06,
    );
  }
}
