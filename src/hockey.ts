/**
 * Air hockey on a table that lies half on this device and half on the other one.
 *
 * Each device knows its own half: x from 0 to 100, y from 0 at the centre line, the upper edge of the
 * screen, to `LENGTH` at its own goal. The device that has the puck on its half moves it, so a hit
 * never waits for the network. The puck is handed over as it crosses the centre line.
 */
export const WIDTH = 100;
export const LENGTH = 150;
export const PUCK = 5.5;
export const MALLET = 9;
export const GOAL = 38;
export const TO_WIN = 5;

/** Units per second. Fast enough to be exciting, slow enough to be seen on the way. */
export const MAX_SPEED = 330;
export const MALLET_SPEED = 1400;
/** Share of the speed that is left after one second on the cushion of air. */
export const GLIDE = 0.8;
export const BOUNCE = 0.92;
export const STEP = 1 / 240;
/** A slow puck that nobody can get at is blown back to the middle of the half after this long. */
export const STUCK_SECONDS = 2.5;
export const SLOW = 12;

export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export type GameMessage =
  /** Round `round` starts on both. */
  | { g: 'start'; round: number }
  /** Where the puck is on the half of the sender, who keeps it. */
  | { g: 'at'; puck: Body }
  /** The puck crossed the line, in the measure of the sender. From here on the receiver moves it. */
  | { g: 'pass'; puck: Body }
  /** The sender let one in, its `against`-th of this round, and has the puck again. */
  | { g: 'goal'; against: number }
  | { g: 'bye' };

export type GameEvent =
  'hit' | 'wall' | 'pass' | 'won-point' | 'lost-point' | 'started';

/** The same point seen from the other end of the table. */
export const turned = ({ x, y, vx, vy }: Body): Body => ({
  x: WIDTH - x,
  y: 0 - y,
  vx: 0 - vx,
  vy: 0 - vy,
});

const limit = (value: number, least: number, most: number): number =>
  Math.min(most, Math.max(least, value));
const speedOf = ({ vx, vy }: Body): number => Math.hypot(vx, vy);

export interface HockeyOptions {
  /** Whether this device has the puck in the first round. The other one says the opposite. */
  readonly first: boolean;
  /** How long a message is on the way. */
  readonly delaySeconds: number;
  send(message: GameMessage): void;
  /** `strength` is between 0 and 1. */
  onEvent(event: GameEvent, strength: number): void;
}

export class Hockey {
  public round = 0;
  public mine = 0;
  public theirs = 0;
  /** Whether the puck is moved here. */
  public has = false;
  public running = false;
  public readonly puck: Body = { x: WIDTH / 2, y: LENGTH / 2, vx: 0, vy: 0 };
  public readonly mallet: Body = {
    x: WIDTH / 2,
    y: LENGTH * 0.8,
    vx: 0,
    vy: 0,
  };
  private target = { x: WIDTH / 2, y: LENGTH * 0.8 };
  private rest = 0;
  private slowFor = 0;
  private sinceSent = 0;

  private readonly options: HockeyOptions;

  public constructor(options: HockeyOptions) {
    this.options = options;
  }

  public get over(): boolean {
    return this.mine >= TO_WIN || this.theirs >= TO_WIN;
  }

  /** Either player starts a round. If both do so at once, it is the same round. */
  public start(): void {
    if (this.round > 0 && !this.over) return;
    this.options.send({ g: 'start', round: this.round + 1 });
    this.begin(this.round + 1);
  }

  /** Lets the puck go, once the players had time to get ready. */
  public go(): void {
    this.running = true;
  }

  public receive(message: GameMessage): void {
    switch (message.g) {
      case 'start':
        if (message.round > this.round) this.begin(message.round);
        return;
      case 'at':
        if (!this.has) this.put(turned(message.puck));
        return;
      case 'pass':
        this.has = true;
        this.slowFor = 0;
        this.put(turned(message.puck));
        this.options.onEvent('pass', speedOf(this.puck) / MAX_SPEED);
        return;
      case 'goal':
        this.mine = message.against;
        this.serve(false);
        this.options.onEvent('won-point', 1);
        return;
      case 'bye':
        this.running = false;
    }
  }

  /** Where the finger or the mouse is. The mallet stays on this half. */
  public moveTo(x: number, y: number): void {
    this.target = {
      x: limit(x, MALLET, WIDTH - MALLET),
      y: limit(y, MALLET, LENGTH - MALLET),
    };
  }

  /** Moves everything on by `seconds`. */
  public advance(seconds: number): void {
    this.rest += seconds;
    while (this.rest >= STEP) {
      this.rest -= STEP;
      this.moveMallet();
      if (!this.running || this.over) continue;
      if (this.has) this.movePuck();
      else {
        // On the other half it is only drawn, and goes on as last heard of.
        this.puck.x = limit(
          this.puck.x + this.puck.vx * STEP,
          PUCK,
          WIDTH - PUCK,
        );
        // It is not here before the other device says so.
        this.puck.y = Math.min(0, this.puck.y + this.puck.vy * STEP);
      }
    }
    if (!this.has || !this.running || this.over) return;
    this.sinceSent += seconds;
    if (this.sinceSent < 0.04) return;
    this.sinceSent = 0;
    this.options.send({ g: 'at', puck: { ...this.puck } });
  }

  private begin(round: number): void {
    this.round = round;
    this.mine = 0;
    this.theirs = 0;
    this.running = false;
    this.serve(this.options.first === (round % 2 === 1));
    this.options.onEvent('started', 1);
  }

  /** Puts the puck in front of the player who has it. */
  private serve(here: boolean): void {
    this.has = here;
    this.slowFor = 0;
    Object.assign(this.puck, {
      x: WIDTH / 2,
      y: here ? LENGTH * 0.45 : -LENGTH * 0.45,
      vx: 0,
      vy: 0,
    });
  }

  /** Takes over a puck that was heard of, and makes up for the time the message took. */
  private put(puck: Body): void {
    const { delaySeconds } = this.options;
    Object.assign(this.puck, puck, {
      x: limit(puck.x + puck.vx * delaySeconds, PUCK, WIDTH - PUCK),
      y: puck.y + puck.vy * delaySeconds,
    });
  }

  private moveMallet(): void {
    const { mallet, target } = this;
    const dx = target.x - mallet.x;
    const dy = target.y - mallet.y;
    const way = Math.hypot(dx, dy);
    const share = way > MALLET_SPEED * STEP ? (MALLET_SPEED * STEP) / way : 1;
    // Fingers are reported less often than the table is computed. Closing in on them keeps the speed even.
    const eased = share * 0.35;
    mallet.vx = (dx * eased) / STEP;
    mallet.vy = (dy * eased) / STEP;
    mallet.x += dx * eased;
    mallet.y += dy * eased;
  }

  private movePuck(): void {
    const { puck } = this;
    puck.x += puck.vx * STEP;
    puck.y += puck.vy * STEP;
    const slower = GLIDE ** STEP;
    puck.vx *= slower;
    puck.vy *= slower;
    this.meetMallet();
    this.meetWalls();
    if (puck.y < 0) {
      this.has = false;
      this.options.send({ g: 'pass', puck: { ...puck } });
      this.options.onEvent('pass', speedOf(puck) / MAX_SPEED);
      return;
    }
    if (puck.y > LENGTH + PUCK) {
      this.theirs += 1;
      this.serve(true);
      this.options.send({ g: 'goal', against: this.theirs });
      this.options.onEvent('lost-point', 1);
      return;
    }
    this.freeStuck();
  }

  private meetMallet(): void {
    const { puck, mallet } = this;
    const dx = puck.x - mallet.x;
    const dy = puck.y - mallet.y;
    const apart = Math.hypot(dx, dy);
    if (apart >= PUCK + MALLET) return;
    const nx = apart ? dx / apart : 0;
    const ny = apart ? dy / apart : -1;
    puck.x = mallet.x + nx * (PUCK + MALLET);
    puck.y = mallet.y + ny * (PUCK + MALLET);
    const closing = (puck.vx - mallet.vx) * nx + (puck.vy - mallet.vy) * ny;
    if (closing >= 0) return;
    puck.vx -= (1 + BOUNCE) * closing * nx;
    puck.vy -= (1 + BOUNCE) * closing * ny;
    const speed = speedOf(puck);
    if (speed > MAX_SPEED) {
      puck.vx *= MAX_SPEED / speed;
      puck.vy *= MAX_SPEED / speed;
    }
    if (-closing > 5)
      this.options.onEvent('hit', Math.min(1, -closing / MAX_SPEED));
  }

  private meetWalls(): void {
    const { puck } = this;
    if (puck.x < PUCK || puck.x > WIDTH - PUCK) {
      const outward = puck.x < PUCK ? puck.vx < 0 : puck.vx > 0;
      puck.x = limit(puck.x, PUCK, WIDTH - PUCK);
      if (outward) {
        if (Math.abs(puck.vx) > SLOW)
          this.options.onEvent('wall', Math.abs(puck.vx) / MAX_SPEED);
        puck.vx *= -BOUNCE;
      }
    }
    if (puck.y <= LENGTH - PUCK) return;
    const inGoal = Math.abs(puck.x - WIDTH / 2) < GOAL / 2 - PUCK / 2;
    if (inGoal) return;
    if (puck.y > LENGTH) {
      // Already between the posts.
      puck.x = limit(
        puck.x,
        (WIDTH - GOAL) / 2 + PUCK / 2,
        (WIDTH + GOAL) / 2 - PUCK / 2,
      );
      return;
    }
    puck.y = LENGTH - PUCK;
    if (puck.vy <= 0) return;
    if (puck.vy > SLOW) this.options.onEvent('wall', puck.vy / MAX_SPEED);
    puck.vy *= -BOUNCE;
  }

  /** In a corner the mallet can only push the puck further in. */
  private freeStuck(): void {
    const { puck } = this;
    const middle =
      Math.abs(puck.x - WIDTH / 2) < WIDTH / 4 &&
      Math.abs(puck.y - LENGTH / 2) < LENGTH / 4;
    this.slowFor = speedOf(puck) < SLOW && !middle ? this.slowFor + STEP : 0;
    if (this.slowFor < STUCK_SECONDS) return;
    this.slowFor = 0;
    puck.vx = (WIDTH / 2 - puck.x) * 0.8;
    puck.vy = (LENGTH / 2 - puck.y) * 0.8;
  }
}
