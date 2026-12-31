import { decodeSignal, encodeSignal } from './signal.js';
import { median, type SpeedResult } from './record.js';
import { messages } from './i18n.js';
import { CHIME, READY } from './protocol.js';
import { CHANNEL, Wire, type WireMessage } from './wire.js';
import type { GameMessage } from './hockey.js';

const PINGS = 30;
const GATHER_TIMEOUT_MS = 5000;
/** On one network the candidates come at once, though some browsers never report the end. */
const GATHER_QUIET_MS = 500;

export interface PeerEvents {
  onOpen(): void;
  /** The other device is ready to play the chord. */
  onReady(): void;
  /** The other device plays its part of the chord now. */
  onChime(): void;
  /** What the two do after the check. */
  onGame(message: GameMessage): void;
  onState(state: RTCPeerConnectionState): void;
  /** The other device closed the connection. */
  onClosed(): void;
}

/** One WebRTC connection, and the send/receive check that runs over it. */
export class CheckPeer {
  private readonly connection: RTCPeerConnection;
  private channel: RTCDataChannel | undefined;
  /** Whether the browser reported the end of gathering before the code was made. */
  public gatheringCompleted = false;
  private readonly wire: Wire;

  private readonly ice: 'lan' | 'stun';
  private readonly events: PeerEvents;

  public constructor(ice: 'lan' | 'stun', events: PeerEvents) {
    this.ice = ice;
    this.events = events;
    this.wire = new Wire({
      send: (text) => this.requireChannel().send(text),
      onMessage: (message) => {
        if (message.g === READY) events.onReady();
        else if (message.g === CHIME) events.onChime();
        else events.onGame(message);
      },
    });
    this.connection = new RTCPeerConnection({
      iceServers:
        ice === 'stun' ? [{ urls: 'stun:stun.l.google.com:19302' }] : [],
    });
    this.connection.onconnectionstatechange = () =>
      events.onState(this.connection.connectionState);
    this.connection.ondatachannel = (event) => this.attach(event.channel);
  }

  public get localSdp(): string {
    return this.connection.localDescription?.sdp ?? '';
  }

  public async createOffer(): Promise<string> {
    this.attach(this.connection.createDataChannel(CHANNEL, { ordered: true }));
    await this.connection.setLocalDescription(
      await this.connection.createOffer(),
    );
    return this.finishLocal();
  }

  public async acceptOffer(code: string): Promise<string> {
    await this.connection.setRemoteDescription(decodeSignal(code, 'offer'));
    await this.connection.setLocalDescription(
      await this.connection.createAnswer(),
    );
    return this.finishLocal();
  }

  public async acceptAnswer(code: string): Promise<void> {
    await this.connection.setRemoteDescription(decodeSignal(code, 'answer'));
  }

  /** Measures how long a message is on the way. */
  public async measure(): Promise<SpeedResult> {
    const trips = await this.wire.roundTrips(PINGS);
    return { rttMedian: median(trips), rttMax: Math.max(...trips) };
  }

  /** Says something. Once the connection is gone, nobody is there to hear it. */
  public say(message: WireMessage): void {
    if (this.channel?.readyState === 'open') this.wire.say(message);
  }

  /** The route in use, by candidate type only. */
  public async selectedPair(): Promise<string | undefined> {
    const stats = await this.connection.getStats();
    let pair:
      { localCandidateId: string; remoteCandidateId: string } | undefined;
    stats.forEach((entry) => {
      if (
        entry.type === 'candidate-pair' &&
        entry.nominated &&
        entry.state === 'succeeded'
      ) {
        pair = entry;
      }
    });
    if (!pair) return undefined;
    const local = stats.get(pair.localCandidateId);
    const remote = stats.get(pair.remoteCandidateId);
    return `${local?.candidateType ?? '?'} → ${remote?.candidateType ?? '?'} (${local?.protocol ?? '?'})`;
  }

  public close(): void {
    this.connection.onconnectionstatechange = null;
    if (this.channel) this.channel.onclose = null;
    this.connection.close();
  }

  private async finishLocal(): Promise<string> {
    await new Promise<void>((resolve) => {
      let quiet: ReturnType<typeof setTimeout> | undefined;
      const check = (): void => {
        if (this.connection.iceGatheringState === 'complete') resolve();
        else if (this.ice === 'lan' && this.localSdp.includes('a=candidate:')) {
          clearTimeout(quiet);
          quiet = setTimeout(resolve, GATHER_QUIET_MS);
        }
      };
      this.connection.addEventListener('icegatheringstatechange', check);
      this.connection.addEventListener('icecandidate', check);
      setTimeout(resolve, GATHER_TIMEOUT_MS);
      check();
    });
    this.gatheringCompleted = this.connection.iceGatheringState === 'complete';
    const description = this.connection.localDescription;
    if (!description) throw new Error(messages.errNoDescription);
    return encodeSignal({ type: description.type, sdp: description.sdp });
  }

  private attach(channel: RTCDataChannel): void {
    this.channel = channel;
    channel.onmessage = ({ data }: MessageEvent<unknown>) => {
      if (typeof data === 'string') this.wire.receive(data);
    };
    channel.onclose = () => this.events.onClosed();
    channel.onopen = () => this.events.onOpen();
  }

  private requireChannel(): RTCDataChannel {
    if (!this.channel) throw new Error(messages.errNoChannel);
    return this.channel;
  }
}
