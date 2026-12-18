/**
 * The drawing this visit keeps (ho-08.67): the finished map, whole, so that a
 * return to the page (from About the Garden, or by a link back) finds it
 * there, and does not wait on an empty sheet while it is worked out again.
 *
 * What is kept is the map's own markup, with every work's mark still naming
 * its work, and beside it where each work stands and what the chips need
 * (`marks`). So what acts on a map just drawn (the zoom, the pin, the chips) acts on a kept one in the same way.
 *
 * One garden is kept, the last, in the tab's session storage beside its seed
 * (src/kept-map.js), and the Cartographer's Table keeps its island the same
 * way, under a key of its own. Each is compressed: near three million characters come to about
 * half a million bytes. It is kept for the catalog it was drawn from, and for
 * no other. Where storage or the browser's compression is refused, nothing is
 * kept and the map is worked out as before. Nothing here touches the URL.
 */

/**
 * The session-storage key of the drawing kept. It took a new name at ho-09,
 * when a map began to name all its marks: one kept by the older code is not used.
 */
export const DRAWING_KEY = 'shoshin:drawing-2';

/** The session-storage key of the Table's island. */
export const ISLAND_KEY = 'shoshin:island';

/**
 * A map at rest: what the page needs of a plate, drawn or kept.
 * @typedef {Pick<import('./plate.js').Plate, 'svg' | 'width' | 'height' | 'workPosition'> & { marks: import('./plate.js').PlateMarks | null }} RestingMap
 *   `marks` is what the chips act on; the Table's island has none, for no chip reaches it
 */

/** A name for a catalog, by what is in it (FNV-1a over its JSON). @param {unknown} catalog @returns {string} */
export function catalogStamp(catalog) {
  const text = JSON.stringify(catalog);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return `${text.length}.${(h >>> 0).toString(36)}`;
}

/** @param {BlobPart} part @param {GenericTransformStream} through @returns {Promise<Response>} */
const pass = async (part, through) => new Response(new Blob([part]).stream().pipeThrough(through));

/** @param {Uint8Array} bytes @returns {string} */
const toBase64 = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

/**
 * @param {() => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>} storage asks
 *   for the tab's session storage; asking may itself throw where it is refused
 * @param {string} stamp the catalog's (`catalogStamp`)
 * @param {string} [key] where it is kept
 */
export function createKeptDrawing(storage, stamp, key = DRAWING_KEY) {
  /** Counts the drawings handed over, so a slow one never lands on a newer. */
  let latest = 0;

  return Object.freeze({
    /**
     * Keep a map. @param {number | string} seed what names it: a garden's seed, an island's dials @param {RestingMap} map @param {string[]} ids every work that may be on it
     * @param {() => boolean} [wanted] asked once it is compressed, just before it is put away: is it
     *   still the one to keep? A page brought back from the browser's cache may finish a save the
     *   visit has since moved past (ho-09.2), and it must not land on the newer drawing.
     * @returns {Promise<void>}
     */
    async keep(seed, map, ids, wanted = () => true) {
      const mine = ++latest;
      try {
        const bytes = new Uint8Array(await (await pass(map.svg, new CompressionStream('gzip'))).arrayBuffer());
        if (mine !== latest || !wanted()) return;
        const points = ids.flatMap((id) => {
          const at = map.workPosition(id);
          return at ? [[id, at.x, at.y]] : [];
        });
        const held = storage();
        held.removeItem(key); // the one before, or there may be no room for both
        held.setItem(key, JSON.stringify({ seed, stamp, width: map.width, height: map.height, points, marks: map.marks, svg: toBase64(bytes) }));
      } catch {
        // Refused, or no room: the next return works the map out.
      }
    },

    /** The map kept under a name, or null. @param {number | string} seed @returns {Promise<RestingMap | null>} */
    async find(seed) {
      try {
        const kept = JSON.parse(storage().getItem(key) ?? 'null');
        if (!kept || kept.seed !== seed || kept.stamp !== stamp) return null;
        const bytes = Uint8Array.from(atob(kept.svg), (c) => c.charCodeAt(0));
        const svg = await (await pass(bytes, new DecompressionStream('gzip'))).text();
        /** @type {Map<string, { x: number, y: number }>} */
        const points = new Map(kept.points.map((/** @type {[string, number, number]} */ [id, x, y]) => [id, { x, y }]));
        const workPosition = (/** @type {string} */ id) => {
          const at = points.get(id);
          return at ? { ...at } : null;
        };
        return { svg, width: kept.width, height: kept.height, marks: kept.marks ?? null, workPosition };
      } catch {
        return null;
      }
    },
  });
}
