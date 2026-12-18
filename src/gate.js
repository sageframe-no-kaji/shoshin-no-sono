/**
 * The Garden Gate — the only component in the project that touches the URL.
 * Every URL is a door: filter state lives in query params, every state change
 * updates the URL, and the URL on load reproduces the state.
 *
 * parseState/serializeState are pure (the URL grammar, unit-testable with no
 * DOM); createGate is the thin adapter over location/history. Grammar:
 * `?theme=craft,agency&media=writing&status=shipped` — comma-separated values
 * within a category. Unknown params are ignored so future keys (focus, view)
 * degrade gracefully in both directions.
 *
 * The `seed` param (activated in ho-05 for the cartography layout) is a
 * parallel channel: it lives alongside the filter grammar rather than inside
 * FilterState, so the filter round-trip stays the catalog's contract.
 * `?seed=N` reproduces a layout, on a reload too; no seed means the garden
 * the visit keeps, or a fresh one on a first arrival and on every reload
 * (src/kept-map.js, ho-09.2). The Gate preserves an existing seed across filter changes so a
 * shared `?seed=N&theme=craft` door survives chip toggles; nothing in ho-05
 * writes a seed into the URL (exposing/locking the seed is deferred polish).
 * "New map" (ho-08.67) takes the seed out, since it names the map before.
 *
 * The view channel (ho-08.57) is a third, beside the filters and the seed: the
 * search typed in the column (`?q=…`). Like the seed it stays out of
 * FilterState, and every write preserves it. Ho-08.58 adds the selected work
 * to it (`?work=<id>`, the card the column shows) and the zoom (`?zoom`, the
 * map drawn at the work). Ho-08.59 adds the column's side (`?side=index`;
 * absent, the roads) and retires the fold: `?fold=1` is read as nothing and
 * never written. The Gate holds the ids as written: which ids the catalog
 * holds is the page's to judge, not the URL's.
 *
 * Ho-08.64 adds the Cartographer's Table (`?table`, present while the two
 * sheets are turned to it) to the view, the chosen doors (`?doors=method`) to
 * the filters, and a fourth channel: the Table's seed and dials, each under a
 * `t.` prefix (`?table&t.seed=11&t.gap=0.3`) so none can be taken for the
 * map's own `seed`. Like the seed they survive every other write, so the
 * Table opens as it was left.
 *
 * Ho-09.1 adds the seal (`?seal`, present while the column shows what the
 * Sageframe seal is) to the view. Like the Table it lies over the column's
 * other sides, which keep what they say beneath it, so closing it goes back
 * to the card or the side it covered.
 */

import { DIALS, dialValues } from './playground.js';

/** @typedef {{ themes: string[], media: string[], status: string[], types?: string[], buckets?: string[], doors?: string[] }} FilterState */

/** State key ↔ URL param. @type {ReadonlyArray<readonly [keyof FilterState, string]>} */
const CATEGORY_PARAMS = [
  ['types', 'type'],
  ['themes', 'theme'],
  ['buckets', 'bucket'],
  ['media', 'media'],
  ['status', 'status'],
  ['doors', 'doors'],
];

/**
 * Parse a query string (with or without leading '?') into filter state.
 * @param {string} search
 * @param {boolean} [portfolio] Translate retired theme IDs for a classified catalog.
 * @returns {FilterState}
 */
export function parseState(search, portfolio = false) {
  const params = new URLSearchParams(search);
  /** @type {FilterState} */
  const state = { themes: [], media: [], status: [] };
  for (const [key, param] of CATEGORY_PARAMS) {
    const raw = params.get(param);
    if (raw) {
      state[key] = raw
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean);
    }
  }
  if (portfolio) {
    /** @type {Record<string, string>} */
    const aliases = { infrastructure: 'tending', relationship: 'human-ai-collaboration' };
    state.themes = [...new Set(state.themes.map(t => Object.hasOwn(aliases, t) ? aliases[t] : t))];
  }
  return state;
}

/**
 * Serialize filter state into a query string ('' when empty). Built by hand
 * rather than URLSearchParams.toString() so commas stay literal — doors should
 * read clean.
 * @param {FilterState} state
 * @returns {string}
 */
export function serializeState(state) {
  /** @type {string[]} */
  const parts = [];
  for (const [key, param] of CATEGORY_PARAMS) {
    const values = state[key];
    if (values?.length) {
      parts.push(`${param}=${values.map(encodeURIComponent).join(',')}`);
    }
  }
  return parts.length > 0 ? `?${parts.join('&')}` : '';
}

/**
 * Parse the cartography layout seed. Missing, empty, or non-integer values
 * yield null (the page then draws the garden the visit keeps, or rolls a new one).
 * @param {string} search
 * @returns {number | null}
 */
export function parseSeed(search) {
  const raw = new URLSearchParams(search).get('seed');
  if (raw == null || raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isInteger(n) ? n : null;
}

/**
 * Parse the terrain render mode (ho-A-6.0, legacy). Either `contour` (the iso
 * renderer committed in ho-06) or `hachure` (the sidequest renderer). Kept
 * exported for ho-A-6.1 backward-compat: shared URLs from the sidequest still
 * resolve to the right layer state.
 * @typedef {'contour' | 'hachure'} RenderMode
 * @param {string} search
 * @returns {RenderMode}
 */
export function parseRender(search) {
  const raw = new URLSearchParams(search).get('render');
  return raw === 'hachure' ? 'hachure' : 'contour';
}

/**
 * Parse the terrain layers (ho-A-6.1). Two independent boolean flags — iso and
 * hachure — replace the ho-A-6.0 render-mode XOR. Either flag can be active or
 * inactive independently.
 *
 * Grammar: `?iso=1&hachure=1`. Presence-truthy values (`1`, `true`, empty
 * string) parse to `true`; absent or any other value to `false`.
 *
 * Backward-compat: if neither `iso` nor `hachure` is present in the URL, fall
 * back to legacy `?render=` parsing — `?render=hachure` → `{iso: false,
 * hachure: true}`, `?render=contour` (or absent) → `{iso: true, hachure: false}`.
 * When *either* new key is present, the new grammar wins and `?render=` is
 * ignored — the new keys are authoritative.
 *
 * Default (URL carries no layer keys and no `?render=`): `{iso: true,
 * hachure: false}` — preserves the iso-only experience that ships at v1.0.
 *
 * @typedef {{ iso: boolean, hachure: boolean }} TerrainLayers
 * @param {string} search
 * @returns {TerrainLayers}
 */
export function parseLayers(search) {
  const params = new URLSearchParams(search);
  const hasIso = params.has('iso');
  const hasHachure = params.has('hachure');
  if (!hasIso && !hasHachure) {
    // Legacy ?render= path.
    const mode = parseRender(search);
    return { iso: mode === 'contour', hachure: mode === 'hachure' };
  }
  // Each key falls back to its OWN default when absent: iso defaults true
  // (the v1.0 visitor experience), hachure defaults false. This way `?hachure=1`
  // means "add hachures to the iso plate," not "switch to hachure-only."
  const iso = hasIso ? isTruthy(params.get('iso')) : true;
  const hachure = hasHachure ? isTruthy(params.get('hachure')) : false;
  return { iso, hachure };
}

/** The history-state key under which the Gate keeps an entry's visit id. */
const VISIT_KEY = 'shoshinVisit';

/** The URL keys that name the terrain layers, exactly. */
const LAYER_KEYS = ['iso', 'hachure', 'render'];

/**
 * Does the URL name the terrain layers itself — an `iso`, `hachure` or
 * `render` parameter, by exact name? A page with a default of its own (the
 * tester boots with both layers) applies it only when this is false. An
 * unknown parameter such as `render-mode` is not a layer key.
 * @param {string} search
 * @returns {boolean}
 */
export function hasLayerKeys(search) {
  const params = new URLSearchParams(search);
  return LAYER_KEYS.some((k) => params.has(k));
}

/** Presence-truthy: '1', 'true', or empty (key present without a value). */
function isTruthy(/** @type {string | null} */ v) {
  if (v == null) return false;
  return v === '' || v === '1' || v.toLowerCase() === 'true';
}

/**
 * The column's sides (ho-08.59 Decision 1): Five Roads In, on arrival, and
 * the index with its search. A work's card is the third side, named by
 * `work`, over whichever of these opened it.
 * @typedef {'roads' | 'index'} Side
 */

/**
 * The column's view: the side it shows (ho-08.59 Decision 5) and the search
 * typed on the index (ho-08.57); and (ho-08.58 Decision 4) the work whose
 * card it shows, and whether the map is zoomed to it; and (ho-08.64 Decision
 * 5) whether both sheets are turned to the Cartographer's Table, over all of
 * the others, which keep what they say beneath it. `side`, `work`, `zoom` and
 * `table` may be left out where a caller has nothing to say of them; left out
 * they read as the roads, no card, no zoom and no Table. A search implies the index, so
 * a view on the roads carries none: the page clears it on the way back. And
 * (ho-09.1) whether the seal's side lies over the column; left out, it does not.
 * @typedef {{ side?: Side, q: string, work?: string | null, zoom?: boolean, table?: boolean, seal?: boolean }} ColumnView
 */

/**
 * Parse the column's view. `side` is the index for `?side=index`, or for any
 * search, and otherwise the roads; `zoom`, `table` and `seal` are presence-truthy, as
 * the layer flags are, so `?work=shodo&zoom` zooms, `?table` opens the Table and `?seal` the seal's side; `q` is the search as typed, trimmed
 * of nothing but the URL's encoding; `work` is the id as written, or null
 * when the URL names none. The retired `fold` is not read.
 * @param {string} search
 * @returns {{ side: Side, q: string, work: string | null, zoom: boolean, table: boolean, seal: boolean }}
 */
export function parseView(search) {
  const params = new URLSearchParams(search);
  const q = params.get('q') ?? '';
  const work = params.get('work')?.trim() || null;
  return {
    side: params.get('side') === 'index' || q.trim() !== '' ? 'index' : 'roads',
    q,
    work,
    zoom: isTruthy(params.get('zoom')),
    table: isTruthy(params.get('table')),
    seal: isTruthy(params.get('seal')),
  };
}

/**
 * The view's URL parts: `side=index` while the index shows (and so with any
 * search), `q` while a search is typed (a search of blanks is none),
 * `work=<id>` while a card is open, a bare `zoom` while the map is zoomed, a
 * bare `seal` while the seal's side shows and a bare `table` while the
 * Cartographer's Table is up.
 * The roads with no card emit nothing, so the arrival door stays clean.
 * @param {ColumnView} view
 * @returns {string[]}
 */
export function serializeView(view) {
  /** @type {string[]} */
  const parts = [];
  const searched = view.q.trim() !== '';
  if (view.side === 'index' || searched) parts.push('side=index');
  if (searched) parts.push(`q=${encodeURIComponent(view.q)}`);
  if (view.work) parts.push(`work=${encodeURIComponent(view.work)}`);
  if (view.zoom) parts.push('zoom');
  if (view.seal) parts.push('seal');
  if (view.table) parts.push('table');
  return parts;
}

/** What every key of the Table's dials begins with (ho-08.64 Decision 5). */
const DIAL_PREFIX = 't.';

/**
 * The Table's seed and dials, each read only at one of its own stops, or null
 * when the URL names none of them.
 * @param {string} search
 * @returns {import('./playground.js').Values | null}
 */
export function parseDials(search) {
  const params = new URLSearchParams(search);
  if (!DIALS.some((d) => params.has(DIAL_PREFIX + d.key))) return null;
  return dialValues(Object.fromEntries(DIALS.map((d) => [d.key, params.get(DIAL_PREFIX + d.key)])));
}

/**
 * The dials' URL parts: the seed always, so a copied door names its ground
 * even after a reset, and each dial that stands away from where it landed.
 * @param {import('./playground.js').Values | null} values
 * @returns {string[]}
 */
export function serializeDials(values) {
  if (!values) return [];
  const clean = dialValues(values);
  return DIALS.filter((d) => d.key === 'seed' || clean[d.key] !== d.landed).map((d) => `${DIAL_PREFIX}${d.key}=${clean[d.key]}`);
}

/**
 * Compose the query string for a URL: filters + view + seed + the layer flags
 * when they diverge from the default ({iso: true, hachure: false}) + the
 * Table's dials where it has any. Default state emits no layer keys, keeping
 * shareable URLs clean.
 * @param {FilterState} state
 * @param {number | null} seed
 * @param {TerrainLayers} layers
 * @param {ColumnView} view
 * @param {import('./playground.js').Values | null} dials
 * @returns {string}
 */
function serializeURL(state, seed, layers, view, dials) {
  /** @type {string[]} */
  const tail = serializeView(view);
  if (seed != null) tail.push(`seed=${seed}`);
  // Default is iso-only; emit keys only when state differs.
  if (!layers.iso) tail.push('iso=0');
  if (layers.hachure) tail.push('hachure=1');
  tail.push(...serializeDials(dials));
  const filters = serializeState(state);
  if (tail.length === 0) return filters;
  return filters ? `${filters}&${tail.join('&')}` : `?${tail.join('&')}`;
}

/**
 * Minimal structural view of window — what the Gate actually needs, and what
 * tests stub.
 * @typedef {Object} GateWindow
 * @property {{ pathname: string, search: string, href: string, assign?: (url: string) => void }} location
 * @property {{ pushState: (data: unknown, unused: string, url: string) => void,
 *   replaceState?: (data: unknown, unused: string, url: string) => void, state?: unknown }} history
 *   replaceState is used, where the window has it, for a search as it is typed;
 *   `state` is the current entry's state, where the Gate keeps its visit id;
 *   `assign` goes to another page
 * @property {(type: string, cb: () => void) => void} addEventListener
 */

/**
 * @param {GateWindow} win
 * @param {boolean} [portfolio]
 */
export function createGate(win, portfolio = false) {
  // Visit ids are unique within the tab's history: a prefix per page load, a
  // count within it. Not a secret and not a seed — only a name for an entry.
  const visitPrefix = Math.random().toString(36).slice(2, 10);
  let visits = 0;
  /** @type {Array<(s: FilterState) => void>} */
  const listeners = [];
  const notify = () => {
    const s = currentState();
    for (const cb of listeners) cb(s);
  };

  /** @returns {FilterState} */
  function currentState() {
    return parseState(win.location.search, portfolio);
  }

  /** The active layout seed, or null when the URL carries none. @returns {number | null} */
  function currentSeed() {
    return parseSeed(win.location.search);
  }

  /** The active terrain layers (ho-A-6.1). @returns {TerrainLayers} */
  function currentLayers() {
    return parseLayers(win.location.search);
  }

  /** Does the URL name the terrain layers itself? @returns {boolean} */
  function layersInURL() {
    return hasLayerKeys(win.location.search);
  }

  /**
   * The column's side (ho-08.59) and search (ho-08.57), its card and the
   * map's zoom (ho-08.58), whether the Table is up (ho-08.64) and whether the
   * seal's side shows (ho-09.1).
   * @returns {{ side: Side, q: string, work: string | null, zoom: boolean, table: boolean, seal: boolean }}
   */
  function currentView() {
    return parseView(win.location.search);
  }

  /** The Table's seed and dials; where the URL names none, as they landed. @returns {import('./playground.js').Values} */
  function currentDials() {
    return parseDials(win.location.search) ?? dialValues();
  }

  /**
   * Write a URL built from the current one with the given parts replaced.
   * @param {{ state?: FilterState, seed?: null, layers?: TerrainLayers, view?: ColumnView, dials?: import('./playground.js').Values }} next
   *   `seed: null` takes the seed out
   * @param {boolean} [replace] replace the history entry rather than push one
   */
  function write(next, replace = false) {
    const url = `${win.location.pathname}${serializeURL(
      next.state ?? currentState(),
      next.seed === null ? null : currentSeed(),
      next.layers ?? currentLayers(),
      next.view ?? currentView(),
      next.dials ?? parseDials(win.location.search),
    )}`;
    if (replace && win.history.replaceState) win.history.replaceState(win.history.state ?? null, '', url);
    else win.history.pushState({ [VISIT_KEY]: `${visitPrefix}.${++visits}` }, '', url);
    notify();
  }

  /**
   * The current history entry's visit id (ho-08.58, review F04): every entry
   * the Gate pushes carries a fresh one in its history state, and a replace
   * keeps the entry's own, so back and forward bring back the visit with the
   * entry. The page keeps per visit what belongs to it — the name that opened
   * a card. Null for an entry the Gate did not push (the arrival).
   * @returns {string | null}
   */
  function currentVisit() {
    const state = /** @type {Record<string, unknown> | null | undefined} */ (win.history.state);
    const visit = state && typeof state === 'object' ? state[VISIT_KEY] : undefined;
    return typeof visit === 'string' ? visit : null;
  }

  /**
   * Merge a partial state, push the new URL (so back walks filter history),
   * and notify listeners. An existing seed, layer config and view are
   * preserved across the change, unless `view` names a part to change with it
   * in the same step ("Show all" clears the chips and the search together).
   * @param {Partial<FilterState>} partial
   * @param {Partial<ColumnView>} [view]
   */
  function setState(partial, view = {}) {
    write({ state: { ...currentState(), ...partial }, view: { ...currentView(), ...view } });
  }

  /**
   * Merge a partial view and write the URL; filters, seed and layers are
   * preserved. A side, a card and a zoom are each a step in history, so back
   * and forward step through sides and cards; a search as it is typed passes
   * `{ replace: true }`, so back does not walk it a letter at a time.
   * @param {Partial<ColumnView>} partial
   * @param {{ replace?: boolean }} [opts]
   */
  function setView(partial, opts = {}) {
    write({ view: { ...currentView(), ...partial } }, opts.replace ?? false);
  }

  /**
   * Take the seed out of the URL (ho-08.67): the map it named is not the one
   * drawn any more. The history entry is replaced, so no step back leads to an
   * address that names a map the page has left.
   * @param {Partial<ColumnView>} [view] what of the view changes with it
   */
  function dropSeed(view = {}) {
    write({ seed: null, view: { ...currentView(), ...view } }, true);
  }

  /**
   * Turn both sheets to the Cartographer's Table (ho-08.64 Decision 5): a step
   * in history. The URL's own dials stand. An entry from before the dials were
   * moved carries none, as after back from the Table; there the Table opens at
   * `left`, the values it was left at, if it was left away from where it landed.
   * @param {import('./playground.js').Values | null} [left]
   */
  function openTable(left = null) {
    const moved = left != null && serializeDials(left).join('&') !== serializeDials(dialValues()).join('&');
    const dials = parseDials(win.location.search) ?? (moved ? left : undefined);
    write({ view: { ...currentView(), table: true }, ...(dials ? { dials } : {}) });
  }

  /**
   * Set the Table's seed and dials, everything else in the URL preserved. The
   * history entry is replaced, so back does not walk a dial stop by stop.
   * @param {import('./playground.js').Values} values
   */
  function setDials(values) {
    write({ dials: values }, true);
  }

  /**
   * Merge a partial layer config and push the new URL; filters and seed are
   * preserved. Listeners notify so the page re-renders.
   * @param {Partial<TerrainLayers>} partial
   */
  function setLayers(partial) {
    write({ layers: { ...currentLayers(), ...partial } });
  }

  /** The current view as a door. @returns {string} */
  function shareableURL() {
    return win.location.href;
  }

  /** @param {(s: FilterState) => void} cb */
  function onChange(cb) {
    listeners.push(cb);
  }

  /**
   * Does an address lead to another page of this site (ho-09)? Not to this
   * page under another choice, and not to anyone else's.
   * @param {string} href @returns {boolean}
   */
  function leadsAway(href) {
    const here = new URL(win.location.href);
    const there = new URL(href, here);
    return there.origin === here.origin && there.pathname !== here.pathname;
  }

  /** Go to another page, as a link to it would (ho-09). @param {string} href */
  function leave(href) {
    win.location.assign?.(href);
  }

  win.addEventListener('popstate', notify);

  return Object.freeze({
    currentState,
    currentSeed,
    currentLayers,
    layersInURL,
    currentView,
    currentVisit,
    currentDials,
    setState,
    setView,
    dropSeed,
    openTable,
    setDials,
    setLayers,
    shareableURL,
    leadsAway,
    leave,
    onChange,
  });
}
