/**
 * What two devices show and send to each other. The page and the project made of blocks do the same,
 * so either can play with either. The WebRTC and pairing blocks set the form of the rest:
 * the pairing codes (`twqr/2`), the data channel and the envelope of a message.
 */
const ROOT =
  'https://kubohiroya.github.io/turbowarp-webrtc-qrcode-pairing-app/';

/**
 * A device that looks for another one shows one of these, `#` and its number,
 * so that any camera app can open the same thing.
 */
export const PAGE_FACE_ADDRESS = `${ROOT}face/`;
export const FACE_ADDRESS = `${ROOT}plus/face/`;

/**
 * A device that sees another one shows this, its own number, the number of the other one, and how far it is:
 * 1 sees the other, 2 wants to start, 3 has started.
 */
export const FACING = 'TWAH';

/** What the devices call themselves in the pairing codes: the one that shows its codes first, and the other. */
export const PEERS = { show: 'one', read: 'two' } as const;

/** The name and the channel of the messages of the game. */
export const GAME = 'hockey';
/** The first word of the device that read first: it is ready to play. One device may need a second longer than the other. */
export const READY = 'ready';
/** The first word of the device that showed its codes first, in answer to that: both play their part of the chord. */
export const CHIME = 'chime';
/** The chord does not wait longer than this for the other device. */
export const CHORD_PATIENCE_MS = 3000;

/** Each of the codes of a connection stays this long. */
export const TURN_MS = 350;
/**
 * Without a readable code for this long, connecting is given up, and both look for each other again.
 * Until then nothing that was read is dropped. A device that has read everything does not give up
 * for this reason at all: the connection needs no more codes. The other one cannot know that, so
 * this is no shorter than a connection may take.
 */
export const GIVE_UP_MS = 30_000;
/** A device out of sight for this long may have begun anew, under another number. */
export const LOST_MS = 6000;
