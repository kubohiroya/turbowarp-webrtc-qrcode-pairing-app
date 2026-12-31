import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCheckedPeer } from '../src/checked-peer.js';
import type { PeerEvents } from '../src/peer.js';
import { CHORD_PATIENCE_MS } from '../src/protocol.js';
import type { CheckRecord, Role } from '../src/record.js';

const said: string[] = [];
vi.mock('../src/peer.js', () => ({
  CheckPeer: class {
    public readonly events: PeerEvents;
    public constructor(_ice: string, events: PeerEvents) {
      this.events = events;
    }
    public measure = () => Promise.resolve({ rttMedian: 20, rttMax: 30 });
    public selectedPair = () => Promise.resolve(undefined);
    public say = ({ g }: { g: string }) => said.push(g);
  },
}));

const connect = async (role: Role, current = () => true) => {
  const onChime = vi.fn();
  const onMeasured = vi.fn();
  const peer = createCheckedPeer({
    record: { role, ice: 'lan', times: {} } as unknown as CheckRecord,
    elapsed: () => 1,
    current,
    onOpen: () => undefined,
    onMeasured,
    onChime,
    onGame: () => undefined,
    onGone: () => undefined,
    onUpdate: () => undefined,
    onFail: (error) => {
      throw error;
    },
  });
  const { events } = peer as unknown as { events: PeerEvents };
  events.onOpen();
  await vi.advanceTimersByTimeAsync(0);
  return { events, onChime, onMeasured };
};

describe('the chord of two devices', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    said.length = 0;
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('begins once the other device is ready, however long it takes to notice the connection', async () => {
    const { events, onChime, onMeasured } = await connect('show');
    await vi.advanceTimersByTimeAsync(1200);
    expect(said).toEqual([]);
    expect(onChime).not.toHaveBeenCalled();
    events.onReady();
    await vi.advanceTimersByTimeAsync(0);
    expect(said).toEqual(['chime']);
    expect(onChime).toHaveBeenCalledExactlyOnceWith(10);
    expect(onMeasured).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(CHORD_PATIENCE_MS);
    expect(said).toEqual(['chime']);
  });

  it('does not wait for ever', async () => {
    const { onChime } = await connect('show');
    await vi.advanceTimersByTimeAsync(CHORD_PATIENCE_MS);
    expect(said).toEqual(['chime']);
    expect(onChime).toHaveBeenCalledOnce();
  });

  it('is not begun after the attempt is over', async () => {
    let going = true;
    const { onChime } = await connect('show', () => going);
    going = false;
    await vi.advanceTimersByTimeAsync(CHORD_PATIENCE_MS);
    expect(said).toEqual([]);
    expect(onChime).not.toHaveBeenCalled();
  });

  it('is announced by the device that read first, which plays on the word of the other', async () => {
    const { events, onChime } = await connect('read');
    expect(said).toEqual(['ready']);
    expect(onChime).not.toHaveBeenCalled();
    events.onChime();
    expect(onChime).toHaveBeenCalledExactlyOnceWith(0);
  });
});
