import { describe, expect, it } from 'vitest';
import {
  GOAL,
  Hockey,
  LENGTH,
  MALLET,
  PUCK,
  TO_WIN,
  turned,
  WIDTH,
  type GameEvent,
  type GameMessage,
} from '../src/hockey.js';

const FRAME = 1 / 60;

/** Two devices, with every message on the way for `delay` frames. */
function table(delay = 1) {
  const events: [GameEvent[], GameEvent[]] = [[], []];
  const mail: { to: 0 | 1; due: number; message: GameMessage }[] = [];
  let frame = 0;
  const make = (side: 0 | 1): Hockey =>
    new Hockey({
      first: side === 0,
      delaySeconds: delay * FRAME,
      send: (message) =>
        mail.push({
          to: side === 0 ? 1 : 0,
          due: frame + delay,
          message: structuredClone(message),
        }),
      onEvent: (event) => events[side].push(event),
    });
  const players: [Hockey, Hockey] = [make(0), make(1)];
  const run = (
    seconds: number,
    each: (players: [Hockey, Hockey]) => void = () => undefined,
  ): void => {
    for (let n = 0; n < seconds / FRAME; n += 1) {
      frame += 1;
      while (mail[0] && mail[0].due <= frame) {
        const { to, message } = mail.shift() as (typeof mail)[number];
        players[to].receive(message);
      }
      each(players);
      for (const player of players) player.advance(FRAME);
      // While the word is on its way nobody has the puck, but never do both.
      expect(players[0].has && players[1].has).toBe(false);
    }
  };
  const begin = (): void => {
    players[0].start();
    run(0.1);
    for (const player of players) player.go();
  };
  return { players, events, run, begin };
}

describe('air hockey on two devices', () => {
  it('starts on both when one starts, or both at once', () => {
    const { players, run } = table();
    players[0].start();
    players[1].start();
    run(0.1);
    expect(players.map(({ round }) => round)).toEqual([1, 1]);
    expect(players.map(({ has }) => has)).toEqual([true, false]);
  });

  it('hands the puck over at the centre line, seen from the other end', () => {
    const { players, events, run, begin } = table();
    begin();
    const [a, b] = players;
    Object.assign(a.puck, { x: 30, y: 20, vx: 20, vy: -100 });
    run(0.5);
    expect([a.has, b.has]).toEqual([false, true]);
    expect(b.puck.vy).toBeGreaterThan(80);
    expect(b.puck.vx).toBeLessThan(0);
    // It went on from the same place on the line, 30 plus the way made to the side.
    expect(b.puck.x).toBeGreaterThan(WIDTH - 30 - 20);
    expect(b.puck.x).toBeLessThan(WIDTH - 30);
    // Both know where it is.
    expect(turned(a.puck).x).toBeCloseTo(b.puck.x, 0);
    expect(
      events.map((list) => list.filter((event) => event === 'pass').length),
    ).toEqual([1, 1]);
  });

  it('counts a goal on both and serves to the one who let it in', () => {
    const { players, events, run, begin } = table();
    begin();
    const [a, b] = players;
    b.moveTo(MALLET, LENGTH / 2);
    Object.assign(a.puck, { x: WIDTH / 2, y: 20, vx: 0, vy: -250 });
    run(1.5);
    expect([a.mine, a.theirs, b.mine, b.theirs]).toEqual([1, 0, 0, 1]);
    expect([a.has, b.has]).toEqual([false, true]);
    expect([events[0].at(-1), events[1].at(-1)]).toEqual([
      'won-point',
      'lost-point',
    ]);
  });

  it('bounces off the end of the table beside the goal', () => {
    const { players, run, begin } = table();
    begin();
    const [a] = players;
    a.moveTo(WIDTH - MALLET, MALLET);
    Object.assign(a.puck, {
      x: (WIDTH - GOAL) / 2 - PUCK,
      y: LENGTH - 30,
      vx: 0,
      vy: 150,
    });
    run(0.4);
    expect(a.theirs).toBe(0);
    expect(a.puck.vy).toBeLessThan(0);
  });

  it('ends at the last point and starts anew with the other one', () => {
    const { players, run, begin } = table();
    begin();
    const [a, b] = players;
    b.moveTo(MALLET, MALLET);
    run(0.5);
    for (let n = 0; n < TO_WIN; n += 1) {
      a.has = false;
      b.has = true;
      Object.assign(b.puck, { x: WIDTH / 2, y: LENGTH - 5, vx: 0, vy: 200 });
      run(0.3);
    }
    expect([a.mine, b.theirs, a.over, b.over]).toEqual([
      TO_WIN,
      TO_WIN,
      true,
      true,
    ]);
    b.start();
    run(0.1);
    expect(
      players.map(({ mine, theirs, round, has }) => [mine, theirs, round, has]),
    ).toEqual([
      [0, 0, 2, false],
      [0, 0, 2, true],
    ]);
  });

  it('frees a puck from a corner', () => {
    const { players, run, begin } = table();
    begin();
    const [a] = players;
    a.moveTo(WIDTH / 2, LENGTH * 0.8);
    Object.assign(a.puck, { x: PUCK, y: LENGTH - PUCK, vx: 0, vy: 0 });
    run(4);
    expect(a.puck.x).toBeGreaterThan(PUCK * 2);
  });

  it('keeps going for minutes of play, with the puck on the table and the score the same on both', () => {
    let seed = 7;
    const random = (): number =>
      (seed = (seed * 16807) % 2147483647) / 2147483647;
    const { players, events, run, begin } = table(3);
    begin();
    for (let turn = 0; turn < 200; turn += 1) {
      const aims = [random(), random(), random(), random()];
      run(0.5, (both) => {
        both.forEach((player, side) => {
          const { puck, has } = player;
          // Behind the puck and through it, or anywhere at all.
          if (has && (aims[side] ?? 0) > 0.3)
            player.moveTo(
              puck.x + ((aims[side + 2] ?? 0) - 0.5) * 8,
              puck.y + (turn % 2 ? 14 : 0),
            );
          else
            player.moveTo(
              (aims[side] ?? 0) * WIDTH,
              (aims[side + 2] ?? 0) * LENGTH,
            );
          if (!has) return;
          expect(puck.x).toBeGreaterThanOrEqual(PUCK - 0.01);
          expect(puck.x).toBeLessThanOrEqual(WIDTH - PUCK + 0.01);
          expect(Number.isFinite(puck.y) && puck.y <= LENGTH + PUCK).toBe(true);
        });
      });
      for (const player of players) if (player.over) player.start();
      run(0.1);
      for (const player of players) player.go();
    }
    const [a, b] = players;
    expect([a.mine, a.theirs, a.round]).toEqual([b.theirs, b.mine, b.round]);
    expect(
      events[0].filter((event) => event === 'pass').length,
    ).toBeGreaterThan(20);
    expect(a.round).toBeGreaterThan(1);
  });
});
