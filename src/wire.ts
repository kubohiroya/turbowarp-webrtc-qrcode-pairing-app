import {
  clockProbeSchema,
  createClockPing,
  createClockPong,
  nowMicroseconds,
  parseClockProbe,
  syncChannel,
} from '@kubohiroya/turbowarp-webrtc/sync';
import type { Body, GameMessage } from './hockey.js';
import { CHIME, GAME, READY } from './protocol.js';

/** The one channel that the WebRTC blocks accept. */
export const CHANNEL = 'tm-events';

/** Every message travels in an envelope, as the WebRTC blocks send and expect it. */
interface Envelope {
  readonly version: 1;
  readonly type: string;
  readonly channel: string;
  readonly payload: unknown;
}

function parseEnvelope(text: string): Envelope | undefined {
  try {
    const value = (JSON.parse(text) ?? {}) as Partial<Envelope>;
    return value.version === 1 &&
      typeof value.type === 'string' &&
      typeof value.channel === 'string'
      ? (value as Envelope)
      : undefined;
  } catch {
    return undefined;
  }
}

export type WireMessage =
  GameMessage | { g: typeof CHIME } | { g: typeof READY };

const words = (kind: string, ...values: number[]): string =>
  `|${[kind, ...values].join('|')}|`;
const numbers = ({ x, y, vx, vy }: Body): [number, number, number, number] => [
  x,
  y,
  vx,
  vy,
];

/** A message in words that blocks can take apart: `|pass|12.5|-3|0|81.25|`. */
export function toWords(message: WireMessage): string {
  switch (message.g) {
    case 'start':
      return words('start', message.round);
    case 'at':
    case 'pass':
      return words(message.g, ...numbers(message.puck));
    case 'goal':
      return words('goal', message.against);
    default:
      return words(message.g);
  }
}

export function fromWords(text: unknown): WireMessage | undefined {
  if (typeof text !== 'string') return undefined;
  const [, kind, ...rest] = text.split('|');
  if (kind === 'bye' || kind === CHIME || kind === READY) return { g: kind };
  const [a = NaN, b = NaN, c = NaN, d = NaN] = rest.map((word) =>
    word === '' ? NaN : Number(word),
  );
  if (!Number.isFinite(a)) return undefined;
  if (kind === 'start') return { g: 'start', round: a };
  if (kind === 'goal') return { g: 'goal', against: a };
  if ((kind === 'at' || kind === 'pass') && [b, c, d].every(Number.isFinite))
    return { g: kind, puck: { x: a, y: b, vx: c, vy: d } };
  return undefined;
}

export interface WireOptions {
  send(text: string): void;
  onMessage(message: WireMessage): void;
}

/** Speaks and understands what travels over the data channel. */
export class Wire {
  private sequence = 0;
  private readonly waiting = new Map<number, () => void>();
  private readonly options: WireOptions;

  public constructor(options: WireOptions) {
    this.options = options;
  }

  public say(message: WireMessage): void {
    this.post(GAME, GAME, toWords(message));
  }

  public receive(text: string): void {
    const envelope = parseEnvelope(text);
    if (!envelope) return;
    const { type, channel, payload } = envelope;
    if (channel === GAME && type === GAME) {
      const message = fromWords(payload);
      if (message) this.options.onMessage(message);
      return;
    }
    if (channel !== syncChannel || type !== clockProbeSchema) return;
    const probe = parseClockProbe(payload);
    if (probe?.kind === 'ping') {
      const now = nowMicroseconds();
      this.post(
        clockProbeSchema,
        syncChannel,
        createClockPong(probe, now, now),
      );
    } else if (probe) {
      this.waiting.get(probe.sequence)?.();
      this.waiting.delete(probe.sequence);
    }
  }

  /** Round trips in milliseconds, with the question the blocks use for setting their clocks. */
  public async roundTrips(count: number): Promise<number[]> {
    const trips: number[] = [];
    for (let turn = 0; turn < count; turn += 1) {
      const sequence = ++this.sequence;
      const start = performance.now();
      const answered = new Promise<void>((resolve) =>
        this.waiting.set(sequence, resolve),
      );
      this.post(
        clockProbeSchema,
        syncChannel,
        createClockPing(sequence, nowMicroseconds()),
      );
      await answered;
      trips.push(performance.now() - start);
    }
    return trips;
  }

  private post(type: string, channel: string, payload: unknown): void {
    this.options.send(
      JSON.stringify({
        version: 1,
        id: crypto.randomUUID(),
        seq: 0,
        from: 'page',
        channel,
        type,
        payload,
        timestamp: Date.now(),
      }),
    );
  }
}
