/**
 * What two devices show and send to each other. The page and the project made of blocks do the same,
 * so either can play with either. The WebRTC and pairing blocks set the form of the rest:
 * the pairing codes (`twqr/3`), the data channel and the envelope of a message.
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
 * 1 sees the other, 2 wants to start, 3 has started. After the 3 comes, as soon as a code of
 * the connection was read, which of them were (see `MARKS_EACH`). The other one then shows only what is missing.
 */
export const FACING = 'TWAH';

/**
 * Which codes were read, a bit for each, 1 if it was. Every character of ASCII, control characters
 * included, holds seven: the first code is the highest bit of the first one, and the last one is filled
 * up with 0. So one character does for up to 7 codes, two for 14, and three for the 16 a message can have.
 */
export const MARKS_EACH = 7;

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

/**
 * Each of the codes of a connection stays this long. Face to face, the next one comes as soon as
 * the other device tells that it has read this one.
 */
export const TURN_MS = 350;
/**
 * Face to face, without news of another code read for this long, all codes go round again. What the
 * other device told may have been about an earlier message, or it may have dropped what it read.
 */
export const STALL_MS = 3000;
/**
 * The same for codes finer than the coarsest: what was not read goes on in codes one step coarser. A camera that
 * read a fine code once may do so only now and then, and waiting for it takes longer than more codes do.
 */
export const FINE_STALL_MS = 1000;
/**
 * Without a readable code for this long, connecting is given up, and both look for each other again.
 * Until then nothing that was read is dropped. A device that has read everything does not give up
 * for this reason at all: the connection needs no more codes. The other one cannot know that, so
 * this is no shorter than a connection may take.
 */
export const GIVE_UP_MS = 30_000;
/**
 * A device that has started, and sees that the other one has not, calls it for this long: it shows that it has
 * started in place of its codes. The other one wanted to start as well, but may have lost sight at that moment.
 * It starts when it reads that, unless the first one has already read something, which is about an earlier start.
 */
export const CALL_MS = 6000;
/** A device out of sight for this long may have begun anew, under another number. */
export const LOST_MS = 6000;

/**
 * How fine the codes of a connection may be, from the coarsest. The finer they are, the fewer it takes.
 * While the devices are being placed, each shows its status now and then as fine as this, filled up to
 * `length` characters, and tells which is the finest of the other device that it has read. So what the
 * cameras and screens can do at this distance shows by itself. Level L makes up for its weaker
 * correction with fewer codes; one that is not read simply stays in view.
 */
export const FINENESS = [
  { version: 10, level: 'M', length: 0 },
  { version: 16, level: 'L', length: 430 },
  { version: 20, level: 'L', length: 645 },
] as const;
/**
 * What was found out about that is kept while the same device is out of sight for no longer than this: a blurred
 * picture changes nothing about it. If the devices were moved apart meanwhile, the codes become coarser by themselves.
 */
export const KEEP_MS = 6000;
export const FILLING = 'x';
/** Each of these codes, and the usual one between them, stays this long. */
export const PROBE_MS = 200;
