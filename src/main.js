/**
 * The public page's entry (ho-08.57) — the only file on this page that touches
 * the DOM. It wires the Indexer, the Gate, the plate's opening, the filters
 * and the column: it renders their markup, plays the opening into the map,
 * and turns clicks, typing and the fold into Gate writes. Browser-only wiring,
 * no logic — excluded from coverage by design (vitest.config.mjs); the pieces
 * it assembles (src/filters.js, src/column.js, src/gate.js, src/indexer.js,
 * src/plate.js, src/opening-player.js) are each tested.
 *
 * The map does not follow the filters in this ho: it is composed once, on the
 * empty state, at the landed dials and layers, so it is the plate the tester
 * draws at the same seed.
 *
 * Ho-08.58 adds the card and the zoom: a work's name turns the column over to
 * its card (src/card.js), and the card can draw the map's ground at the zoom
 * with the work at the centre (src/zoom.js), the furniture left in place. The
 * selection rides in the URL through the Gate, so back and forward step
 * through cards. Neither a card nor a zoom plays the opening again: it is
 * played once, below, on arrival.
 */
import { createIndexer, loadWorks } from './indexer.js';
import { createGate } from './gate.js';
import { createCartographer, sampled } from './cartographer.js';
import { LANDED_TUNERS } from './landed.js';
import { LANDED_LAYERS } from './plate.js';
import { playOpening } from './opening-player.js';
import { filtersHtml, anyChip, onMapCount, listedCount } from './filters.js';
import { columnHtml, columnHeadHtml, indexHtml, shownIds } from './column.js';
import { cardHtml, cardBarHtml, CARD_HEADING } from './card.js';
import { WHOLE, ZOOM_MS, zoomView, zoomedReserves, viewTransform, typeScaleFor, zoomLabel } from './zoom.js';

const indexer = createIndexer(await loadWorks('./works.json'));
const gate = createGate(window, !!indexer.portfolio);
const carto = createCartographer(indexer, gate);
window.indexer = indexer;

/** @param {string} id @returns {HTMLElement} */
const byId = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
const filtersEl = byId('filters');
const columnEl = byId('column');
const cardEl = byId('card');
const turnEl = byId('turn');
const zoomBar = byId('zoom-bar');
const zoomNote = byId('zoom-note');
const map = /** @type {SVGSVGElement} */ (/** @type {unknown} */ (byId('map')));
const MAP_LABEL = map.getAttribute('aria-label') ?? '';

/** The resting plate, once the opening has come to rest. @type {import('./plate.js').Plate | null} */
let plate = null;

const onMap = onMapCount(indexer);

// ── The filters and the column ─────────────────────────────────────────────

/** What the filters last showed: the chips and the search. */
let filtersKey = '';

/**
 * Re-render the filters when what they show changes — the chips or the
 * search — and only then, so a render that changes nothing of theirs (the
 * opening coming to rest, a card, a zoom) leaves their controls, the focus
 * and an open "i" note exactly as they were (review F04). When they are
 * re-rendered, focus stays on the control that had it: a chip by its
 * category and value, an "i" by the note it describes.
 */
const renderFilters = () => {
  const state = gate.currentState();
  const view = gate.currentView();
  const key = JSON.stringify([state, view.q]);
  if (key === filtersKey) return;
  filtersKey = key;
  const shown = shownIds(indexer, state, view.q).size;
  const narrowed = anyChip(state) || view.q.trim() !== '';
  const focused = document.activeElement;
  const keep = focused instanceof HTMLButtonElement && filtersEl.contains(focused) ? focused : null;
  // The count's whole is the listing under this state, so its part cannot exceed it (review F06).
  filtersEl.innerHTML = filtersHtml(indexer, state, { shown, listed: listedCount(indexer, state), onMap, narrowed });
  if (keep) {
    const { category, value } = keep.dataset;
    const note = keep.getAttribute('aria-describedby');
    const selector = category && value
      ? `[data-category="${CSS.escape(category)}"][data-value="${CSS.escape(value)}"]`
      : note
        ? `[aria-describedby="${CSS.escape(note)}"]`
        : keep.dataset.action
          ? `[data-action="${CSS.escape(keep.dataset.action)}"]`
          : null;
    const next = selector ? filtersEl.querySelector(selector) : null;
    if (next instanceof HTMLButtonElement) next.focus();
  }
};

/** The column's parts, found after its first render. */
let parts = /** @type {{ head: HTMLElement, body: HTMLElement, roads: HTMLElement, doors: HTMLElement, fixed: HTMLElement, search: HTMLInputElement, index: HTMLElement } | null} */ (null);

const renderColumn = () => {
  const state = gate.currentState();
  const view = gate.currentView();
  if (!parts) {
    columnEl.innerHTML = columnHtml(indexer, state, view);
    const q = /** @param {string} s */ (s) => /** @type {HTMLElement} */ (columnEl.querySelector(s));
    parts = {
      head: q('.column-head'),
      body: q('#column-body'),
      roads: q('#roads'),
      doors: q('#door-line'),
      fixed: q('.column-fixed'),
      search: /** @type {HTMLInputElement} */ (q('#q')),
      index: q('#index'),
    };
    return;
  }
  // The fold: the roads and the line of doors trade places; the search and
  // the index stay as they are.
  const folded = parts.roads.hidden;
  if (folded !== view.fold) {
    const hadFocus = parts.head.contains(document.activeElement);
    parts.head.innerHTML = columnHeadHtml(view);
    parts.roads.hidden = view.fold;
    parts.doors.hidden = !view.fold;
    if (hadFocus) /** @type {HTMLElement} */ (parts.head.querySelector('[data-action="fold"]')).focus();
  }
  // A search the visitor did not type here (back, forward, Show all).
  if (parts.search.value.trim() !== view.q.trim()) parts.search.value = view.q;
  // The index is set afresh only when what it lists changes, so opening and
  // closing a card leaves its rows, and the name that opened the card, as
  // they were.
  const key = JSON.stringify([state, view.q]);
  if (key !== indexKey) {
    indexKey = key;
    parts.index.innerHTML = indexHtml(indexer, shownIds(indexer, state, view.q));
  }
};
/** What the index last listed: the filters and the search. */
let indexKey = '';

// ── The card (ho-08.58 Decisions 1 and 2) ──────────────────────────────────

/** Honour prefers-reduced-motion: the turn, the zoom and the opening are immediate. */
function reduceMotion() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * The work the URL selects, if the catalog holds it. An id it does not hold
 * is no selection, and does no harm.
 * @returns {import('./indexer.js').Work | null}
 */
const selected = () => {
  const id = gate.currentView().work;
  return (id && indexer.getWork(id)) || null;
};

/**
 * Does the map draw this work? The resting plate knows; before it rests, the
 * Cartographer's own rule for what the map samples answers.
 * @param {import('./indexer.js').Work} work
 */
const drawn = (work) => (plate ? plate.workPosition(work.id) != null : sampled(work));

/** Is the map zoomed to the selected work, as the URL has it? */
const zoomWanted = () => {
  const work = selected();
  return work != null && gate.currentView().zoom && drawn(work) ? work : null;
};

/** The card shown on the back, and the history entry (the visit) that shows it. */
let shown = /** @type {string | null} */ (null);
let shownVisit = /** @type {string | null} */ (null);

/**
 * The control that opened each visit's card, by the visit — the history entry
 * the Gate names (review F04, pass 2). The return target belongs to the visit,
 * not to the work: a work opened twice, from two places, has two openers.
 * A card reached from another card — a related work, a range's summit —
 * inherits the opener of the visit it was reached from, and so does an entry
 * that keeps the same card (a zoom, a chip). Back and forward bring a visit
 * back with its entry, so its card closes to its own opener.
 * @type {Map<string, HTMLElement>}
 */
const openers = new Map();

/**
 * Where focus returns when a visit's card closes (ho-08.58 Decision 1, as
 * ruled after review F04): the control that opened that visit's card; if it
 * no longer stands (a search has since hidden it), the work's name in the
 * index, if the index lists it; otherwise the column's heading.
 * @param {string} closing the work whose card is closing
 * @param {string | null} visit the visit that showed it
 * @returns {HTMLElement | null}
 */
const returnTarget = (closing, visit) => {
  const opener = visit ? openers.get(visit) : undefined;
  if (opener?.isConnected && opener.offsetParent !== null) return opener;
  const row = parts?.index.querySelector(`[data-open="${CSS.escape(closing)}"]`);
  if (row instanceof HTMLElement && row.offsetParent !== null) return row;
  return columnEl.querySelector('.column-title');
};

const renderCard = () => {
  const work = selected();
  const state = gate.currentState();
  const turned = turnEl.hasAttribute('data-turned');
  if (!work) {
    if (!turned) return;
    const hadFocus = cardEl.contains(document.activeElement) || document.activeElement === document.body;
    const closing = shown;
    const closingVisit = shownVisit;
    turnEl.removeAttribute('data-turned');
    cardEl.inert = true;
    columnEl.inert = false;
    shown = null;
    shownVisit = null;
    if (hadFocus && closing) returnTarget(closing, closingVisit)?.focus({ preventScroll: true });
    return;
  }
  // An entry that keeps the card it came from (a zoom, a chip) keeps its opener.
  const visit = gate.currentVisit();
  if (visit && !openers.has(visit) && shown === work.id && shownVisit) {
    const kept = openers.get(shownVisit);
    if (kept) openers.set(visit, kept);
  }
  shownVisit = visit;
  const opts = { onMap: drawn(work), zoomed: zoomWanted() != null, state };
  if (shown === work.id) {
    // The same card: set its bar and its theme chips as the URL now has them,
    // leaving "More" as the visitor left it.
    const bar = /** @type {HTMLElement} */ (cardEl.querySelector('.card-bar'));
    const hadFocus = bar.contains(document.activeElement);
    bar.innerHTML = cardBarHtml(opts);
    for (const chip of cardEl.querySelectorAll('.card-themes .chip')) {
      if (chip instanceof HTMLElement) chip.setAttribute('aria-pressed', String(state.themes.includes(chip.dataset.value ?? '')));
    }
    if (hadFocus) {
      const next = /** @type {HTMLElement | null} */ (zoomBar.hidden ? bar.querySelector('[data-action="zoom"]') : zoomBar.querySelector('button'));
      next?.focus({ preventScroll: true });
    }
    return;
  }
  cardEl.innerHTML = cardHtml(indexer, work, opts);
  cardEl.setAttribute('aria-label', work.name);
  shown = work.id;
  if (!turned) {
    turnEl.setAttribute('data-turned', '');
    columnEl.inert = true;
    cardEl.inert = false;
  }
  /** @type {HTMLElement} */ (cardEl.querySelector(`#${CARD_HEADING}`)).focus({ preventScroll: true });
};

// ── The zoom (ho-08.58 Decision 3) ─────────────────────────────────────────

/** The work the ground is drawn at, or null for the whole map. */
let zoomedTo = /** @type {string | null} */ (null);
/** The names' swap at the end of a move, while one is under way. */
let settle = /** @type {ReturnType<typeof setTimeout> | null} */ (null);

/**
 * Draw the ground under a view: move `#plate-terrain`, eased unless motion is
 * reduced, and set every letter in it afresh at the type scale that keeps it
 * at its whole-map size — the names, the elevation numerals and the
 * corpus-floor caption. The lettering fades while the ground moves.
 * `#plate-furniture` is never touched.
 * @param {import('./plate.js').Plate} at @param {import('./zoom.js').TerrainView} view
 */
const drawGround = (at, view) => {
  const terrain = map.querySelector('#plate-terrain');
  if (!(terrain instanceof SVGGElement)) return;
  const s = typeScaleFor(view);
  /** The lettered groups, each with its markup at this scale. @type {[string, () => string][]} */
  const lettered = [
    ['#plate-names', () => at.names(s, s === 1 ? undefined : zoomedReserves(at.reserves(), view))],
    ['#plate-elevations', () => at.elevations(s)],
    ['#plate-floor', () => at.floor(s)],
  ];
  const groups = lettered.flatMap(([sel, markup]) => {
    const g = map.querySelector(sel);
    return g instanceof SVGGElement ? [{ g, markup }] : [];
  });
  const swap = () => {
    settle = null;
    for (const { g, markup } of groups) {
      g.innerHTML = markup();
      g.style.opacity = '';
    }
  };
  if (settle) clearTimeout(settle);
  if (reduceMotion()) {
    terrain.style.transform = viewTransform(view);
    swap();
    return;
  }
  for (const { g } of groups) g.style.opacity = '0';
  terrain.style.transform = viewTransform(view);
  settle = setTimeout(swap, ZOOM_MS);
};

const renderZoom = () => {
  const work = zoomWanted();
  const want = work?.id ?? null;
  if (plate && want !== zoomedTo) {
    const point = work ? plate.workPosition(work.id) : null;
    drawGround(plate, point ? zoomView(point, { width: plate.width, height: plate.height }) : WHOLE);
    zoomedTo = want;
  }
  zoomBar.hidden = !(plate && work);
  zoomNote.textContent = work ? `${zoomLabel()} · ${work.name}` : '';
  map.setAttribute('aria-label', plate && work ? `The map, drawn at ${zoomLabel()} around ${work.name}` : MAP_LABEL);
};

const render = () => {
  const fromZoomBar = zoomBar.contains(document.activeElement);
  renderFilters();
  renderColumn();
  renderZoom();
  renderCard();
  // "← Whole map" hides its bar: focus goes to the card's zoom, which is back.
  if (fromZoomBar && zoomBar.hidden) {
    const back = cardEl.inert ? null : cardEl.querySelector('[data-action="zoom"]');
    if (back instanceof HTMLElement) back.focus({ preventScroll: true });
  }
};

gate.onChange(render);
render();

// ── The controls ───────────────────────────────────────────────────────────

/** Toggle a chip's value in the Gate's filters. @param {HTMLButtonElement} chip */
const toggleChip = (chip) => {
  const { category, value } = chip.dataset;
  if ((category === 'types' || category === 'themes') && value) {
    const current = gate.currentState()[category] ?? [];
    gate.setState({ [category]: current.includes(value) ? current.filter((v) => v !== value) : [...current, value] });
  }
};

filtersEl.addEventListener('click', (ev) => {
  const target = ev.target instanceof Element ? ev.target.closest('button') : null;
  if (!(target instanceof HTMLButtonElement)) return;
  if (target.dataset.action === 'show-all') {
    gate.setState({ types: [], themes: [], buckets: [], media: [], status: [] }, { q: '' });
    parts?.search.focus();
    return;
  }
  toggleChip(target);
});

/**
 * Scroll the column so a door's section of the index stands just beneath the
 * search. Immediate under reduced motion.
 * @param {string} doorId
 */
const jumpTo = (doorId) => {
  if (!parts) return;
  const section = parts.index.querySelector(`[data-door="${CSS.escape(doorId)}"]`);
  if (!(section instanceof HTMLElement)) return;
  const top = section.getBoundingClientRect().top - parts.body.getBoundingClientRect().top + parts.body.scrollTop;
  parts.body.scrollTo({ top: top - parts.fixed.offsetHeight, behavior: reduceMotion() ? 'auto' : 'smooth' });
};

columnEl.addEventListener('click', (ev) => {
  const target = ev.target instanceof Element ? ev.target.closest('button') : null;
  if (!(target instanceof HTMLButtonElement)) return;
  if (target.dataset.action === 'fold') {
    gate.setView({ fold: !gate.currentView().fold });
    return;
  }
  if (target.dataset.open) {
    gate.setView({ work: target.dataset.open, zoom: false });
    const visit = gate.currentVisit();
    if (visit) openers.set(visit, target);
    return;
  }
  if (target.dataset.jump) jumpTo(target.dataset.jump);
});

const closeCard = () => gate.setView({ work: null, zoom: false });

cardEl.addEventListener('click', (ev) => {
  const target = ev.target instanceof Element ? ev.target.closest('button') : null;
  if (!(target instanceof HTMLButtonElement)) return;
  const action = target.dataset.action;
  if (action === 'close') closeCard();
  else if (action === 'zoom') gate.setView({ zoom: true });
  else if (action === 'more') {
    const long = cardEl.querySelector('#card-long');
    if (!(long instanceof HTMLElement)) return;
    long.hidden = !long.hidden;
    target.setAttribute('aria-expanded', String(!long.hidden));
    target.textContent = long.hidden ? 'More' : 'Less';
  } else if (target.dataset.open) {
    // A related work, or the range's summit: the card turns to it, and the
    // map follows it if it was zoomed and the map draws it.
    const next = indexer.getWork(target.dataset.open);
    const from = gate.currentVisit();
    const origin = from ? openers.get(from) : undefined;
    gate.setView({ work: target.dataset.open, zoom: gate.currentView().zoom && next != null && drawn(next) });
    const visit = gate.currentVisit();
    if (origin && visit) openers.set(visit, origin);
  } else if (target.dataset.category) toggleChip(target);
});

cardEl.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') closeCard();
});

zoomBar.addEventListener('click', (ev) => {
  const target = ev.target instanceof Element ? ev.target.closest('button') : null;
  if (target instanceof HTMLButtonElement && target.dataset.action === 'whole') gate.setView({ zoom: false });
});

columnEl.addEventListener('input', (ev) => {
  if (ev.target instanceof HTMLInputElement && ev.target.id === 'q') {
    gate.setView({ q: ev.target.value }, { replace: true });
  }
});

// ── The opening ────────────────────────────────────────────────────────────

/** The page's clock, for the player. @type {import('./opening-player.js').OpeningClock} */
const clock = {
  now: () => performance.now(),
  later: (fn, ms) => setTimeout(fn, ms),
  clear: (handle) => clearTimeout(/** @type {ReturnType<typeof setTimeout>} */ (handle)),
  frame: (fn) => requestAnimationFrame(fn),
};

/**
 * Within a visit the opening plays once per seed (Decision 3): a reload on the
 * same seed comes straight to rest. The visit is the tab's session storage;
 * where storage is refused, every load plays.
 * @param {number} seed @returns {boolean} whether this seed has played already
 */
const playedBefore = (seed) => {
  const key = `shoshin:opening:${seed}`;
  try {
    const seen = window.sessionStorage.getItem(key) === '1';
    window.sessionStorage.setItem(key, '1');
    return seen;
  } catch {
    return false;
  }
};

const seed = carto.activeSeed();
// Let the column and the filters paint before the first frame is composed.
requestAnimationFrame(() => {
  setTimeout(() => {
    playOpening(map, {
      indexer,
      state: { themes: [], media: [], status: [] },
      seed,
      dials: LANDED_TUNERS,
      layers: LANDED_LAYERS,
      writing: true,
      reducedMotion: reduceMotion() || playedBefore(seed),
      clock,
      onRest: (rest) => {
        map.setAttribute('viewBox', `0 0 ${rest.width} ${rest.height}`);
        plate = rest;
        // A card or a zoom asked for during the opening, or by the URL on
        // arrival, takes effect now the ground is there to move.
        render();
        document.documentElement.dataset.opening = 'rest';
      },
    });
  }, 0);
});

console.log(`初心の園 — Shoshin no Sono. Indexer ready: ${indexer.works().length} works indexed; seed ${seed}.`);
