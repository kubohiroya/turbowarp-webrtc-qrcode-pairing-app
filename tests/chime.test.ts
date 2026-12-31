import { afterEach, expect, it, vi } from 'vitest';
import { Chime } from '../src/chime.js';

afterEach(() => vi.unstubAllGlobals());

it('stays silent on a muted device, where the browser lets a page choose', () => {
  const audioSession = { type: 'auto' };
  vi.stubGlobal('navigator', { audioSession });
  vi.stubGlobal(
    'AudioContext',
    class {
      public state = 'running';
    },
  );
  new Chime().unlock();
  expect(audioSession.type).toBe('ambient');
});
