import {
  FACE_ADDRESS,
  FACING,
  MARKS_EACH,
  PAGE_FACE_ADDRESS,
} from './protocol.js';

/**
 * How far a device is with the one it names: does not see it, sees it, asks it to start, has started.
 */
export const SIGHT = { none: 0, sees: 1, ready: 2, started: 3 } as const;
export type Sight = (typeof SIGHT)[keyof typeof SIGHT];

/** What a device facing another says about itself between the pairing codes. */
export interface FaceStatus {
  /** This device, for as long as the attempt lasts. */
  readonly from: string;
  /** The device it has recognised, if any. */
  readonly to: string;
  readonly sight: Sight;
  /** Once started: which codes of the other device were read. Nothing before the first. Filled up to a multiple of seven. */
  readonly read?: readonly boolean[];
}

const ID = /^[1-9][0-9]{5}$/u;
const WORD = new RegExp(
  `^${FACING}([1-9][0-9]{5})([1-9][0-9]{5})(?:([12])|3([^]{0,3}))$`,
  'u',
);

function pack(read: readonly boolean[]): string {
  let packed = '';
  for (let start = 0; start < read.length; start += MARKS_EACH) {
    const value = Array.from({ length: MARKS_EACH }).reduce<number>(
      (bits, _, offset) => bits * 2 + Number(read[start + offset] ?? false),
      0,
    );
    packed += String.fromCharCode(value);
  }
  return packed;
}

function unpack(packed: string): boolean[] {
  return [...packed].flatMap((character) => {
    const value = character.charCodeAt(0);
    return [64, 32, 16, 8, 4, 2, 1].map((bit) => (value & bit) !== 0);
  });
}

export function newFaceId(): string {
  const [random = 0] = crypto.getRandomValues(new Uint32Array(1));
  return String(100_000 + (random % 900_000));
}

/**
 * Until the other device is known this is the address of the page, so that any camera app can open it.
 * After that it is a short word, which makes a coarser code.
 */
export function formatStatus(status: FaceStatus, page: string): string {
  return status.to && status.sight
    ? `${FACING}${status.from}${status.to}${status.sight}${status.sight === SIGHT.started ? pack(status.read ?? []) : ''}`
    : `${address(page)}#${status.from}`;
}

/** The same for every way of writing the address of the page. */
function address(page: string): string {
  const { origin, pathname } = new URL(page);
  return origin + pathname.replace(/index\.html$/u, '');
}

export function parseStatus(
  text: string,
  page: string,
): FaceStatus | undefined {
  const [, from, to, sight, read] = WORD.exec(text) ?? [];
  if (from && to) {
    if (read && [...read].some((character) => character > '\x7f'))
      return undefined;
    return {
      from,
      to,
      sight: sight ? (Number(sight) as Sight) : SIGHT.started,
      ...(read ? { read: unpack(read) } : {}),
    };
  }
  const [place = '', id = '', more] = text.split('#');
  return more === undefined &&
    ID.test(id) &&
    [address(page), PAGE_FACE_ADDRESS, FACE_ADDRESS].includes(place)
    ? { from: id, to: '', sight: SIGHT.none }
    : undefined;
}
