/**
 * A clock that can be held (ho-08.67). The garden's opening keeps its time by
 * the page's clock; while the sheets are turned to the Cartographer's Table no
 * one can see it, and drawing it there took the browser's time from the Table.
 * Held, its clock stands still: no timer comes due and no frame is drawn.
 * Let go, it goes on from where it stood.
 *
 * @param {import('./opening-player.js').OpeningClock} clock the page's own
 * @returns {import('./opening-player.js').OpeningClock & { hold: () => void, release: () => void }}
 */
export function createHeldClock(clock) {
  let behind = 0;
  /** When it was held, on the page's clock, or null while it runs. @type {number | null} */
  let heldAt = null;
  let count = 0;
  /** Everything waiting: a timer with its time on this clock, or a frame. @type {Map<number, { fn: () => void, at: number | null, real: unknown }>} */
  const waiting = new Map();

  const now = () => (heldAt ?? clock.now()) - behind;

  /** @param {number} id */
  const run = (id) => {
    const it = waiting.get(id);
    if (!it || heldAt !== null) return; // a frame already asked of the browser when the clock was held
    waiting.delete(id);
    it.fn();
  };

  /** @param {number} id */
  const set = (id) => {
    const it = waiting.get(id);
    if (!it) return;
    if (it.at === null) clock.frame(() => run(id));
    else it.real = clock.later(() => run(id), Math.max(0, it.at - now()));
  };

  /** @param {() => void} fn @param {number | null} at */
  const add = (fn, at) => {
    const id = ++count;
    waiting.set(id, { fn, at, real: null });
    if (heldAt === null) set(id);
    return id;
  };

  return Object.freeze({
    now,
    later: (/** @type {() => void} */ fn, /** @type {number} */ ms) => add(fn, now() + ms),
    frame: (/** @type {() => void} */ fn) => add(fn, null),
    clear(/** @type {unknown} */ handle) {
      const it = waiting.get(/** @type {number} */ (handle));
      if (it && it.real !== null) clock.clear(it.real);
      waiting.delete(/** @type {number} */ (handle));
    },
    hold() {
      if (heldAt !== null) return;
      heldAt = clock.now();
      for (const it of waiting.values()) if (it.real !== null) clock.clear(it.real);
    },
    release() {
      if (heldAt === null) return;
      behind += clock.now() - heldAt;
      heldAt = null;
      for (const id of [...waiting.keys()]) set(id);
    },
  });
}
