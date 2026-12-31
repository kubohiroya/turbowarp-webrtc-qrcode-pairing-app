import { describe, expect, it } from 'vitest';
import { Sight } from '../src/sight.js';

const watch = () => {
  const time = { now: 0 };
  const told: string[] = [];
  const sight = new Sight(
    {
      found: () => told.push(`found ${time.now}`),
      beat: () => told.push(`beat ${time.now}`),
      gone: () => told.push(`gone ${time.now}`),
    },
    () => time.now,
  );
  /** Ticks every 50 ms, and reads a code every 100 ms where there is one. */
  const pass = (ms: number, inView: boolean): void => {
    for (const end = time.now + ms; time.now < end; time.now += 50) {
      if (inView && time.now % 100 === 0) sight.seen();
      sight.tick();
    }
  };
  return { sight, told, pass };
};

describe('beats while the other code is in view', () => {
  it('beats twice a second, tells once that the code is gone, and keeps still', () => {
    const { told, pass } = watch();
    pass(1000, false);
    pass(1600, true);
    pass(3000, false);
    expect(told).toEqual([
      'found 1000',
      'beat 1000',
      'beat 1500',
      'beat 2000',
      'beat 2500',
      'gone 3350',
    ]);
  });

  it('goes on through a short gap, and starts again at once after a long one', () => {
    const { told, pass } = watch();
    pass(400, true);
    pass(500, false);
    pass(300, true);
    expect(told).toEqual(['found 0', 'beat 0', 'beat 900']);
    pass(2000, false);
    pass(100, true);
    expect(told.slice(3)).toEqual(['gone 1950', 'found 3200', 'beat 3200']);
  });

  it('leaves room for the longer vibration of a whole message', () => {
    const { sight, told, pass } = watch();
    pass(100, true);
    sight.rest(true);
    pass(1200, true);
    expect(told).toEqual(['found 0', 'beat 0', 'beat 1100']);
  });
});
