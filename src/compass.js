/**
 * The turning compass (ho-08.67; Andrew, 15 December 2026: "maybe have the
 * compass spin while the map is redrawing?"). While a map draws itself, the
 * wind rose's points turn about the seal, which stays upright; as the map
 * comes to rest they slow to a stop, and give way to the rose on the plate.
 *
 * It lies over the map in a box of its own, exactly where the plate's rose
 * stands, and only that box's transform moves. So the browser can turn it
 * apart from the page's own work, and the long pauses while a frame of the
 * opening is composed do not stop it.
 *
 * The rose asserts no bearing (src/rose-map.js): its points repeat every
 * eighth of a turn but for the tremble of the hand. So the compass comes to
 * rest at the next eighth, not at the top of the circle, and a short fade
 * carries what little differs.
 *
 * It reads no URL and knows no seed but the one it is handed.
 */
import { roseParts } from './rose-map.js';
import { LANDED_TUNERS, roseRect } from './landed.js';

/** One whole turn while the map draws, ms. By eye. */
export const TURN_MS = 8000;

/** The fade from the compass at rest to the plate's own rose, ms. By eye. */
export const FADE_MS = 400;

/** The rose's points repeat every eighth of a turn. */
const EIGHTH = 45;

/**
 * From full speed to a stop at constant slowing: 2x - x², exactly. It starts
 * at twice its average speed, which is why `settleFrom` gives it twice the
 * time, so the points slow from the speed they were turning at.
 */
export const SLOWING = 'cubic-bezier(0.3333, 0.6667, 0.6667, 1)';

/** The sheet, in its own coordinates. */
const SHEET = { width: 1000, height: 620 };

/** The angle the points have reached, degrees in one turn. @param {number} ms how long they have turned */
export const angleAt = (ms) => ((ms % TURN_MS) / TURN_MS) * 360;

/**
 * How the points come to rest from an angle: on to an eighth of a turn, never
 * less than half of one away, so there is always room to slow down.
 * @param {number} angle @returns {{ to: number, ms: number }}
 */
export function settleFrom(angle) {
  const next = Math.ceil(angle / EIGHTH) * EIGHTH;
  const to = next - angle < EIGHTH / 2 ? next + EIGHTH : next;
  return { to, ms: (2 * (to - angle) * TURN_MS) / 360 };
}

/**
 * The compass's markup for a garden: its points and its hub, each a picture
 * of the plate's own rose at that seed.
 * @param {number} seed @returns {string}
 */
export function compassSvg(seed) {
  const r = roseRect(LANDED_TUNERS);
  const { points, hub } = roseParts({ cx: r.x + r.w / 2, cy: r.y + r.h / 2, radius: r.w / 2, seed, border: LANDED_TUNERS.roseBorder });
  const picture = (/** @type {string} */ name, /** @type {string} */ drawing) =>
    `<svg class="compass-${name}" viewBox="${r.x} ${r.y} ${r.w} ${r.h}">${drawing}</svg>`;
  return picture('points', points) + picture('hub', hub);
}

/** Where the compass lies on the sheet, as parts of its width and height. */
export function compassBox() {
  const r = roseRect(LANDED_TUNERS);
  const part = (/** @type {number} */ n, /** @type {number} */ of) => `${((n / of) * 100).toFixed(4)}%`;
  return { left: part(r.x, SHEET.width), top: part(r.y, SHEET.height), width: part(r.w, SHEET.width), height: part(r.h, SHEET.height) };
}

/**
 * @param {HTMLElement} el the compass's box, over the map
 * @param {(fn: () => void) => void} painted runs `fn` once what was just set
 *   is on the screen (src/full-view.js)
 */
export function createCompass(el, painted) {
  Object.assign(el.style, compassBox());
  /** The turn, while the points turn. @type {Animation | null} */
  let turning = null;
  /** Counts the maps drawn, so a rest that is overtaken by another map does nothing. */
  let drawing = 0;

  const points = () => /** @type {HTMLElement} */ (/** @type {unknown} */ (el.querySelector('.compass-points')));

  /** Take the compass away: the plate's rose stands beneath it. */
  const clear = () => {
    turning?.cancel();
    turning = null;
    el.hidden = true;
    el.innerHTML = '';
  };

  return Object.freeze({
    /** A map is being drawn: turn, from where the points stand if they turn already. @param {number} seed */
    turn(seed) {
      drawing += 1;
      const from = turning?.currentTime ?? 0;
      turning?.cancel();
      for (const a of el.getAnimations()) a.cancel(); // a fade begun by the map before
      el.innerHTML = compassSvg(seed);
      el.hidden = false;
      turning = points().animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: TURN_MS, iterations: Infinity });
      turning.currentTime = from;
    },

    /**
     * The map has come to rest: slow to a stop and give way to the plate's
     * rose. Once the plate is painted, because until then the page's clock
     * stands where the plate's composing began, behind what is on the screen.
     */
    settle() {
      const map = drawing;
      painted(() => {
        if (map !== drawing || !turning) return;
        const angle = angleAt(Number(turning.currentTime));
        const { to, ms } = settleFrom(angle);
        turning.cancel();
        turning = null;
        const slowing = points().animate([{ transform: `rotate(${angle}deg)` }, { transform: `rotate(${to}deg)` }], { duration: ms, easing: SLOWING, fill: 'forwards' });
        slowing.finished
          .then(() => (map === drawing ? el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, fill: 'forwards' }).finished : null))
          .then((fade) => {
            if (!fade || map !== drawing) return; // overtaken by another map, which has the box now
            clear();
            fade.cancel();
          })
          .catch(() => undefined); // the fade was cancelled by another map
      });
    },

    clear,
  });
}
