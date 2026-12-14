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
 */
import { createIndexer, loadWorks } from './indexer.js';
import { createGate } from './gate.js';
import { createCartographer } from './cartographer.js';
import { LANDED_TUNERS } from './landed.js';
import { LANDED_LAYERS } from './plate.js';
import { playOpening } from './opening-player.js';
import { filterWorks, filtersHtml, anyChip, onMapCount } from './filters.js';
import { columnHtml, columnHeadHtml, indexHtml, shownIds } from './column.js';

const indexer = createIndexer(await loadWorks('./works.json'));
const gate = createGate(window, !!indexer.portfolio);
const carto = createCartographer(indexer, gate);
window.indexer = indexer;

/** @param {string} id @returns {HTMLElement} */
const byId = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
const filtersEl = byId('filters');
const columnEl = byId('column');
const map = /** @type {SVGSVGElement} */ (/** @type {unknown} */ (byId('map')));

/** The works listed with nothing narrowing: the count's M. */
const listed = filterWorks(indexer, { themes: [], media: [], status: [] }).length;
const onMap = onMapCount(indexer);

// ── The filters and the column ─────────────────────────────────────────────

/** Re-render the filters, keeping focus on the control that had it. */
const renderFilters = () => {
  const state = gate.currentState();
  const view = gate.currentView();
  const shown = shownIds(indexer, state, view.q).size;
  const narrowed = anyChip(state) || view.q.trim() !== '';
  const focused = document.activeElement;
  const keep = focused instanceof HTMLButtonElement && filtersEl.contains(focused) ? focused.dataset : null;
  filtersEl.innerHTML = filtersHtml(indexer, state, { shown, listed, onMap, narrowed });
  if (keep) {
    const selector = keep.category && keep.value
      ? `[data-category="${CSS.escape(keep.category)}"][data-value="${CSS.escape(keep.value)}"]`
      : '[data-category]';
    const next = filtersEl.querySelector(selector);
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
  parts.index.innerHTML = indexHtml(indexer, shownIds(indexer, state, view.q));
};

const render = () => {
  renderFilters();
  renderColumn();
};

gate.onChange(render);
render();

// ── The controls ───────────────────────────────────────────────────────────

filtersEl.addEventListener('click', (ev) => {
  const target = ev.target instanceof Element ? ev.target.closest('button') : null;
  if (!(target instanceof HTMLButtonElement)) return;
  if (target.dataset.action === 'show-all') {
    gate.setState({ types: [], themes: [], buckets: [], media: [], status: [] }, { q: '' });
    parts?.search.focus();
    return;
  }
  const { category, value } = target.dataset;
  if ((category === 'types' || category === 'themes') && value) {
    const current = gate.currentState()[category] ?? [];
    gate.setState({ [category]: current.includes(value) ? current.filter((v) => v !== value) : [...current, value] });
  }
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
  if (target.dataset.jump) jumpTo(target.dataset.jump);
});

columnEl.addEventListener('input', (ev) => {
  if (ev.target instanceof HTMLInputElement && ev.target.id === 'q') {
    gate.setView({ q: ev.target.value }, { replace: true });
  }
});

// ── The opening ────────────────────────────────────────────────────────────

/** Honour prefers-reduced-motion: the opening goes straight to the resting plate. */
function reduceMotion() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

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
      onRest: (plate) => {
        map.setAttribute('viewBox', `0 0 ${plate.width} ${plate.height}`);
        document.documentElement.dataset.opening = 'rest';
      },
    });
  }, 0);
});

console.log(`初心の園 — Shoshin no Sono. Indexer ready: ${indexer.works().length} works indexed; seed ${seed}.`);
