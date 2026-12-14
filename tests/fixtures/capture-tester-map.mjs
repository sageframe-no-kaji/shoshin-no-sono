/**
 * Capture the tester's resting `#map` markup in Node (ho-08.56 Decision 4).
 *
 * Runs the tester's own entry file, src/cartography-page.js, against a stub
 * DOM: a window whose URL carries `?seed=N` (and `&theme=craft` for the
 * filtered plate), no saved state, and prefers-reduced-motion on, so the
 * opening short-circuits to `render()` and the resting plate is written to
 * `#map` once. Nothing else is stubbed: the plate is drawn by the same code,
 * at the same landed dials and the same layers (iso and hachure, the tester's
 * boot state), as the page draws it.
 *
 * Usage: `node tests/fixtures/capture-tester-map.mjs` prints a JSON object of
 * sha256 hashes keyed `<seed>` and `<seed>:craft`. The reference hashes in
 * tests/fixtures/plate-reference.json were captured this way at commit
 * e69c30d, before the plate moved into src/plate.js. Not shipped; not a test.
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** The eight seeds of the identity proof (ho-08.56 Decision 4). */
export const SEEDS = [12345, 7, 2026, 1, 42, 99, 314, 5150];
/** The filtered plate: unfiltered, and under Craft. */
export const FILTERS = [
  { key: '', query: '' },
  { key: ':craft', query: '&theme=craft' },
];

/** sha256 of a string, hex. @param {string} s */
export const sha = (s) => createHash('sha256').update(s).digest('hex');

/**
 * A stub element: enough surface for the tester's boot to run, recording
 * what the page writes into it.
 */
const stubElement = () => ({
  innerHTML: '',
  textContent: '',
  style: {},
  dataset: {},
  setAttribute() {},
  addEventListener() {},
  querySelector: () => null,
  insertAdjacentHTML() {},
});

/**
 * Run the tester once at `search` and return what it wrote into `#map`.
 * @param {string} search the query string, with its leading '?'
 * @param {number} run a counter, so each run re-evaluates the entry module
 * @returns {Promise<string>}
 */
export async function testerMap(search, run) {
  /** @type {Map<string, ReturnType<typeof stubElement>>} */
  const els = new Map();
  const location = { pathname: '/cartography.html', search, href: `http://localhost/cartography.html${search}` };
  const g = /** @type {any} — the stub browser globals the entry file reads */ (globalThis);
  g.window = {
    location,
    history: {
      pushState(/** @type {unknown} */ _d, /** @type {string} */ _u, /** @type {string} */ url) {
        const i = url.indexOf('?');
        location.search = i < 0 ? '' : url.slice(i);
      },
    },
    addEventListener() {},
    matchMedia: () => ({ matches: true }),
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    setTimeout: () => 0,
  };
  g.document = {
    getElementById(/** @type {string} */ id) {
      if (!els.has(id)) els.set(id, stubElement());
      return els.get(id);
    },
  };
  g.fetch = async () => {
    const text = await readFile(path.join(root, 'works.json'), 'utf8');
    return { ok: true, json: async () => JSON.parse(text) };
  };
  const entry = pathToFileURL(path.join(root, 'src/cartography-page.js')).href;
  await import(`${entry}?run=${run}`);
  return els.get('map')?.innerHTML ?? '';
}

/** Every reference plate, hashed. @returns {Promise<Record<string, string>>} */
export async function captureAll() {
  /** @type {Record<string, string>} */
  const out = {};
  let run = 0;
  for (const seed of SEEDS) {
    for (const f of FILTERS) {
      out[`${seed}${f.key}`] = sha(await testerMap(`?seed=${seed}${f.query}`, run++));
    }
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(await captureAll(), null, 2));
}
