import { messages } from './i18n.js';
import { twoDevices, TWO_DEVICES_BOX, type Device } from './two-devices.js';
import { TWO_LAPTOPS_BOX, twoLaptops } from './two-laptops.js';

export type { Device } from './two-devices.js';

/** A picture of one device showing its code to the camera of the other, as `you` see it. */
export function scene(you: Device, showing: Device): string {
  const does = (device: Device): string =>
    device === showing ? messages.sceneShow : messages.sceneScan;
  return `<svg viewBox="${TWO_DEVICES_BOX}" role="img" aria-label="${messages.sceneLabel(does(you), does(you === 1 ? 2 : 1))}">${twoDevices(you, showing, messages)}</svg>`;
}

/** Two laptops seen from the side, face to face, so that both keyboards lie between the screens. */
export function faceScene(): string {
  return `<svg viewBox="${TWO_LAPTOPS_BOX}" role="img" aria-label="${messages.sceneFace}">${twoLaptops(messages.sceneDistance)}</svg>`;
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
