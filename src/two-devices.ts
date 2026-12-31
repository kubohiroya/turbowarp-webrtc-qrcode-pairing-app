/** Device 1 is the one that shows its code first. */
export type Device = 1 | 2;

/** The part of the texts that stands in the picture. */
export interface DeviceWords {
  readonly sceneYou: string;
  readonly sceneOther: string;
  readonly sceneShow: string;
  readonly sceneScan: string;
}

/** What the picture takes up. */
export const TWO_DEVICES_BOX = '0 -8 364 147';

/**
 * A picture of one device showing its code to the camera of the other.
 * The user of device 1 is always the blue one on the left, and that of device 2 the orange one on the
 * right. The one who is looking at the picture is drawn larger. It is shared with the SB3, so it
 * brings neither the frame nor the language.
 */
export function twoDevices(
  you: Device,
  showing: Device,
  words: DeviceWords,
): string {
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
    device === showing ? words.sceneShow : words.sceneScan;
  const label = (device: Device): string => {
    const [name, size] =
      device === you ? [words.sceneYou, 23] : [words.sceneOther, 13];
    const place = device === 1 ? 'x="4"' : 'x="360" text-anchor="end"';
    return `<text ${place} y="132" font-size="13" font-weight="700" fill="currentColor"><tspan font-size="${size}">${name}</tspan><tspan dx="5">${does(device)}</tspan></text>`;
  };
  return `${person(1, 39, '#2563eb')}${person(2, 325, '#ea580c')}
    <g${showing === 1 ? '' : ' transform="matrix(-1 0 0 1 364 0)"'}>${devices}</g>
    ${label(1)}${label(2)}`;
}
