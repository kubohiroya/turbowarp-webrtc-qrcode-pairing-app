import type { Chime } from './chime.js';
import type { GameMessage } from './hockey.js';
import { openHockey, type HockeyView } from './hockey-view.js';
import type { CheckPeer } from './peer.js';
import type { CheckRecord } from './record.js';

/** Long enough for the last word to leave before the connection is closed. */
const GOODBYE_MS = 200;

/** What the two devices do once they are connected. One device may be there a moment before the other. */
export class Together {
  private view: HockeyView | undefined;
  private early: GameMessage[] = [];
  private gone = false;

  public open(
    peer: CheckPeer,
    record: CheckRecord,
    chime: Chime,
    onLeave: () => void,
  ): void {
    this.view = openHockey({
      first: record.role === 'show',
      delayMs: (record.sent?.rttMedian ?? 0) / 2,
      chime,
      send: (message) => peer.play(message),
      onLeave: () => {
        this.close();
        setTimeout(onLeave, GOODBYE_MS);
      },
    });
    for (const message of this.early) this.view.receive(message);
    if (this.gone) this.view.lost();
  }

  public receive(message: GameMessage): void {
    if (this.view) this.view.receive(message);
    else this.early.push(message);
  }

  public lost(): void {
    this.gone = true;
    this.view?.lost();
  }

  public close(): void {
    this.view?.close();
    this.view = undefined;
    this.early = [];
    this.gone = false;
  }
}
