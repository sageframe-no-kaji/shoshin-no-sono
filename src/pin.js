/**
 * The pin on the selected work (ho-08.65 Decision 4): a surveyor's pin, a round
 * terracotta head on a fine ink shaft, its point on the work. Andrew chose the
 * form and its size on the real map, 15 December 2026, without a highlight on
 * the head. It belongs to the ground: src/main.js sets it last inside
 * `#plate-terrain`, so it moves and grows with the land and stands over every
 * mark and name. Pure: a point in, markup out.
 */
import { REGISTER } from './register.js';

/** The pin's id in the map. */
export const PIN_ID = 'plate-pin';

/** The pin's size against the size it was chosen at. One named tuner. */
export const PIN_SIZE = 1;

/**
 * The pin with its point at a work's point. Beneath the shaft and the head
 * runs a thin edge of the sheet's paper, so they read over the hachures.
 * @param {{ x: number, y: number }} point in the ground's coordinates
 * @returns {string}
 */
export function pinSvg({ x, y }) {
  const { ink, paper, terra } = REGISTER;
  const shaft = 'd="M0 0L9 -34" stroke-linecap="round"';
  const head = 'cx="10.3" cy="-39"';
  return (
    `<g id="${PIN_ID}" transform="translate(${x.toFixed(1)},${y.toFixed(1)}) scale(${PIN_SIZE})">` +
    `<path ${shaft} stroke="${paper}" stroke-width="2.6" opacity="0.75"/>` +
    `<path ${shaft} stroke="${ink}" stroke-width="1.3"/>` +
    `<circle ${head} r="9" fill="${paper}" opacity="0.9"/>` +
    `<circle ${head} r="7.4" fill="${terra}" stroke="${ink}" stroke-width="0.6"/>` +
    `</g>`
  );
}
