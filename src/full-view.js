/**
 * The map in full view (ho-08.66; Andrew, 15 December 2026): it fills the
 * browser's window on the sheet's paper, and goes back. The map is never
 * redrawn, moved in the page or copied. The well that holds it, and that
 * already sizes it to the room there is, is lifted into the browser's top
 * layer (`popover`), out of the turning sheets it stands in; so the map
 * follows the window, and its zoom, its pin and an opening under way are what
 * they were.
 *
 * It comes and goes by fading, and only once it has been painted. Measured in
 * WebKit: lifting the map costs one painting of the whole drawing, about half
 * a second on a busy machine, and any move or scaling of it costs another,
 * during which nothing is seen; a fade costs none.
 *
 * What is beneath is made inert, on its containers. The map's own sheet is
 * not: that would have Safari work through every element of the drawing
 * (ho-08.65 Decision 2, measured).
 *
 * It names no browser global: the page hands it its elements and a way to wait
 * for a picture, and a test hands it stand-ins.
 */

/** How long a fade takes, in ms: one to come in, and one out and one in to go back. */
export const FULL_MS = 200;

/** As good as unseen, and painted all the same: a browser may leave what is at 0 unpainted. */
const UNSEEN = 0.001;

/**
 * Call back once what was just changed has been painted. A browser gives a few
 * quick frames first and then one long one, the painting: so wait a moment,
 * and then for a frame that comes soon after the last.
 * @param {{ now: () => number, frame: (fn: () => void) => unknown }} clock
 * @returns {(fn: () => void) => void}
 */
export const paintedBy = (clock) => (fn) => {
  const start = clock.now();
  let last = start;
  const look = () => {
    const now = clock.now();
    const settled = now - start >= 120 && now - last < 90;
    last = now;
    if (settled || now - start > 1500) fn();
    else clock.frame(look);
  };
  clock.frame(look);
};

/**
 * @typedef {Object} FullViewOpts
 * @property {HTMLElement} well holds the map, and sizes it to the room it has
 * @property {HTMLElement} frame the map's frame, inside the well
 * @property {HTMLElement} sheet the sheet the well leaves room in
 * @property {HTMLElement} bar the strip outside the map that holds Close; hidden at rest
 * @property {HTMLElement} closeButton
 * @property {() => HTMLElement[]} beneath the page's containers, the map's own left out
 * @property {() => boolean} reducedMotion
 * @property {(fn: () => void) => void} painted calls back once the page has been painted as it stands
 * @property {() => void} giveFocusBack
 */

/** @param {FullViewOpts} opts */
export function createFullView({ well, frame, sheet, bar, closeButton, beneath, reducedMotion, painted, giveFocusBack }) {
  /** @type {'closed' | 'open' | 'closing'} */
  let state = 'closed';
  /** The fade under way. @type {Animation | null} */
  let fading = null;

  const stopFading = () => {
    fading?.cancel();
    fading = null;
  };

  /**
   * Fade an element. One coming in is held unseen until it has been painted.
   * @param {HTMLElement} el @param {'in' | 'out'} way @param {() => void} [then]
   */
  const fade = (el, way, then) => {
    stopFading();
    const mine = el.animate([{ opacity: UNSEEN }, { opacity: 1 }], { duration: FULL_MS, easing: 'ease', fill: 'both', direction: way === 'in' ? 'normal' : 'reverse' });
    fading = mine;
    mine.finished.then(() => {
      if (fading !== mine) return;
      if (then) then();
      else stopFading();
    }, () => undefined); // cancelled: whoever cancelled it has gone on
    if (way === 'out') return;
    mine.pause();
    painted(() => {
      if (fading === mine) mine.play();
    });
  };

  /** The well back in its sheet, and the page as it was. */
  const settle = () => {
    state = 'closed';
    for (const el of beneath()) el.inert = false;
    giveFocusBack();
    well.hidePopover();
    for (const name of ['popover', 'role', 'aria-modal', 'aria-label']) well.removeAttribute(name);
    bar.hidden = true;
    sheet.style.minHeight = '';
  };

  return Object.freeze({
    /** Is the map in full view, or on its way out of it? */
    isOpen: () => state !== 'closed',

    open() {
      if (state !== 'closed') return;
      state = 'open';
      stopFading();
      // The well leaves the sheet: the sheet keeps its height, so nothing beneath moves.
      sheet.style.minHeight = `${sheet.getBoundingClientRect().height}px`;
      for (const el of beneath()) el.inert = true;
      bar.hidden = false;
      well.setAttribute('popover', 'manual');
      well.setAttribute('role', 'dialog');
      well.setAttribute('aria-modal', 'true');
      well.setAttribute('aria-label', 'The map in full view');
      well.showPopover();
      closeButton.focus({ preventScroll: true });
      if (!reducedMotion()) fade(well, 'in');
    },

    /** Go back to the page. @param {boolean} [immediate] without the fades, for a page that is turning */
    close(immediate = false) {
      if (state === 'closed' || (state === 'closing' && !immediate)) return;
      if (immediate || reducedMotion()) {
        stopFading();
        settle();
        return;
      }
      state = 'closing';
      fade(well, 'out', () => {
        settle();
        fade(frame, 'in');
      });
    },
  });
}
