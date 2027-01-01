import type { Chime, Note } from './chime.js';
import {
  GOAL,
  Hockey,
  LENGTH,
  MALLET,
  PUCK,
  WIDTH,
  type GameEvent,
  type GameMessage,
} from './hockey.js';
import { messages } from './i18n.js';
import { TURN_ICON, UPSIDE_DOWN_AT_FIRST } from './turned.js';

const STYLE = `
.hockey { background: #020617; color: #fff; display: flex; flex-direction: column; inset: 0; position: fixed; touch-action: none; user-select: none; -webkit-user-select: none; z-index: 2; }
/* Everything turns, for a user who sits at the other end of the device. */
.hockey.turned { transform: rotate(180deg); }
.hockey canvas { cursor: none; display: block; flex: 1 1 0; min-height: 0; width: 100%; }
.hockey-bar { align-items: center; display: grid; gap: .5rem; grid-template-columns: 1fr auto 1fr; padding: .25rem .5rem; }
.hockey-bar div:first-child { display: flex; gap: .25rem; }
.hockey-bar button { font-size: 1.25rem; min-height: 2.25rem; min-width: 3rem; padding: .125rem .75rem; }
.hockey-bar svg { display: block; height: 1.5rem; margin: auto; width: 1.5rem; }
.hockey-score { font-size: 1.5rem; font-variant-numeric: tabular-nums; font-weight: 700; }
.hockey-score b:first-child { color: var(--mine); }
.hockey-score b:last-child { color: var(--theirs); }
.hockey-delay { color: #cbd5e1; font-size: .8rem; text-align: end; }
.hockey-card { background: rgb(15 23 42 / .92); border: 1px solid #475569; border-radius: 1rem; box-sizing: border-box; left: 50%; max-height: calc(100% - 4rem); max-width: 26rem; overflow: auto; padding: 1.25rem; position: absolute; text-align: center; top: 45%; transform: translate(-50%, -50%); width: calc(100% - 2rem); }
.hockey-card[hidden], .hockey-count[hidden] { display: none; }
.hockey-card h2 { font-size: 1.6rem; margin: 0 0 .5rem; }
.hockey-card p { margin: .5rem 0; }
.hockey-card svg { display: block; height: 7rem; margin: .5rem auto; }
.hockey-card button { background: #1d4ed8; border: 0; border-radius: .5rem; color: #fff; font-weight: 700; margin-top: .5rem; min-height: 3rem; width: 100%; }
.hockey-count { font-size: 30vmin; font-weight: 800; inset: 0 0 4rem; display: grid; place-items: center; pointer-events: none; position: absolute; }
`;

/** Two devices with the edges of their yellow lines together, which makes one table. */
const PLACING = `<svg viewBox="0 0 120 130" aria-hidden="true"><g fill="#0f172a" stroke="#cbd5e1" stroke-width="2.5"><rect x="35" y="3" width="50" height="60" rx="6"/><rect x="35" y="67" width="50" height="60" rx="6"/></g><path d="M38 61.5h44M38 68.5h44" stroke="#facc15" stroke-width="3"/><circle cx="60" cy="22" r="6" fill="#fb7185"/><circle cx="60" cy="108" r="6" fill="#38bdf8"/><path d="M58 98 48 65 66 36" fill="none" stroke="#facc15" stroke-width="2" stroke-dasharray="4 3"/><circle cx="66" cy="36" r="4" fill="#facc15"/></svg>`;

const note = (
  pitch: number,
  seconds: number,
  at = 0,
  loudness = 1.4,
): Note => ({ pitch, seconds, at, loudness });
const SOUNDS: Readonly<Record<GameEvent, (strength: number) => Note[]>> = {
  hit: (strength) => [note(700 + strength * 700, 0.12, 0, 0.8 + strength)],
  wall: (strength) => [note(420, 0.08, 0, 0.3 + strength)],
  pass: () => [],
  started: () => [],
  'won-point': () => [
    note(784, 0.3),
    note(1046.5, 0.3, 0.12),
    note(1318.5, 0.6, 0.24),
  ],
  'lost-point': () => [note(523, 0.3), note(392, 0.6, 0.16)],
};
const COUNT_MS = 700;
/** One colour for each player, the same on both devices: rim, body and knob of the mallet. */
const COLOURS = [
  ['#0ea5e9', '#0369a1', '#7dd3fc'],
  ['#f43f5e', '#9f1239', '#fda4af'],
] as const;

export interface HockeyViewOptions {
  readonly first: boolean;
  /** How long a message takes to the other device, in milliseconds. */
  readonly delayMs: number;
  readonly chime: Chime;
  send(message: GameMessage): void;
  /** The user goes back. The other device was told. */
  onLeave(): void;
}

export interface HockeyView {
  receive(message: GameMessage): void;
  /** The connection is gone. */
  lost(): void;
  close(): void;
}

/** Which way up the table is, until the page is closed. */
let turned = UPSIDE_DOWN_AT_FIRST;

/** Covers the page with the table, from the connection until the user goes back. */
export function openHockey(options: HockeyViewOptions): HockeyView {
  const root = document.createElement('section');
  root.className = 'hockey';
  root.setAttribute('aria-label', messages.hockey);
  root.innerHTML = `<style>${STYLE}</style><canvas></canvas><div class="hockey-count" hidden></div><div class="hockey-card" role="status"><h2></h2>${PLACING}<p></p><p></p><button type="button"></button></div><div class="hockey-bar"><div><button type="button">←</button><button type="button">${TURN_ICON}</button></div><div class="hockey-score"><b>0</b> – <b>0</b></div><div class="hockey-delay"></div></div>`;
  const [own, other] = options.first
    ? COLOURS
    : ([COLOURS[1], COLOURS[0]] as const);
  root.style.setProperty('--mine', own[2]);
  root.style.setProperty('--theirs', other[2]);
  const find = <T extends Element = HTMLElement>(selector: string): T =>
    root.querySelector(selector) as unknown as T;
  const canvas = find<HTMLCanvasElement>('canvas');
  const context = canvas.getContext('2d') as CanvasRenderingContext2D;
  const card = find('.hockey-card');
  const heading = find('.hockey-card h2');
  const [help, reason] = [
    ...root.querySelectorAll<HTMLElement>('.hockey-card p'),
  ] as [HTMLElement, HTMLElement];
  const action = find<HTMLButtonElement>('.hockey-card button');
  const [back, turn] = [
    ...root.querySelectorAll<HTMLButtonElement>('.hockey-bar button'),
  ] as [HTMLButtonElement, HTMLButtonElement];
  const [mine, theirs] = [
    ...root.querySelectorAll<HTMLElement>('.hockey-score b'),
  ] as [HTMLElement, HTMLElement];
  const count = find('.hockey-count');
  back.setAttribute('aria-label', messages.leaveHockey);
  back.title = messages.leaveHockey;
  turn.setAttribute('aria-label', messages.turnTable);
  turn.title = messages.turnTable;
  root.classList.toggle('turned', turned);
  find('.hockey-delay').textContent = messages.delayOf(
    options.delayMs < 1 ? '1' : String(Math.round(options.delayMs)),
  );

  let alone = false;
  let frame = 0;
  let before = performance.now();
  let counting: ReturnType<typeof setTimeout> | undefined;
  let wakeLock: WakeLockSentinel | undefined;
  let closed = false;
  /** How far the table glows at the line and at the place of the last hit, fading out. */
  let lineGlow = 0;
  let hitGlow = 0;
  let trail: { x: number; y: number }[] = [];

  const game = new Hockey({
    first: options.first,
    delaySeconds: options.delayMs / 1000,
    send: options.send,
    onEvent: (event, strength) => {
      const notes = SOUNDS[event](strength);
      if (notes.length) void options.chime.play(notes);
      if (event === 'hit') {
        hitGlow = 1;
        navigator.vibrate?.(8 + Math.round(strength * 14));
      }
      if (event === 'pass') lineGlow = 1;
      if (event === 'started') countDown();
      if (event === 'won-point' || event === 'lost-point') {
        trail = [];
        if (event === 'lost-point') navigator.vibrate?.([60, 40, 60]);
        if (game.over)
          showCard(
            game.mine > game.theirs ? messages.youWin : messages.youLose,
            '',
            messages.playAgain,
          );
      }
      mine.textContent = String(game.mine);
      theirs.textContent = String(game.theirs);
    },
  });

  function showCard(
    title: string,
    text: string,
    button: string,
    detail = '',
  ): void {
    heading.textContent = title;
    help.textContent = text;
    reason.textContent = detail;
    find<SVGElement>('.hockey-card svg').style.display = detail ? '' : 'none';
    action.textContent = button;
    card.hidden = false;
  }

  function countDown(): void {
    card.hidden = true;
    clearTimeout(counting);
    const tick = (left: number): void => {
      count.hidden = left === 0;
      count.textContent = String(left);
      if (left === 0) {
        game.go();
        void options.chime.play([note(1046.5, 0.5)]);
        return;
      }
      void options.chime.play([note(523.25, 0.2)]);
      counting = setTimeout(() => tick(left - 1), COUNT_MS);
    };
    tick(3);
  }

  function layout(): { scale: number; left: number } {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const dense = Math.min(devicePixelRatio || 1, 2);
    if (
      canvas.width !== Math.round(width * dense) ||
      canvas.height !== Math.round(height * dense)
    ) {
      canvas.width = Math.round(width * dense);
      canvas.height = Math.round(height * dense);
    }
    context.setTransform(dense, 0, 0, dense, 0, 0);
    const scale = Math.min(width / WIDTH, height / LENGTH);
    return { scale, left: (width - WIDTH * scale) / 2 };
  }

  const disc = (x: number, y: number, radius: number, fill: string): void => {
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fillStyle = fill;
    context.fill();
  };

  function draw(): void {
    const { scale, left } = layout();
    context.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    context.save();
    context.translate(left, 0);
    context.scale(scale, scale);
    context.beginPath();
    context.rect(0, 0, WIDTH, LENGTH);
    context.clip();
    context.fillStyle = '#0f2747';
    context.fillRect(0, 0, WIDTH, LENGTH);
    context.lineWidth = 0.8;
    context.strokeStyle = '#38bdf8';
    context.beginPath();
    // The upper half of the circle is on the other device.
    context.arc(WIDTH / 2, 0, 20, 0, Math.PI);
    context.stroke();
    context.beginPath();
    context.arc(WIDTH / 2, LENGTH, GOAL / 2 + 6, Math.PI, 0);
    context.stroke();
    context.fillStyle = `rgb(250 204 21 / ${0.35 + lineGlow * 0.65})`;
    context.fillRect(0, 0, WIDTH, 0.8 + lineGlow * 1.5);
    context.fillStyle = own[0];
    context.fillRect((WIDTH - GOAL) / 2, LENGTH - 2.2, GOAL, 2.2);
    context.fillStyle = '#e2e8f0';
    for (const x of [0, (WIDTH + GOAL) / 2])
      context.fillRect(x, LENGTH - 2.2, (WIDTH - GOAL) / 2, 2.2);
    context.fillRect(0, 0, 0.8, LENGTH);
    context.fillRect(WIDTH - 0.8, 0, 0.8, LENGTH);
    const { puck, mallet } = game;
    if (game.round && !game.over) {
      trail.forEach(({ x, y }, index) =>
        disc(
          x,
          y,
          PUCK * (0.3 + (0.6 * index) / trail.length),
          `rgb(250 204 21 / ${(0.25 * index) / trail.length})`,
        ),
      );
      disc(puck.x, puck.y, PUCK, '#facc15');
      disc(puck.x, puck.y, PUCK * 0.6, '#eab308');
      if (puck.y < -PUCK) {
        // Where it would come from.
        const near = Math.max(0.15, 1 + puck.y / LENGTH);
        context.fillStyle = `rgb(250 204 21 / ${near})`;
        context.beginPath();
        context.moveTo(puck.x, 1.5);
        context.lineTo(puck.x - 4 * near, 1.5 + 6 * near);
        context.lineTo(puck.x + 4 * near, 1.5 + 6 * near);
        context.fill();
      }
    }
    context.globalAlpha = 0.25 + hitGlow * 0.4;
    disc(mallet.x, mallet.y, MALLET + hitGlow * 2, own[2]);
    context.globalAlpha = 1;
    own.forEach((colour, ring) =>
      disc(mallet.x, mallet.y, MALLET * ([1, 0.72, 0.4][ring] ?? 1), colour),
    );
    context.restore();
  }

  function next(now: number): void {
    // After a pause of the page, the game goes on from where it was.
    const seconds = Math.min(0.05, (now - before) / 1000);
    before = now;
    if (!alone) game.advance(seconds);
    lineGlow = Math.max(0, lineGlow - seconds * 4);
    hitGlow = Math.max(0, hitGlow - seconds * 6);
    trail = [...trail, { x: game.puck.x, y: game.puck.y }].slice(-10);
    draw();
    frame = requestAnimationFrame(next);
  }

  const follow = (event: PointerEvent): void => {
    const place = canvas.getBoundingClientRect();
    const { scale, left } = layout();
    game.moveTo(
      ((turned ? place.right - event.clientX : event.clientX - place.left) -
        left) /
        scale,
      (turned ? place.bottom - event.clientY : event.clientY - place.top) /
        scale,
    );
  };
  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture(event.pointerId);
    follow(event);
  });
  canvas.addEventListener('pointermove', follow);
  action.addEventListener('click', () => {
    if (alone) options.onLeave();
    else game.start();
  });
  turn.addEventListener('click', () => {
    turned = !turned;
    root.classList.toggle('turned', turned);
  });
  back.addEventListener('click', () => {
    if (!alone) options.send({ g: 'bye' });
    options.onLeave();
  });

  const lost = (): void => {
    if (alone || closed) return;
    alone = true;
    clearTimeout(counting);
    count.hidden = true;
    showCard(messages.otherLeft, '', messages.finishHockey);
  };

  showCard(
    messages.hockey,
    messages.placeDevices,
    messages.startHockey,
    messages.noServer,
  );
  document.body.append(root);
  void navigator.wakeLock?.request('screen').then(
    (lock) => {
      if (closed) void lock.release();
      else wakeLock = lock;
    },
    () => undefined,
  );
  frame = requestAnimationFrame(next);
  action.focus({ preventScroll: true });

  return {
    receive: (message) => {
      if (message.g === 'bye') lost();
      else game.receive(message);
    },
    lost,
    close: () => {
      closed = true;
      cancelAnimationFrame(frame);
      clearTimeout(counting);
      void wakeLock?.release().catch(() => undefined);
      root.remove();
    },
  };
}
