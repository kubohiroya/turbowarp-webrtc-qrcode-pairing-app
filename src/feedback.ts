/** Vibration for one code, and for a whole message, in milliseconds. */
const ONE = 60;
const ALL = [120, 60, 120, 60, 120, 60, 240];
/** While the other code is in view, and when it no longer is. */
const BEAT = 35;
const GONE = [70, 110, 70];
/** Something of the other device was read, but nothing that was still missing. */
const SEEN = '#94a3b8';
const FLASH_ONE_MS = 150;
const FLASH_ALL_MS = 300;

export type Vibration = 'accepted' | 'refused' | 'unsupported';

/**
 * A browser accepts the call even on a computer that has nothing to vibrate.
 * Browsers without the API, such as Safari, are told apart from ones that refuse it before a tap.
 */
export function vibrate(
  all: boolean,
  device: { vibrate?: (pattern: number | number[]) => boolean } = navigator,
): Vibration {
  if (typeof device.vibrate !== 'function') return 'unsupported';
  return device.vibrate(all ? ALL : ONE) ? 'accepted' : 'refused';
}

/** Like `vibrate`, for what the camera sees. Without the API, the light alone has to do. */
export function vibrateSight(
  inView: boolean,
  device: { vibrate?: (pattern: number | number[]) => boolean } = navigator,
): void {
  device.vibrate?.(inView ? BEAT : GONE);
}

/** Lights the edge of the screen, which works on every device. Codes arrive slowly enough not to flicker. */
export function flash(frame: HTMLElement, what: 'seen' | 'one' | 'all'): void {
  frame.style.borderColor = what === 'seen' ? SEEN : '';
  frame.animate([{ opacity: 1 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], {
    duration: what === 'all' ? FLASH_ALL_MS : FLASH_ONE_MS,
  });
}

/** One box per code, numbered as the other device numbers them, because they arrive in any order. */
export function drawProgress(
  boxes: HTMLElement,
  required: number,
  missing: readonly number[],
): void {
  boxes.replaceChildren(
    ...Array.from({ length: required }, (_, index) => {
      const box = document.createElement('span');
      box.className = missing.includes(index) ? '' : 'read';
      box.textContent = String(index + 1);
      return box;
    }),
  );
}
