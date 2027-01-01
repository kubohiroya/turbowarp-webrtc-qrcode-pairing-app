/**
 * On an iPhone the table begins upside down. The lower edges of two iPhones then lie together, as
 * bringing the upper edges together offers to exchange contacts (NameDrop).
 */
export const isIPhone = (userAgent: string): boolean =>
  /iPhone|iPod/.test(userAgent);

export const UPSIDE_DOWN_AT_FIRST =
  typeof navigator !== 'undefined' && isIPhone(navigator.userAgent);

/** An arrow up and an arrow down, drawn, as not every font has the sign. */
export const TURN_ARROWS =
  '<path d="M8 20V4M3.5 8.5 8 4l4.5 4.5M16 4v16M11.5 15.5 16 20l4.5-4.5" fill="none" stroke="currentColor" stroke-width="2.4"/>';
export const TURN_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true">${TURN_ARROWS}</svg>`;
