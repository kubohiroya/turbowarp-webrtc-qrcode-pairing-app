// SPDX-License-Identifier: MPL-2.0
import { createStructuredAppend } from '@kubohiroya/qrcode-structured-append';
import { GOAL, LENGTH, MALLET, PUCK, WIDTH } from '../../src/hockey.ts';
import { twoDevices, type Device } from '../../src/two-devices.ts';
import { TURN_ARROWS } from '../../src/turned.ts';
import { TWO_LAPTOPS_BOX, twoLaptops } from '../../src/two-laptops.ts';
import { words, type Language } from './words.ts';

/** The stage stands upright, like a phone, and has the shape of half a table. */
export const STAGE = { width: 360, height: 540 } as const;
/** Steps of the stage for one unit of the table. */
export const SCALE = STAGE.width / WIDTH;

const FONT = 'font-family="sans-serif" font-weight="700"';
const svg = (width: number, height: number, inside: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${inside}</svg>\n`;
const full = (inside: string): string => svg(STAGE.width, STAGE.height, inside);
/** Keeps a picture as large as the stage even where it is empty. */
const EVERYWHERE = `<rect width="${STAGE.width}" height="${STAGE.height}" fill="#fff" fill-opacity="0"/>`;
const text = (
  value: string,
  x: number,
  y: number,
  size: number,
  more = '',
): string =>
  `<text x="${x}" y="${y}" font-size="${size}" ${FONT} ${more}>${value}</text>`;
/** About how wide a line is, in units of its size. */
const widthOf = (value: string): number =>
  [...value].reduce((sum, sign) => sum + (sign < '\u2000' ? 0.58 : 1), 0);
const middle = 'text-anchor="middle"';

export const blank = full(
  `<rect width="${STAGE.width}" height="${STAGE.height}" fill="#fff"/>`,
);

/** One colour for each player, the same on both devices. */
export const COLOURS = {
  1: ['#0ea5e9', '#0369a1', '#7dd3fc'],
  2: ['#f43f5e', '#9f1239', '#fda4af'],
} as const;

/** Half a table. Upside down, its centre line is at the lower edge of the stage. */
export function table(player: Device, turned = false): string {
  const goal = ((WIDTH - GOAL) / 2) * SCALE;
  const { width, height } = STAGE;
  const round = (GOAL / 2 + 6) * SCALE;
  return full(
    `<g${turned ? ` transform="rotate(180 ${width / 2} ${height / 2})"` : ''}><rect width="${width}" height="${height}" fill="#0f2747"/>
    <g fill="none" stroke="#38bdf8" stroke-width="3"><circle cx="${width / 2}" cy="0" r="${20 * SCALE}"/><path d="M${width / 2 - round} ${height}a${round} ${round} 0 0 1 ${2 * round} 0"/></g>
    <rect width="${width}" height="4" fill="#facc15"/>
    <path d="M0 0v${height}h${goal}v-8H3V0zM${width} 0v${height}h-${goal}v-8h${goal - 3}V0z" fill="#e2e8f0"/>
    <rect x="${goal}" y="${LENGTH * SCALE - 8}" width="${width - 2 * goal}" height="8" fill="${COLOURS[player][0]}"/></g>`,
  );
}

/** How large a code is on the stage, with the white edge around it. */
export const CODE = 288;

/** The QR code that opens the project for the second device. */
export function address(url: string): string {
  const [symbol] = createStructuredAppend(url, { level: 'M', maxVersion: 40 });
  if (!symbol) throw new Error('No code for the address');
  const size = /viewBox="0 0 (\d+) /.exec(symbol.toSvg())?.[1];
  const inside = /<svg[^>]*>([\s\S]*)<\/svg>/.exec(symbol.toSvg())?.[1];
  if (!size || !inside) throw new Error('Not the drawing that was expected');
  return svg(
    CODE,
    CODE,
    `<g transform="scale(${CODE / Number(size)})">${inside}</g>`,
  );
}

const HEAD = 334;
/** The lower part of a screen: its name, what to do, and who does what. The camera shows above it. */
export function guide(
  language: Language,
  sign: string,
  title: string,
  you: Device,
  showing: Device,
): string {
  const { page } = words[language];
  return full(
    `${EVERYWHERE}<rect y="${HEAD}" width="${STAGE.width}" height="${STAGE.height - HEAD}" fill="#fff"/>
    <g fill="#0f172a">${text(page.screenName(sign), 14, HEAD + 32, language === 'ja' ? 30 : 23)}${text(title, language === 'ja' ? 118 : 134, HEAD + 29, 14)}</g>
    <g transform="translate(43 ${HEAD + 46}) scale(.75)" color="#0f172a" font-family="sans-serif">${twoDevices(you, showing, page)}</g>`,
  );
}

const lines = (texts: readonly string[], y: number): string =>
  texts.map((line, index) => text(line, 14, y + index * 20, 14)).join('');

/** Before two devices are turned to each other. */
export function faceIntro(language: Language): string {
  const { page, faceIntro } = words[language];
  const [, , width = 1, height = 1] = TWO_LAPTOPS_BOX.split(' ').map(Number);
  return full(
    `${EVERYWHERE}<g fill="#0f172a">${text(page.faceTitle, 180, 92, language === 'ja' ? 24 : 18, middle)}</g>
    <svg x="0" y="130" width="${STAGE.width}" height="${(STAGE.width * height) / width}" viewBox="${TWO_LAPTOPS_BOX}" color="#0f172a" font-family="sans-serif">${twoLaptops(page.sceneDistance)}</svg>
    <g fill="#0f172a">${lines(faceIntro, 320)}</g>`,
  );
}

/** Below the code of a device that faces another one: who sees whom, and what to do. */
export function facing(
  language: Language,
  sees: boolean,
  isSeen: boolean,
  help: readonly string[],
  title: string,
): string {
  const { page } = words[language];
  const mark = (done: boolean, label: string, y: number): string =>
    `<circle cx="24" cy="${y - 5}" r="9" fill="${done ? '#16a34a' : '#cbd5e1'}"/>${done ? `<path d="m19 ${y - 5} 4 4 7-8" fill="none" stroke="#fff" stroke-width="2.5"/>` : ''}<g fill="${done ? '#166534' : '#475569'}">${text(label, 42, y, 15)}</g>`;
  return full(
    `${EVERYWHERE}<rect y="${HEAD}" width="${STAGE.width}" height="${STAGE.height - HEAD}" fill="#fff"/>
    <g fill="#0f172a">${text(title, 14, HEAD + 30, 22)}${lines(help, HEAD + 116)}</g>
    ${mark(sees, page.iSee, HEAD + 60)}${mark(isSeen, page.theySee, HEAD + 86)}`,
  );
}

/** Nothing to see, whatever the size of the sprite. */
export const empty = svg(2, 2, '');

/** Lights up when the camera sees the other code. */
export const EDGE = 9;
export const EDGE_COLOURS = { gray: '#94a3b8', green: '#22c55e' } as const;
/** One side of the frame, as long as the largest stage. What is too long lies outside. */
export const edge = (width: number, height: number, colour: string): string =>
  svg(
    width,
    height,
    `<rect width="${width}" height="${height}" fill="${colour}"/>`,
  );

export function failed(language: Language): string {
  const { page, failedHelp } = words[language];
  return full(
    `${EVERYWHERE}<rect x="16" y="150" width="328" height="64" rx="10" fill="#b91c1c"/>
    ${text(page.failedBanner, 180, 191, 24, `${middle} fill="#fff"`)}
    <g fill="#0f172a">${failedHelp.map((line, index) => text(line, 180, 250 + index * 24, 14, middle)).join('')}</g>`,
  );
}

/** Two devices with the edges of their yellow lines together, which makes one table. */
const PLACING = `<g fill="#0f172a" stroke="#cbd5e1" stroke-width="2.5"><rect x="35" y="3" width="50" height="60" rx="6"/><rect x="35" y="67" width="50" height="60" rx="6"/></g><path d="M38 61.5h44M38 68.5h44" stroke="#facc15" stroke-width="3"/><circle cx="60" cy="22" r="6" fill="#fb7185"/><circle cx="60" cy="108" r="6" fill="#38bdf8"/><path d="M58 98 48 65 66 36" fill="none" stroke="#facc15" stroke-width="2" stroke-dasharray="4 3"/><circle cx="66" cy="36" r="4" fill="#facc15"/>`;

/** The card over the table, before and after a round. Its button is a sprite of its own. */
export function card(title: string, lines: readonly string[] = []): string {
  const top = lines.length ? 110 : 210;
  return full(
    `${EVERYWHERE}<rect x="24" y="${top}" width="312" height="${360 - top}" rx="16" fill="#0f172a" fill-opacity=".94" stroke="#475569"/>
    <g fill="#fff">${text(title, 180, top + 44, Math.min(26, 280 / widthOf(title)), middle)}
    ${lines.map((line, index) => text(line, 180, 250 + index * 17, 13, middle)).join('')}</g>
    ${lines.length ? `<g transform="translate(137 162) scale(.72 .57)">${PLACING}</g>` : ''}`,
  );
}

export const button = (label: string, colour = '#1d4ed8'): string =>
  svg(
    328,
    44,
    `<rect width="328" height="44" rx="8" fill="${colour}"/>${text(label, 164, 28, label.length > 34 ? 14 : 16, `${middle} fill="#fff"`)}`,
  );
/** The small ones at the upper edge. */
export const corner = (label: string, width: number): string =>
  svg(
    width,
    34,
    `<rect x="1" y="1" width="${width - 2}" height="32" rx="6" fill="#f1f5f9" stroke="#475569"/>${text(label, width / 2, 23, label.length === 1 ? 20 : 14, `${middle} fill="#0f172a"`)}`,
  );

export const turnTable = svg(
  44,
  34,
  `<rect x="1" y="1" width="42" height="32" rx="6" fill="#f1f5f9" stroke="#475569"/><g transform="translate(10 5)" color="#0f172a">${TURN_ARROWS}</g>`,
);

const disc = (radius: number, rings: readonly (readonly [number, string])[]) =>
  svg(
    radius * 2,
    radius * 2,
    rings
      .map(
        ([share, colour]) =>
          `<circle cx="${radius}" cy="${radius}" r="${radius * share}" fill="${colour}"/>`,
      )
      .join(''),
  );
export const puck = disc(PUCK * SCALE, [
  [1, '#facc15'],
  [0.6, '#eab308'],
]);
export const mallet = (player: Device): string =>
  disc(MALLET * SCALE, [
    [1, COLOURS[player][0]],
    [0.72, COLOURS[player][1]],
    [0.4, COLOURS[player][2]],
  ]);
/** Where the puck will come from. */
export const arrow = svg(28, 24, '<path d="M14 1 27 23H1z" fill="#facc15"/>');
export const digit = (value: string, colour: string, size: number): string =>
  svg(
    size,
    size * 1.2,
    text(value, size / 2, size * 0.95, size, `${middle} fill="${colour}"`),
  );
