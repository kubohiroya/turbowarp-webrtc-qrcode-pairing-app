import { createCheckedPeer } from './checked-peer.js';
import { Chime, connectedNotes, readingNotes } from './chime.js';
import { createStructuredAppend } from '@kubohiroya/qrcode-structured-append';
import { createPairingCodes } from '@kubohiroya/turbowarp-webrtc-qrcode-pairing/src/qr/courier.ts';
import type {
  PairingMessage,
  QrMessageKind,
} from '@kubohiroya/turbowarp-webrtc-qrcode-pairing/src/qr/message.ts';
import { MessageCollector } from '@kubohiroya/turbowarp-webrtc-qrcode-pairing/src/facing/collect.ts';
import { drawProgress, flash, vibrate } from './feedback.js';
import { parseReaderLink, readerLink } from './link.js';
import type { CheckPeer } from './peer.js';
import { PEERS } from './protocol.js';
import { formatRecord, type CheckRecord, type Role } from './record.js';
import {
  CameraScanner,
  nextCamera,
  type CameraChoice,
  type OpenedCamera,
} from './scanner.js';
import { scene, type Device } from './scene.js';
import { copySheet, drawSheet } from './sheet.js';
import { countCandidates } from './signal.js';
import { Together } from './together.js';
import { labelTurnButton } from './turn-button.js';
import { messages, translatePage } from './i18n.js';

translatePage();

/**
 * Device 1, which shows its code first, goes through screens 1 to 4, and device 2 through A to C.
 * Each screen asks for one thing, and its name lets the two users tell each other where they are.
 */
type Screen = '1' | '2' | '3' | '4' | 'A' | 'B' | 'C';
const TITLES: Readonly<Record<Screen, string>> = {
  1: messages.title1,
  2: messages.title2,
  3: messages.title3,
  4: messages.title4,
  A: messages.titleA,
  B: messages.titleB,
  C: messages.titleC,
};
const SIGNS: Readonly<Record<Screen, string>> = {
  1: '①',
  2: '②',
  3: '③',
  4: '④',
  A: 'A',
  B: 'B',
  C: 'C',
};
/** Who looks at the screen, and who shows the code there. */
const PICTURES: Readonly<
  Partial<Record<Screen, readonly [you: Device, showing: Device]>>
> = {
  1: [1, 1],
  2: [1, 1],
  3: [1, 2],
  A: [2, 1],
  B: [2, 2],
};
const CODE_INTERVAL_MS = 700;
/** How long the word that all is read stays before the next screen. */
const DONE_MS = 1000;
const CONNECT_TIMEOUT_MS = 30_000;

const element = <T extends HTMLElement>(id: string): T =>
  document.getElementById(id) as T;
const status = element('status');
const banner = element('banner');
const progress = element('progress');
const code = element('code');
const codeCount = element('code-count');
const back = element<HTMLButtonElement>('back');
const toCamera = element<HTMLButtonElement>('to-camera');
const turn = element<HTMLButtonElement>('turn');
const showSheet = element<HTMLInputElement>('show-sheet');
const copyCodeResult = element('copy-code-result');
const ice = element<HTMLSelectElement>('ice');
const output = element<HTMLTextAreaElement>('record');
const network = element<HTMLInputElement>('network');
const note = element<HTMLTextAreaElement>('note');
const camera = element<HTMLVideoElement>('camera');
const scanner = new CameraScanner(camera);
const chime = new Chime();
const together = new Together();

let record: CheckRecord | undefined;
let peer: CheckPeer | undefined;
/** All codes this device is showing, as one image. */
let sheet: HTMLCanvasElement | undefined;
let drawCode: (() => void) | undefined;
let codeTimer: ReturnType<typeof setInterval> | undefined;
let connectTimer: ReturnType<typeof setTimeout> | undefined;
let startedAt = 0;
/** Changes when an attempt starts or ends, so that late callbacks of an old one do nothing. */
let attempt = 0;
let attemptsMade = 0;
/** The message ID of the code on screen 2, which the answer has to name. */
let offerId = '';
/** This device was to read first and shows its code first instead, so the other one has to change to screen A. */
let swapped = false;
let link = parseReaderLink(location.href);
/** The camera in use, and the one the user picked, which every later screen keeps. */
let opened: OpenedCamera | undefined;
let chosen: CameraChoice | undefined;

const elapsed = (): number => (performance.now() - startedAt) / 1000;
const wait = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));
/** What the title and the buttons do not say already. */
const say = (text = '', spokenOnly = false): void => {
  status.classList.toggle('spoken', spokenOnly);
  status.textContent = text;
};

/** Where the way back leads. A device that changed its role on screen A came to screen 2 from there. */
const previous = (screen: Screen): '1' | '2' | 'A' | undefined =>
  screen === '1'
    ? undefined
    : screen === '3'
      ? '2'
      : screen === 'B' || (screen === '2' && swapped)
        ? 'A'
        : '1';

function setScreen(screen: Screen): void {
  document.body.dataset['screen'] = screen;
  element('screen-name').textContent = messages.screenName(SIGNS[screen]);
  element('title').textContent = TITLES[screen];
  const picture = PICTURES[screen];
  element('scene').innerHTML = picture ? scene(...picture) : '';
  const to = previous(screen);
  const label = to ? messages.backToScreen(SIGNS[to]) : messages.backToModes;
  back.title = label;
  back.setAttribute('aria-label', label);
  banner.hidden = true;
  progress.replaceChildren();
  window.scrollTo(0, 0);
}

function showBanner(text: string, failed = false): void {
  banner.textContent = text;
  banner.classList.toggle('failed', failed);
  banner.hidden = false;
}

function render(): void {
  if (record) output.value = formatRecord(record, network.value, note.value);
}

function clearCodes(): void {
  clearInterval(codeTimer);
  sheet = undefined;
  drawCode = undefined;
  code.replaceChildren();
  codeCount.textContent = '';
}

function stop(): void {
  attempt += 1;
  clearTimeout(connectTimer);
  scanner.close();
  together.close();
  peer?.close();
  peer = undefined;
  clearCodes();
}

function finish(
  result: 'connected' | 'failed',
  message: string,
  error?: string,
): void {
  if (!record) return;
  record.result = result;
  if (error) record.error = error;
  stop();
  const connected = result === 'connected';
  setScreen(record.role === 'show' ? '4' : 'C');
  showBanner(
    connected ? messages.connectedBanner : messages.failedBanner,
    !connected,
  );
  say(message);
  element('result').hidden = false;
  render();
}

function fail(error: unknown): void {
  const reason =
    error instanceof DOMException
      ? `${error.name}: ${error.message}`
      : error instanceof Error
        ? error.message
        : String(error);
  finish('failed', messages.failedHelp(reason), reason);
}

/** A phone is pointed at the other screen; a computer or tablet is faced towards it. */
function defaultCamera(): CameraChoice {
  const phone =
    matchMedia('(pointer: coarse)').matches &&
    Math.min(screen.width, screen.height) < 600;
  return { facingMode: phone ? 'environment' : 'user' };
}

async function useCamera(choice: CameraChoice): Promise<OpenedCamera> {
  const next = await scanner.open(choice);
  opened = next;
  chime.unlock();
  camera.classList.toggle('mirror', next.facingMode !== 'environment');
  const devices = await cameraIds();
  turn.hidden = !nextCamera(next, devices);
  labelTurnButton(turn, next);
  return next;
}

async function cameraIds(): Promise<string[]> {
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices
    .filter(({ kind }) => kind === 'videoinput')
    .map(({ deviceId }) => deviceId);
}

const describe = ({ facingMode, size }: OpenedCamera): string =>
  `${facingMode ?? messages.unknownFacing} ${size}`;

async function openCamera(): Promise<void> {
  if (!record || scanner.isOpen) return;
  try {
    record.camera = messages.cameraAllowed(
      describe(await useCamera(chosen ?? defaultCamera())),
    );
    record.times.cameraReady ??= elapsed();
  } catch (error) {
    record.camera = messages.cameraRefused(
      error instanceof DOMException ? error.name : messages.unknown,
    );
    throw error;
  }
}

/** Changes the camera in the middle of a screen, without losing what has been read. */
async function turnCamera(): Promise<void> {
  if (!record || !opened || !scanner.isOpen) return;
  const current = attempt;
  const before = opened;
  turn.disabled = true;
  try {
    const next = nextCamera(before, await cameraIds());
    if (!next || current !== attempt) return;
    record.camera += ` → ${describe(await useCamera(next))}`;
    chosen = next;
  } catch {
    if (current !== attempt) return;
    say(messages.cameraNotTurned);
    try {
      await useCamera(
        before.deviceId
          ? { deviceId: { exact: before.deviceId } }
          : defaultCamera(),
      );
    } catch (error) {
      if (current === attempt) fail(error);
    }
  } finally {
    turn.disabled = false;
    render();
  }
}

/**
 * Tells the user of one code, or of the whole message. The lamp beside the camera is left alone:
 * on an iPhone it stayed on for seconds after it was told to go out.
 */
function signal(all: boolean): void {
  flash(element('flash'), all ? 'all' : 'one');
  if (record) record.vibration = vibrate(all);
}

function drawSvg(source: string): void {
  const svg = new DOMParser().parseFromString(source, 'image/svg+xml');
  const drawing = document.importNode(svg.documentElement, true);
  // At the top of its place, as near to the camera as it can be.
  drawing.setAttribute('preserveAspectRatio', 'xMidYMin meet');
  code.replaceChildren(drawing);
}

/** One code without a Structured Append header, which every camera app can read. */
function showPageLink(): void {
  const address = readerLink(
    location.href,
    ice.value === 'stun' ? 'stun' : 'lan',
  );
  const [symbol, ...rest] = createStructuredAppend(address, {
    level: 'M',
    maxVersion: 40,
  });
  if (!symbol || rest.length) throw new Error(messages.errPageCode);
  drawSvg(symbol.toSvg());
  element('address').textContent = address;
}

async function makeCodes(
  payload: string,
  kind: QrMessageKind,
  reply?: PairingMessage,
): Promise<string> {
  if (!record || !peer) return '';
  const codes = await createPairingCodes(payload, {
    kind,
    senderPeerId: kind === 'offer' ? PEERS.show : PEERS.read,
    targetPeerId: kind === 'offer' ? PEERS.read : PEERS.show,
    maxVersion: record.maxVersion,
    ...(reply
      ? { replyTo: reply.header.messageId, sessionId: reply.header.sessionId }
      : {}),
  });
  record.ownCodes = codes.svgs.length;
  record.gatheringCompleted = peer.gatheringCompleted;
  record.candidates = countCandidates(peer.localSdp);
  record.times.codeShown = elapsed();
  let index = 0;
  clearCodes();
  if (kind === 'offer') {
    sheet = drawSheet(codes.symbols);
    showSheet.checked = false;
    copyCodeResult.textContent = '';
    // One code is already a whole image.
    element('sheet-option').hidden = codes.svgs.length < 2;
  }
  drawCode = (): void => {
    if (sheet && showSheet.checked) {
      if (sheet.parentNode !== code) code.replaceChildren(sheet);
      codeCount.textContent = messages.codesInAll(codes.svgs.length);
      return;
    }
    drawSvg(codes.svgs[index] ?? '');
    codeCount.textContent = messages.codeOf(index + 1, codes.svgs.length);
    index = (index + 1) % codes.svgs.length;
  };
  drawCode();
  if (codes.svgs.length > 1)
    codeTimer = setInterval(() => drawCode?.(), CODE_INTERVAL_MS);
  render();
  return codes.messageId;
}

async function readMessage(
  kind: QrMessageKind,
  replyTo = '',
): Promise<PairingMessage | undefined> {
  const collector = new MessageCollector(kind, replyTo);
  let message: PairingMessage | undefined;
  let seen = 0;
  await scanner.scan(async (read) => {
    message = await collector.add(read);
    const { received, required, missing } = collector.progress;
    if (received && record) record.times.firstCodeRead ??= elapsed();
    if (message) {
      drawProgress(progress, required, []);
      showBanner(messages.allRead);
      say();
      signal(true);
      void chime.play(readingNotes(required, true));
      if (record) {
        record.readCodes = required;
        record.times.codeRead = elapsed();
        render();
      }
    } else if (received !== seen) {
      drawProgress(progress, required, missing);
      if (received) say(messages.readSoFar(received, required), true);
      if (received > seen) {
        signal(false);
        void chime.play(readingNotes(received, false));
      }
    }
    seen = received;
    return message !== undefined;
  });
  return message;
}

function showConnected(screen: '4' | 'C'): void {
  setScreen(screen);
  showBanner(messages.connectedBanner);
  say();
}

function playChime(inMs: number): void {
  const ringing = record;
  if (!ringing) return;
  void chime.play(connectedNotes(ringing.role), inMs).then((result) => {
    ringing.chime = result;
    render();
  });
}

function createPeer(role: Role, current: number): CheckPeer {
  if (!record) throw new Error(messages.errNoRecord);
  return createCheckedPeer({
    record,
    elapsed,
    current: () => current === attempt,
    onOpen: () => {
      clearTimeout(connectTimer);
      scanner.close();
      if (role === 'read') {
        // The first sign on this side that its own codes were read.
        clearCodes();
        signal(true);
        showConnected('C');
      } else if (document.body.dataset['screen'] === '4') showConnected('4');
    },
    onMeasured: () => {
      setTimeout(() => {
        if (current !== attempt || !peer || !record) return;
        together.open(peer, record, chime, () => {
          if (current === attempt) finish('connected', '');
        });
      }, 1000);
    },
    onChime: playChime,
    onGame: (message) => together.receive(message),
    onGone: () => together.lost(),
    onUpdate: render,
    onFail: (error) => {
      if (current === attempt) fail(error);
    },
  });
}

function begin(role: Role): number {
  stop();
  startedAt = performance.now();
  attemptsMade += 1;
  offerId = '';
  swapped = false;
  element('result').hidden = true;
  record = {
    startedAt: new Date(),
    attempt: attemptsMade,
    secondsSinceOpened: startedAt / 1000,
    openedByLink: link !== undefined,
    role,
    ice: 'lan',
    maxVersion: 15,
    cameraBeforeCode: true,
    userAgent: navigator.userAgent,
    camera: messages.notUsed,
    times: {},
    result: 'incomplete',
  };
  readSettings();
  return attempt;
}

/** The settings can be changed until screen 1 is left. */
function readSettings(): void {
  if (!record) return;
  Object.assign(record, {
    ice: ice.value === 'stun' ? 'stun' : 'lan',
    maxVersion: Number(element<HTMLSelectElement>('max-version').value),
    // The reading side always has the camera on before it makes its own code.
    cameraBeforeCode:
      record.role === 'read' ||
      element<HTMLInputElement>('camera-first').checked,
  } satisfies Partial<CheckRecord>);
}

function screen1(): void {
  begin('show');
  setScreen('1');
  say();
  showPageLink();
}

function restart(): void {
  // Otherwise a reload would open screen A again.
  history.replaceState(null, '', location.pathname + location.search);
  link = undefined;
  screen1();
}

async function screenA(): Promise<void> {
  const current = begin('read');
  setScreen('A');
  say(messages.allowCamera);
  try {
    await openCamera();
    if (current !== attempt) return;
    say();
    const offer = await readMessage('offer');
    if (current !== attempt || !offer) return;
    peer = createPeer('read', current);
    const [answer] = await Promise.all([
      peer.acceptOffer(offer.payload),
      wait(DONE_MS),
    ]);
    if (current !== attempt) return;
    scanner.close();
    setScreen('B');
    say();
    await makeCodes(answer, 'answer', offer);
  } catch (error) {
    if (current === attempt) fail(error);
  }
}

async function screen2(): Promise<void> {
  const current = attempt;
  if (!record) return;
  readSettings();
  if (!swapped) record.times.pageLinkDone = elapsed();
  clearCodes();
  setScreen('2');
  toCamera.disabled = true;
  try {
    if (record.cameraBeforeCode) {
      // Without this, browsers hide this device's address, and some networks then cannot connect.
      say(messages.allowCameraFor3);
      await openCamera();
      if (current !== attempt) return;
    }
    say(messages.makingCodes);
    peer = createPeer('show', current);
    const offer = await peer.createOffer();
    if (current !== attempt) return;
    scanner.close();
    offerId = await makeCodes(offer, 'offer');
    if (current !== attempt) return;
    showCodesAgain();
  } catch (error) {
    if (current === attempt) fail(error);
  }
}

function showCodesAgain(): void {
  scanner.close();
  setScreen('2');
  toCamera.disabled = false;
  say(swapped ? messages.askToSwitch : '');
}

async function screen3(): Promise<void> {
  const current = attempt;
  if (!record) return;
  record.times.codeHidden = elapsed();
  setScreen('3');
  say(messages.startingCamera);
  try {
    await openCamera();
    if (current !== attempt || document.body.dataset['screen'] !== '3') return;
    say();
    const answer = await readMessage('answer', offerId);
    if (current !== attempt || !answer) return;
    scanner.close();
    connectTimer = setTimeout(
      () => fail(new Error(messages.errTimeout(CONNECT_TIMEOUT_MS / 1000))),
      CONNECT_TIMEOUT_MS,
    );
    await Promise.all([peer?.acceptAnswer(answer.payload), wait(DONE_MS)]);
    if (current !== attempt) return;
    clearCodes();
    if (record.times.connected !== undefined) showConnected('4');
    else {
      setScreen('4');
      say(messages.connecting);
    }
  } catch (error) {
    // Going back to screen 2 closes the camera, which ends a request for it.
    if (current === attempt && document.body.dataset['screen'] === '3')
      fail(error);
  }
}

for (const touch of ['pointerup', 'keydown'])
  addEventListener(touch, () => chime.unlock(), { capture: true });
element('next').addEventListener('click', () => void screen2());
element('read').addEventListener('click', () => void screenA());
toCamera.addEventListener('click', () => void screen3());
back.addEventListener('click', () => {
  const screen = document.body.dataset['screen'] as Screen;
  // Once everything is read, the next screen is about to come.
  if (
    (screen === 'A' || screen === '3') &&
    record?.times.codeRead !== undefined
  )
    return;
  const to = previous(screen);
  if (!to) location.href = '../';
  else if (to === '2') showCodesAgain();
  else if (to === 'A') void screenA();
  else restart();
});
element('swap').addEventListener('click', () => {
  // Once everything is read, screen B is about to come.
  if (record?.times.codeRead !== undefined) return;
  begin('show');
  swapped = true;
  void screen2();
});
turn.addEventListener('click', () => void turnCamera());
ice.addEventListener('change', showPageLink);
showSheet.addEventListener('change', () => drawCode?.());
element('copy-code').addEventListener('click', async () => {
  if (!sheet) return;
  try {
    await copySheet(sheet);
    copyCodeResult.textContent = messages.copied;
  } catch {
    copyCodeResult.textContent = messages.codeNotCopied;
  }
});
network.addEventListener('input', render);
note.addEventListener('input', render);
element('copy').addEventListener('click', async () => {
  const result = element('copy-result');
  try {
    await navigator.clipboard.writeText(output.value);
    result.textContent = messages.copied;
  } catch {
    element<HTMLDetailsElement>('record-box').open = true;
    output.focus();
    output.select();
    result.textContent = messages.recordNotCopied;
  }
});

if (link) {
  ice.value = link.ice;
  void screenA();
} else {
  screen1();
}
