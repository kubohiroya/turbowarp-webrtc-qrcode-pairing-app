/** One beat for as long as the camera has a code of the other device in view. */
export const BEAT_MS = 500;
/** Longer than a code takes to change, and than the odd picture without a readable one. */
export const GONE_MS = 800;
/** Devices that see each other for this long start, or go on, without being told to. */
export const START_MS = 1000;
/** A whole message has a longer vibration of its own, which a beat would cut off. */
const REST_MS = 1000;

export interface SightEvents {
  found(): void;
  beat(): void;
  gone(): void;
}

/**
 * Tells the hands and the ears what the eyes cannot see while the screens face each other: a beat every half
 * second while the other code is in view, and once more, differently, when it is lost.
 */
export class Sight {
  private seenAt = Number.NEGATIVE_INFINITY;
  private nextBeat = 0;
  private inView = false;

  private readonly on: SightEvents;
  private readonly now: () => number;

  public constructor(
    on: SightEvents,
    now: () => number = () => performance.now(),
  ) {
    this.on = on;
    this.now = now;
  }

  /** The camera read a code of the other device. Only this makes a beat, so none comes after the last code. */
  public seen(): void {
    const now = this.now();
    this.seenAt = now;
    if (!this.inView) {
      this.inView = true;
      this.on.found();
    }
    if (now < this.nextBeat) return;
    // The camera is not read all the time. A beat that waited for it does not hold up the next ones.
    const late = now - this.nextBeat;
    this.nextBeat = now + BEAT_MS - (late < BEAT_MS / 2 ? late : 0);
    this.on.beat();
  }

  /** Something else was just told to the hands. */
  public rest(long: boolean): void {
    this.nextBeat = this.now() + (long ? REST_MS : BEAT_MS);
  }

  /** To be called often, to notice that no code comes any more. */
  public tick(): void {
    if (!this.inView || this.now() - this.seenAt <= GONE_MS) return;
    this.inView = false;
    this.nextBeat = 0;
    this.on.gone();
  }
}
