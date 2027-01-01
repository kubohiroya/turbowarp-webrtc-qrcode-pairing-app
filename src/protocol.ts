/**
 * What two devices show and send to each other. The page and the project made of blocks do the same,
 * so either can play with either. The WebRTC and pairing blocks set the form
 * of the rest: how they find each other face to face, the pairing codes (`twqr/3`), the data channel and the
 * envelope of a message.
 */
const ROOT =
  'https://kubohiroya.github.io/turbowarp-webrtc-qrcode-pairing-app/';

/**
 * A device that looks for another one shows one of these, `#` and its number,
 * so that any camera app can open the same thing.
 */
export const PAGE_FACE_ADDRESS = `${ROOT}face/`;
export const FACE_ADDRESS = `${ROOT}plus/face/`;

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

/** Each of the codes of a connection stays this long, when only one camera is used at a time. */
export const TURN_MS = 350;
