import { messages } from './i18n.js';

/** Device 1 is the one that shows its code first. */
export type Device = 1 | 2;

/**
 * A picture of one device showing its code to the camera of the other.
 * The user of device 1 is always the blue one on the left, and that of device 2 the orange one on the
 * right. The one who is looking at the picture is drawn larger.
 */
export function scene(you: Device, showing: Device): string {
  const person = (device: Device, x: number, color: string): string =>
    `<g fill="${color}" transform="translate(${x} 104) scale(${device === you ? 1.45 : 0.8})"><circle cy="-62" r="14"/><path d="M-24 0v-22a24 24 0 0 1 48 0v22z"/></g>`;
  const code = (x: number, y: number, unit: number): string =>
    [
      [0, 0],
      [5, 0],
      [0, 5],
    ]
      .map(
        ([a = 0, b = 0]) =>
          // A ring with a dot in it, as in the corners of a real code.
          `<path fill-rule="evenodd" d="M${x + a * unit} ${y + b * unit}h${3 * unit}v${3 * unit}h-${3 * unit}zm${unit * 0.6} ${unit * 0.6}v${unit * 1.8}h${unit * 1.8}v-${unit * 1.8}z"/>` +
          `<path d="M${x + (a + 1.1) * unit} ${y + (b + 1.1) * unit}h${unit * 0.8}v${unit * 0.8}h-${unit * 0.8}z"/>`,
      )
      .concat(
        [
          [4, 1],
          [4, 4],
          [6, 4],
          [5, 5],
          [7, 6],
          [4, 7],
          [6, 7],
          [1, 4],
        ].map(
          ([a = 0, b = 0]) =>
            `<path d="M${x + a * unit} ${y + b * unit}h${unit}v${unit}h-${unit}z"/>`,
        ),
      )
      .join('');
  // What the camera sees starts as a point at its lens and widens towards the code.
  // Drawn with the showing side on the left, and turned over when that is the other person.
  const devices = `
    <path d="M222 72 152 40v62z" fill="#22c55e" opacity=".3"/>
    <rect x="84" y="40" width="66" height="62" rx="6" fill="#fff" stroke="#334155" stroke-width="4"/>
    <g fill="#111">${code(97, 51, 5)}</g>
    <rect x="236" y="36" width="44" height="72" rx="7" fill="#1e293b" stroke="#64748b" stroke-width="3"/>
    <rect x="243" y="54" width="30" height="36" fill="#fff"/><g fill="#111">${code(246, 60, 3)}</g>
    <path d="M235 62h-5v-3h-9v26h9v-3h5z" fill="#1e293b" stroke="#64748b" stroke-width="2" stroke-linejoin="round"/>
    <ellipse cx="221" cy="72" rx="5" ry="12" fill="#38bdf8" stroke="#0f172a" stroke-width="2"/>
    <ellipse cx="219.5" cy="67" rx="1.3" ry="3.5" fill="#fff"/>`;
  const does = (device: Device): string =>
    device === showing ? messages.sceneShow : messages.sceneScan;
  const label = (device: Device): string => {
    const [name, size] =
      device === you ? [messages.sceneYou, 23] : [messages.sceneOther, 13];
    const place = device === 1 ? 'x="4"' : 'x="360" text-anchor="end"';
    return `<text ${place} y="132" font-size="13" font-weight="700" fill="currentColor"><tspan font-size="${size}">${name}</tspan><tspan dx="5">${does(device)}</tspan></text>`;
  };
  return `<svg viewBox="0 -8 364 147" role="img" aria-label="${messages.sceneLabel(does(you), does(you === 1 ? 2 : 1))}">
    ${person(1, 39, '#2563eb')}${person(2, 325, '#ea580c')}
    <g${showing === 1 ? '' : ' transform="matrix(-1 0 0 1 364 0)"'}>${devices}</g>
    ${label(1)}${label(2)}</svg>`;
}

/** Two laptops seen from the side, face to face, so that both keyboards lie between the screens. */
export function faceScene(): string {
  // The left one, looking to the right; the right one is the same turned over.
  const laptop = `
    <path d="M90 38 276 14v80z" fill="#22c55e" opacity=".18"/>
    <path d="M82 104h90l4 3v4H82z" fill="#64748b"/>
    <path d="M100 102.5h60" stroke="#1e293b" stroke-width="3" stroke-dasharray="7 3"/>
    <path d="M82 108 76 31l6-1 7 76z" fill="#1e293b"/>
    <ellipse cx="85" cy="38" rx="3" ry="6" fill="#38bdf8" stroke="#0f172a" stroke-width="1.5"/>
    <path d="m86.5 50 3.5 38" stroke="#22c55e" stroke-width="4"/>`;
  return `<svg viewBox="0 10 364 118" role="img" aria-label="${messages.sceneFace}">
    <g>${laptop}</g><g transform="matrix(-1 0 0 1 364 0)">${laptop}</g>
    <text x="182" y="125" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor">${messages.sceneDistance}</text></svg>`;
}

/** Two devices that make one table, for the page to set in motion. */
export function tableScene(): string {
  const device = (x: number): string =>
    `<rect x="${x}" y="2" width="128" height="96" rx="8" fill="#0f2747" stroke="#94a3b8" stroke-width="4"/>`;
  const mallet = (side: string, rim: string, knob: string): string =>
    `<g class="${side}"><circle r="11" fill="${rim}"/><circle r="5" fill="${knob}"/></g>`;
  return (
    `<svg viewBox="0 0 264 100" role="img" aria-label="${messages.tableLabel}">${device(2)}${device(134)}` +
    '<circle cx="132" cy="50" r="22" fill="none" stroke="#38bdf8" stroke-width="1.5"/>' +
    '<path d="M6 32v36" stroke="#0ea5e9" stroke-width="4"/><path d="M258 32v36" stroke="#f43f5e" stroke-width="4"/>' +
    `${mallet('left', '#0ea5e9', '#7dd3fc')}${mallet('right', '#f43f5e', '#fda4af')}<circle class="puck" r="7" fill="#facc15"/></svg>`
  );
}
