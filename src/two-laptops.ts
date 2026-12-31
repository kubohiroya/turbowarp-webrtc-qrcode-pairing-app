export const TWO_LAPTOPS_BOX = '0 10 364 118';

/** Two laptops face to face, each seen by the camera of the other. */
export function twoLaptops(distance: string): string {
  // The left one, looking to the right; the right one is the same turned over.
  const laptop = `
    <path d="M90 38 276 14v80z" fill="#22c55e" opacity=".18"/>
    <path d="M82 104h90l4 3v4H82z" fill="#64748b"/>
    <path d="M100 102.5h60" stroke="#1e293b" stroke-width="3" stroke-dasharray="7 3"/>
    <path d="M82 108 76 31l6-1 7 76z" fill="#1e293b"/>
    <ellipse cx="85" cy="38" rx="3" ry="6" fill="#38bdf8" stroke="#0f172a" stroke-width="1.5"/>
    <path d="m86.5 50 3.5 38" stroke="#22c55e" stroke-width="4"/>`;
  return `<g>${laptop}</g><g transform="matrix(-1 0 0 1 364 0)">${laptop}</g>
    <text x="182" y="125" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor">${distance}</text>`;
}
