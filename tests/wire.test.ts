import { describe, expect, it } from 'vitest';
import {
  createClockPing,
  parseClockProbe,
  syncChannel,
} from '@kubohiroya/turbowarp-webrtc/sync';
import { fromWords, toWords, Wire, type WireMessage } from '../src/wire.js';

const puck = { x: 12.5, y: -3, vx: 0, vy: 81.25 };

describe('what travels between two devices', () => {
  it.each<WireMessage>([
    { g: 'start', round: 2 },
    { g: 'at', puck },
    { g: 'pass', puck },
    { g: 'goal', against: 3 },
    { g: 'bye' },
    { g: 'ready' },
    { g: 'chime' },
  ])('carries $g both ways', (message) =>
    expect(fromWords(toWords(message))).toEqual(message),
  );

  it('is in words that blocks can take apart', () => {
    expect(toWords({ g: 'pass', puck })).toBe('|pass|12.5|-3|0|81.25|');
    expect(toWords({ g: 'start', round: 1 })).toBe('|start|1|');
    // The blocks leave out nothing, even what has no value.
    expect(fromWords('|start|1||||')).toEqual({ g: 'start', round: 1 });
  });

  it.each([undefined, 1, '', '|at|1|2|', '|start||', '|other|1|2|3|4|'])(
    'ignores %s',
    (text) => expect(fromWords(text)).toBeUndefined(),
  );

  it('comes in the envelope of the WebRTC blocks, and nothing else is taken', () => {
    const sent: string[] = [];
    const heard: WireMessage[] = [];
    const wire = new Wire({
      send: (text) => sent.push(text),
      onMessage: (message) => heard.push(message),
    });
    wire.say({ g: 'bye' });
    expect(JSON.parse(sent[0] ?? '')).toMatchObject({
      version: 1,
      type: 'hockey',
      channel: 'hockey',
      payload: '|bye|',
    });
    for (const text of ['', 'no', 'null', '{"t":"game"}', sent[0] ?? ''])
      wire.receive(text);
    expect(heard).toEqual([{ g: 'bye' }]);
  });

  it('answers the clock, and asks it for the round trips', async () => {
    const sent: string[] = [];
    const later = (wire: () => Wire, text: string): void =>
      void Promise.resolve().then(() => wire().receive(text));
    const other: Wire = new Wire({
      send: (text) => later(() => one, text),
      onMessage: () => undefined,
    });
    const one: Wire = new Wire({
      send: (text) => {
        sent.push(text);
        later(() => other, text);
      },
      onMessage: () => undefined,
    });
    expect(await one.roundTrips(3)).toHaveLength(3);
    sent.length = 0;
    one.receive(
      JSON.stringify({
        version: 1,
        type: 'twmp/clock-probe',
        channel: syncChannel,
        payload: createClockPing(7, 1000),
      }),
    );
    const { channel, payload } = JSON.parse(sent[0] ?? '{}') as {
      channel?: string;
      payload?: unknown;
    };
    expect(channel).toBe(syncChannel);
    expect(parseClockProbe(payload)).toMatchObject({
      kind: 'pong',
      sequence: 7,
      t0Us: 1000,
    });
  });
});
