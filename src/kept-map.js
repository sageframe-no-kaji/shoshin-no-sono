/**
 * The visitor's map (ho-08.65; Andrew, 15 December 2026: "dont ever redraw
 * unless someone asks for it"). A visit is the browser's tab, and within it
 * the garden is drawn once. The first arrival draws a new one with its
 * opening; after that an address that names no seed means the garden already
 * drawn, at rest — the seal, the essay and back, by a link or by back and
 * forward. A reload is someone asking (ho-09.2; Andrew, 18 December: "A hard
 * refresh should build a new map!"): it does what "New map" (ho-08.67) does,
 * a garden no one has seen, with its opening, which becomes the one kept. An
 * address that names a seed is someone asking for that garden, on a reload
 * too, and it then becomes the one kept. A garden rolled for an address that
 * names none is kept from the moment it is chosen, before it is drawn, so
 * that a visitor who reloads at the Table and goes by About to the garden
 * finds it there, with its opening still to come.
 *
 * The visit is the tab's session storage. Where storage is refused nothing is
 * kept, and every load is a first arrival. Nothing here touches the URL.
 */

/** The seeds a roll can give, from 0 up to this, as the Gate's `?seed=` carries them. */
const SEEDS = 0x7fffffff;

/**
 * The seeds a page draws by, for the Cartographer to ask for (ho-08.67,
 * ho-09.2). The first is the garden the visit keeps, on a return; on a first
 * arrival or a reload it is a new one, never the garden just before it. After
 * it, each time, a new one ("New map"), unless the page has been told which
 * garden comes next (`resume`).
 * @param {number | null} kept the garden this visit keeps, if any
 * @param {boolean} reload whether the page was reloaded
 * @param {() => number} [roll]
 */
export function seedsFor(kept, reload, roll = () => Math.floor(Math.random() * SEEDS)) {
  /** @type {number | null} */
  let next = reload ? null : kept;
  /** The garden a new seed must not repeat: on a reload, the one before it. @type {number | null} */
  let before = kept;
  return Object.freeze({
    /** @returns {number} */
    next() {
      const queued = next;
      const avoid = before;
      next = null;
      before = null;
      if (queued != null) return queued;
      const seed = roll();
      return seed === avoid ? (seed + 1) % SEEDS : seed;
    },
    /** The next seed asked for is this one. @param {number} seed */
    resume(seed) {
      next = seed;
    },
  });
}

/**
 * A page the browser brings back whole from its cache, by back or forward,
 * shows the garden it showed when it was left. If the visit has chosen
 * another since, by a reload or "New map" on another page, that one is shown
 * instead, unless the page's address names its own (ho-09.2).
 * @param {number | null} kept the garden the visit keeps now
 * @param {number} shown the garden the page shows
 * @param {boolean} named whether the page's address names a seed
 * @returns {number | null} the garden to show instead, or null for none
 */
export const supersededBy = (kept, shown, named) => (named || kept === null || kept === shown ? null : kept);

/**
 * What a page brought back whole from the browser's cache does (ho-09.2,
 * review passes 1 and 2), for the page to carry out:
 *
 * - `stay`: it shows its own garden, settled, or has drawn nothing yet.
 * - `settle`: it shows its own garden half drawn. If that garden has come to
 *   rest since, on another page of the visit, the finished drawing is set at
 *   rest and the old opening stopped; if not, the opening goes on.
 * - `wait`: the visit has chosen another garden, no one has seen it yet, and
 *   the Table covers it. Whatever this page drew is put away and nothing is
 *   drawn, so that the garden's opening plays when it is first seen, here or
 *   on another page.
 * - `draw`: the visit has chosen another garden, and the page draws it: at
 *   rest if it has been drawn before, with its opening if not.
 *
 * @param {{ kept: number | null, shown: number, named: boolean, begun: boolean, settled: boolean, tableUp: boolean, drawn: (seed: number) => boolean }} page
 *   `kept` the garden the visit keeps now; `shown` the page's own; `named` whether its address names a
 *   seed; `begun` whether it began to draw; `settled` whether its drawing came to rest; `tableUp`
 *   whether the Table covers the garden; `drawn` whether the visit has drawn a garden
 * @returns {{ act: 'stay' | 'settle' | 'wait' | 'draw', seed: number }} what to do, and the garden it shows
 */
export function restored({ kept, shown, named, begun, settled, tableUp, drawn }) {
  const now = supersededBy(kept, shown, named);
  if (now === null) return { act: begun && !settled ? 'settle' : 'stay', seed: shown };
  if (!begun || (tableUp && !drawn(now))) return { act: 'wait', seed: now };
  return { act: 'draw', seed: now };
}

/**
 * Did the visitor reload the page? A return to it, by a link or by back, is
 * not a reload. @param {Pick<Performance, 'getEntriesByType'>} performance
 */
export const reloaded = (performance) => {
  const arrival = /** @type {PerformanceNavigationTiming | undefined} */ (performance.getEntriesByType('navigation')[0]);
  return arrival?.type === 'reload';
};

/** The session-storage key of the garden last drawn, by its seed. */
export const MAP_KEY = 'shoshin:map';

/** The session-storage key that says a seed's opening has played. @param {number} seed */
export const openingKey = (seed) => `shoshin:opening:${seed}`;

/**
 * @param {() => Pick<Storage, 'getItem' | 'setItem'>} storage asks for the
 *   tab's session storage; asking may itself throw where it is refused
 */
export function createKeptMap(storage) {
  /** @param {string} key @returns {string | null} */
  const read = (key) => {
    try {
      return storage().getItem(key);
    } catch {
      return null;
    }
  };

  return Object.freeze({
    /** The garden this visit has drawn, for an address that names none; null before the first. @returns {number | null} */
    seed() {
      const raw = read(MAP_KEY);
      return raw != null && /^-?\d+$/.test(raw) ? Number(raw) : null;
    },

    /** Has this visit drawn this garden already? Then it comes straight to rest. @param {number} seed */
    drawn: (seed) => read(openingKey(seed)) === '1',

    /**
     * This garden is chosen, and is the one kept, though it has not been
     * drawn: its opening is still to come, wherever it is first seen.
     * @param {number} seed
     */
    choose(seed) {
      try {
        storage().setItem(MAP_KEY, String(seed));
      } catch {
        // Storage refused: nothing is kept.
      }
    },

    /** This garden is being drawn: its opening is spent, and it is the one kept. @param {number} seed */
    keep(seed) {
      try {
        const held = storage();
        held.setItem(openingKey(seed), '1');
        held.setItem(MAP_KEY, String(seed));
      } catch {
        // Storage refused: the next load is a first arrival again.
      }
    },
  });
}
