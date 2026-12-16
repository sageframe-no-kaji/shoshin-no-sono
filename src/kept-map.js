/**
 * The visitor's map (ho-08.65; Andrew, 15 December 2026: "dont ever redraw
 * unless someone asks for it"). A visit is the browser's tab, and within it
 * the garden is drawn once. The first arrival draws a new one with its
 * opening; after that an address that names no seed means the garden already
 * drawn, at rest — the seal, the essay and back. A reload is someone asking
 * (Andrew, 16 December): the same garden, drawn again with its opening. An address that
 * names another seed is someone asking for another garden, which then becomes
 * the one kept. So is "New map" (ho-08.67), which asks for one no one has seen.
 *
 * The visit is the tab's session storage. Where storage is refused nothing is
 * kept, and every load is a first arrival. Nothing here touches the URL.
 */

/**
 * The seeds a page draws by, for the Cartographer to ask for: the garden kept,
 * if there is one, and after it, each time, a new one ("New map", ho-08.67).
 * @param {number | null} kept @param {() => number} [roll]
 * @returns {() => number}
 */
export function seedsAfter(kept, roll = () => Math.floor(Math.random() * 0x7fffffff)) {
  let next = kept;
  return () => {
    const seed = next ?? roll();
    next = null;
    return seed;
  };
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
