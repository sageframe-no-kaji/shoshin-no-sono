/**
 * Trace the tester's opening in Node (ho-08.56 Decision 3a): run the tester's
 * entry file against a stub DOM and a virtual clock, with motion allowed, and
 * record every frame the opening writes into `#map` (each write's sha256) and
 * every timer it sets (its delay), in order, until the map comes to rest. Two
 * trees whose traces match play the same beats with the same timings and draw
 * the same frames.
 *
 * Usage: `node tests/fixtures/trace-tester-opening.mjs [root] [seed]` prints
 * the trace's sha256, its length and its phases. `root` defaults to this
 * checkout; point it at an export of an earlier commit to compare. Not
 * shipped; not a test.
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** sha256 of a string, hex. @param {string} s */
const sha = (s) => createHash('sha256').update(s).digest('hex');

const OPEN = '<g id="plate-terrain">';
const SEAM = '</g><g id="plate-furniture">';
const NAMES = '<g id="plate-names">';
const ELEVATIONS = /<g id="plate-elevations">([^<]*(?:<text[^>]*>[^<]*<\/text>)*)<\/g>/;
/**
 * A frame as the tester drew it before ho-08.56: a plate from src/plate.js
 * loses exactly its two wrapping groups, the two groups ho-08.58 names inside
 * the ground (the elevations and the names, which close the ground) and its
 * data-work attributes, as in the identity proof; any other frame is left as
 * written.
 * @param {string} v
 */
export const unwrap = (v) =>
  v.startsWith(OPEN) && v.endsWith('</g>') && v.split(SEAM).length === 2
    ? v
        .slice(OPEN.length, -'</g>'.length)
        .replace(`</g>${SEAM}`, '')
        .replace(NAMES, '')
        .replace(ELEVATIONS, '$1')
        .replace(/ data-work="[^"]*"/g, '')
    : v;

/**
 * Trace one opening.
 * @param {string} root the tree whose src/cartography-page.js runs
 * @param {number} seed
 * @returns {Promise<{ events: string[], phases: string[] }>}
 */
export async function traceOpening(root, seed) {
  /** @type {string[]} */
  const events = [];
  let now = 0;
  let seq = 0;
  /** @type {{ at: number, n: number, fn: () => void, id: number }[]} */
  let queue = [];
  const schedule = (/** @type {() => void} */ fn, /** @type {number} */ delay, /** @type {string} */ kind) => {
    const id = ++seq;
    events.push(`${kind} ${Math.round(delay ?? 0)}`);
    queue.push({ at: now + Math.max(0, delay ?? 0), n: id, fn, id });
    return id;
  };
  const cancel = (/** @type {number} */ id) => {
    queue = queue.filter((q) => q.id !== id);
  };

  /** A stub element that records what is written into it. @param {string} name */
  const element = (name) => {
    /** @type {Map<string, any>} */
    let children = new Map();
    let html = '';
    const el = {
      textContent: '',
      style: {},
      dataset: {},
      setAttribute(/** @type {string} */ k, /** @type {string} */ v) {
        if (name.includes('circle')) events.push(`${name} ${k}=${v}`);
      },
      addEventListener() {},
      get innerHTML() {
        return html;
      },
      set innerHTML(v) {
        html = v;
        children = new Map();
        if (name === 'map' || name.startsWith('#emg')) events.push(`${name} = ${sha(unwrap(v))}`);
      },
      insertAdjacentHTML(/** @type {string} */ _w, /** @type {string} */ v) {
        html += v;
        if (name === 'map' || name.startsWith('#emg')) events.push(`${name} += ${sha(v)}`);
      },
      querySelector(/** @type {string} */ sel) {
        if (!html.includes(`id="${sel.replace(/^#/, '').split(' ')[0]}"`)) return null;
        if (!children.has(sel)) children.set(sel, element(sel));
        return children.get(sel);
      },
    };
    return el;
  };

  /** @type {Map<string, any>} */
  const els = new Map();
  const location = { pathname: '/cartography.html', search: `?seed=${seed}`, href: `http://localhost/cartography.html?seed=${seed}` };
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
    matchMedia: () => ({ matches: false }),
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    setTimeout: (/** @type {() => void} */ fn, /** @type {number} */ d) => schedule(fn, d, 'window.setTimeout'),
  };
  g.document = {
    getElementById(/** @type {string} */ id) {
      if (!els.has(id)) els.set(id, element(id));
      return els.get(id);
    },
  };
  g.fetch = async () => {
    const text = await readFile(path.join(root, 'works.json'), 'utf8');
    return { ok: true, json: async () => JSON.parse(text) };
  };
  const realTimers = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, performance: globalThis.performance };
  g.setTimeout = (/** @type {() => void} */ fn, /** @type {number} */ d) => schedule(fn, d, 'timeout');
  g.clearTimeout = (/** @type {number} */ id) => cancel(id);
  g.requestAnimationFrame = (/** @type {() => void} */ fn) => {
    const id = ++seq;
    queue.push({ at: now + 16, n: id, fn, id });
    return id;
  };
  Object.defineProperty(globalThis, 'performance', { value: { now: () => now }, configurable: true, writable: true });

  try {
    const entry = pathToFileURL(path.join(root, 'src/cartography-page.js')).href;
    await import(`${entry}?trace=${seed}-${Math.random()}`);
    /** @type {string[]} */
    const phases = [];
    const phaseNow = () => g.window.shoshin?.phase?.() ?? 'boot';
    for (let guard = 0; queue.length > 0 && guard < 200000; guard++) {
      queue.sort((a, b) => a.at - b.at || a.n - b.n);
      const next = /** @type {{ at: number, fn: () => void }} */ (queue.shift());
      now = next.at;
      next.fn();
      const p = phaseNow();
      if (phases[phases.length - 1] !== p) {
        phases.push(p);
        events.push(`phase ${p} @${Math.round(now)}`);
      }
    }
    return { events, phases };
  } finally {
    g.setTimeout = realTimers.setTimeout;
    g.clearTimeout = realTimers.clearTimeout;
    Object.defineProperty(globalThis, 'performance', { value: realTimers.performance, configurable: true, writable: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.resolve(process.argv[2] ?? here);
  const seed = Number(process.argv[3] ?? 42);
  const { events, phases } = await traceOpening(root, seed);
  console.log(JSON.stringify({ seed, trace: sha(events.join('\n')), events: events.length, phases }));
  if (process.env.TRACE_OUT) {
    const { writeFile } = await import('node:fs/promises');
    await writeFile(process.env.TRACE_OUT, events.join('\n'));
  }
}
