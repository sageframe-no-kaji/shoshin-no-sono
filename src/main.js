/**
 * The public page's entry (ho-08.57) — the only file on this page that touches
 * the DOM. It wires the Indexer, the Gate, the plate's opening, the filters
 * and the column: it renders their markup, plays the opening into the map,
 * and turns clicks, typing and the turns between sides into Gate writes. Browser-only wiring,
 * no logic — excluded from coverage by design (vitest.config.mjs); the pieces
 * it assembles (src/filters.js, src/column.js, src/gate.js, src/indexer.js,
 * src/plate.js, src/opening-player.js) are each tested.
 *
 * The map does not follow the filters in this ho: it is composed once, on the
 * empty state, at the landed dials and layers, so it is the plate the tester
 * draws at the same seed.
 *
 * The Gate keeps card selections through Back and Forward. Ho-09.3 adds
 * direct presses and connected paper. Ho-09.4 keeps the ground still and
 * brings a reading glass to a work from the card or a second map press.
 *
 * Ho-08.59 gives the column three sides — Five Roads In, the index with its
 * search, and a work's card — and retires the fold. The side rides in the URL
 * too, so back and forward step through sides as through cards. The sheet
 * turns between them with the turn ho-08.58 built (see `turnColumn`), and
 * focus moves with each turn.
 *
 * Ho-08.64 puts the Cartographer's Table (src/table.js) behind both sheets:
 * the header's Cartography turns the map sheet and the column over together, and the front
 * faces wait beneath, untouched. The instrument is made on the first turn,
 * draws once the sheets have turned, and is stopped on every turn back. A card opened from a card now turns too, and a
 * press on a blank part of a card turns it back.
 *
 * Ho-09.1 adds the seal: a press on the seal on the map, at the rose's hub or
 * in the cartouche, turns the column to a side that tells what the seal is
 * (src/seal.js). It lies over the side or the card it covers, as the Table
 * lies over everything, and closes back to it.
 */
import { createIndexer, loadWorks } from './indexer.js';
import { createMapHits } from './map-hits.js';
import { isBeaconAnimation } from './beacon-map.js';
import { createMapPaper } from './map-paper.js';
import { createPointing, lineKey, marksChip } from './pointing.js';
import { lineCardHtml } from './line-card.js';
import { createPlaygroundIndexer } from './playground.js';
import { createTable, TABLE_HEADING } from './table.js';
import { createGate } from './gate.js';
import { createCartographer, sampled } from './cartographer.js';
import { LANDED_TUNERS } from './landed.js';
import { LANDED_LAYERS } from './plate.js';
import { playOpening } from './opening-player.js';
import { matchesFilter } from './filter.js';
import { createRecede } from './recede.js';
import { filtersHtml, anyChip, knownDoors, onMapCount, listedCount, packChips, pressChip } from './filters.js';
import { roadsSideHtml, indexSideHtml, indexHtml, shownIds } from './column.js';
import { cardHtml, cardBarHtml, turnsBack, CARD_HEADING } from './card.js';
import { createFullView, paintedBy } from './full-view.js';
import { createHeldClock } from './held-clock.js';
import { catalogStamp, createKeptDrawing, ISLAND_KEY } from './kept-drawing.js';
import { createKeptMap, reloaded, restored, seedsFor } from './kept-map.js';
import { beatsIn, createUnfolding } from './unfolding.js';
import { createCompass } from './compass.js';
import { NARROW, showNotice } from './notice.js';
import { PIN_ID, pinSvg } from './pin.js';
import { createTurn, stilled } from './turn.js';
import { createGlass } from './glass.js';
import { glassPicture } from './glass-picture.js';
import { pictureQueue } from './picture-queue.js';
import { SEAL_HEADING, SEAL_TEXT, sealSideHtml, sealSpots, spotBox } from './seal.js';

const data = await loadWorks('./works.json');
const indexer = createIndexer(data);
const gate = createGate(window, !!indexer.portfolio);
/**
 * Within a visit the garden is drawn once (src/kept-map.js): an address that
 * names no seed means the garden this tab has drawn already, if it has. A
 * reload asks for a new one (ho-09.2), never the one before it, and for the
 * Table's island again; a return does not. A page the browser brings back
 * from its cache is a return, whatever brought it the first time.
 */
let askedAgain = reloaded(performance);
const keptMap = createKeptMap(() => window.sessionStorage);
const seeds = seedsFor(keptMap.seed(), askedAgain);
const carto = createCartographer(indexer, gate, { randomSeed: seeds.next });
// A garden chosen for an address that names none is the one kept from now,
// though the Table may be up and it is not yet drawn: a way back to the
// garden through About finds it, with its opening still to come.
if (gate.currentSeed() === null) keptMap.choose(carto.activeSeed());
window.indexer = indexer;

/** @param {string} id @returns {HTMLElement} */
const byId = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
const filtersEl = byId('filters');
const roadsEl = byId('roads-side');
const indexEl = byId('index-side');
const tableEl = byId('table-side');
/** A card turns over to a card, so there are two faces to carry one. */
const cardEls = [byId('card'), byId('card-next')];
/** The seal's side (ho-09.1), and the two seals on the map that turn to it. */
const sealEl = byId('seal-side');
const sealSpotsEl = byId('seal-spots');
const turnEl = byId('turn');
const mapTurnEl = byId('map-turn');
const mapSheetEl = byId('map-sheet');
const tableSheetEl = byId('table-sheet');
/** The header's two places on this page: one of them is lit. The third, About, is a page of its own. */
const gardenLink = /** @type {HTMLElement} */ (document.querySelector('.header-links a[href$="index.html"]'));
const tableLink = /** @type {HTMLElement} */ (document.querySelector('.header-links a[href$="?table"]'));
const homeLink = /** @type {HTMLElement} */ (document.querySelector('.home'));
const map = /** @type {SVGSVGElement} */ (/** @type {unknown} */ (byId('map')));

/** The resting map, once the opening has come to rest. @type {import('./kept-drawing.js').RestingMap | null} */
let plate = null;

const onMap = onMapCount(indexer);

/** The filters the URL asks for, with only the doors the catalog holds. */
const currentFilters = () => knownDoors(indexer, gate.currentState());

// ── The filters and the column ─────────────────────────────────────────────

/** What the filters last showed: the chips and the search. */
let filtersKey = '';

/** The group of chips a phone has open, or null: they start closed. @type {import('./filters.js').FilterGroup | null} */
let openGroup = null;

/**
 * Pack each filter group's chips into the fewest rows (ho-08.59 Decision 8):
 * measure the chips and the row, ask `packChips` for the order, and set the
 * chips in it. They are moved in the document, not only on screen, so the
 * keyboard meets them in the order the eye does; a chip that had focus keeps
 * it. A chip's place in the vocabulary is kept on it (`data-rank`), so every
 * measure starts from the vocabulary order.
 */
const packFilters = () => {
  for (const group of filtersEl.querySelectorAll('.chips')) {
    // A group a phone has folded has no widths to pack; it is packed as it opens.
    if (!(group instanceof HTMLElement) || group.offsetParent === null) continue;
    const chips = [...group.children].filter((el) => el instanceof HTMLElement && el.classList.contains('chip'));
    const set = /** @type {HTMLElement[]} */ (chips);
    set.forEach((chip, i) => {
      chip.dataset.rank ??= String(i);
    });
    const vocab = [...set].sort((a, b) => Number(a.dataset.rank) - Number(b.dataset.rank));
    const gap = parseFloat(getComputedStyle(group).columnGap) || 0;
    // Widths by layout, not by the screen, so they hold while the sheet is turning.
    const width = (/** @type {HTMLElement} */ el) => parseFloat(getComputedStyle(el).width);
    const order = packChips(vocab.map(width), width(group), gap);
    const next = order.map((i) => vocab[i]);
    if (next.every((chip, i) => set[i] === chip)) continue;
    const focused = document.activeElement;
    for (const chip of next) group.append(chip);
    if (focused instanceof HTMLElement && group.contains(focused) && document.activeElement !== focused) focused.focus({ preventScroll: true });
  }
};

/**
 * The chips are packed whenever one of them changes its width: as they are
 * first laid out, as the page's type arrives, and as a phone opens a group.
 * A ResizeObserver is told of it after the page is laid out and before it is
 * painted, so no frame shows them unpacked: they were packed only once the
 * type had loaded, and the first frames showed four rows, in the type that
 * stands in, and then three (Andrew, 17 December). Packing moves the chips and
 * changes no chip's width, so it does not call itself again.
 */
const chipWidths = new ResizeObserver(() => packFilters());

/** Watch the chips the filters have just been set with. */
const watchChips = () => {
  chipWidths.disconnect();
  for (const chip of filtersEl.querySelectorAll('.chips .chip')) chipWidths.observe(chip);
};

/**
 * Set the filters already standing as the markup has them, where only what a
 * press changes differs: which chips are pressed, the count, and the numbers
 * on a phone's two buttons. Nothing else is set afresh, so the chips keep
 * their packing and the block keeps its layout. Setting the whole block again
 * had Safari's engine lay out and paint the whole map, about a third of a
 * second, while the column began its turn (measured in WebKit).
 * @param {string} html the filters' markup, from `filtersHtml`
 * @returns {boolean} whether it was done; false where the filters are not yet there
 */
const refreshFilters = (html) => {
  const chips = filtersEl.querySelectorAll('.chips .chip');
  if (chips.length === 0) return false;
  const fresh = document.createElement('template');
  fresh.innerHTML = html;
  const twin = (/** @type {string} */ selector) => fresh.content.querySelector(selector);
  const twins = [...chips].map((chip) =>
    chip instanceof HTMLElement ? twin(`[data-category="${CSS.escape(chip.dataset.category ?? '')}"][data-value="${CSS.escape(chip.dataset.value ?? '')}"]`) : null,
  );
  if (twins.includes(null) || fresh.content.querySelectorAll('.chips .chip').length !== chips.length) return false;
  chips.forEach((chip, i) => {
    const pressed = twins[i]?.getAttribute('aria-pressed') ?? 'false';
    if (chip.getAttribute('aria-pressed') !== pressed) chip.setAttribute('aria-pressed', pressed);
  });
  for (const selector of ['.count', '[data-fold="types"]', '[data-fold="themes"]']) {
    const here = filtersEl.querySelector(selector);
    const there = twin(selector);
    if (!here || !there) return false;
    if (here.innerHTML !== there.innerHTML) here.innerHTML = there.innerHTML;
  }
  return true;
};

/**
 * Re-render the filters when what they show changes — the chips or the
 * search — and only then, so a render that changes nothing of theirs (the
 * opening coming to rest, a card) leaves their controls, the focus
 * and an open "i" note exactly as they were (review F04). When they are
 * re-rendered, focus stays on the control that had it: a chip by its
 * category and value, an "i" by the note it describes.
 */
const renderFilters = () => {
  const state = currentFilters();
  const view = gate.currentView();
  const key = JSON.stringify([state, view.q]);
  if (key === filtersKey) return;
  filtersKey = key;
  const shown = shownIds(indexer, state, view.q).size;
  const narrowed = anyChip(state) || view.q.trim() !== '';
  const focused = document.activeElement;
  const keep = focused instanceof HTMLButtonElement && filtersEl.contains(focused) ? focused : null;
  // The count's whole is the listing under this state, so its part cannot exceed it (review F06).
  const html = filtersHtml(indexer, state, { shown, listed: listedCount(indexer, state), onMap, narrowed }, openGroup);
  if (!refreshFilters(html)) {
    filtersEl.innerHTML = html;
    watchChips();
  }
  if (keep) {
    const { category, value } = keep.dataset;
    const note = keep.getAttribute('aria-describedby');
    const selector = category && value
      ? `[data-category="${CSS.escape(category)}"][data-value="${CSS.escape(value)}"]`
      : note
        ? `[aria-describedby="${CSS.escape(note)}"]`
        : keep.dataset.fold
          ? `[data-fold="${CSS.escape(keep.dataset.fold)}"]`
          : keep.dataset.action
            ? `[data-action="${CSS.escape(keep.dataset.action)}"]`
            : null;
    const next = selector ? filtersEl.querySelector(selector) : null;
    if (next instanceof HTMLButtonElement) next.focus();
  }
};

/** The index side's parts, found after the column's first render. */
let parts = /** @type {{ search: HTMLInputElement, index: HTMLElement, body: HTMLElement, doors: HTMLElement, roadsHeading: HTMLElement, searchChip: HTMLElement } | null} */ (null);
/** What the index last listed: the filters and the search. */
let indexKey = '';

const renderColumn = () => {
  const state = currentFilters();
  const view = gate.currentView();
  const key = JSON.stringify([state, view.q]);
  if (!parts) {
    roadsEl.innerHTML = roadsSideHtml(indexer);
    indexEl.innerHTML = indexSideHtml(indexer, state, view);
    indexKey = key;
    const q = /** @param {HTMLElement} el @param {string} s */ (el, s) => /** @type {HTMLElement} */ (el.querySelector(s));
    parts = {
      search: /** @type {HTMLInputElement} */ (q(indexEl, '#q')),
      index: q(indexEl, '#index'),
      body: q(indexEl, '#index-body'),
      doors: q(indexEl, '#door-chips'),
      roadsHeading: q(roadsEl, '.column-title'),
      searchChip: q(roadsEl, '[data-side="index"]'),
    };
    return;
  }
  // A search the visitor did not type here (back, forward, Show all).
  if (parts.search.value.trim() !== view.q.trim()) parts.search.value = view.q;
  // The index is set afresh only when what it lists changes, so opening and
  // closing a card leaves its rows, and the name that opened the card, as
  // they were. The doors' chips are only pressed and let go, so one keeps
  // the focus it was pressed with.
  if (key !== indexKey) {
    indexKey = key;
    for (const chip of parts.doors.querySelectorAll('button')) {
      chip.setAttribute('aria-pressed', String((state.doors ?? []).includes(chip.dataset.value ?? '')));
    }
    parts.index.innerHTML = indexHtml(indexer, shownIds(indexer, state, view.q), state.doors);
  }
};

// ── The card (ho-08.58 Decisions 1 and 2) ──────────────────────────────────

/** The width below which styles.css stacks the map above the column. */
const STACKED = '(max-width: 1099px)';

/**
 * Bring a sheet into view where the page stacks them, since what was pressed
 * may stand a screen away from what it changes. @param {HTMLElement} sheet
 */
const reveal = (sheet) => {
  if (window.matchMedia(STACKED).matches) sheet.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
};

/** Honour prefers-reduced-motion: the turn, the glass and the opening are immediate. */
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

/** @typedef {import('./map-hits.js').MapTarget} MapTarget */
/** @typedef {Extract<MapTarget, {kind:'ends'}>} Line */
// A line belongs to a particular drawing. Keep it with its history visit
// on this page, without creating a public work address for a pair.
/** @type {Map<string, Line>} */
const lines = new Map();
/** @type {Line | null} */
let openingLine = null;
const selectedLine = () => lines.get(gate.currentVisit() ?? '') ?? null;

// Carry a relationship across the same steps that keep a work card open.
// The Gate notifies synchronously. Back and Forward read their own entries.
/** @param {() => void} step */
function keepCard(step) {
  openingLine = selectedLine();
  try {
    step();
  } finally {
    openingLine = null;
  }
}

/**
 * Does the map draw this work? The resting plate knows; before it rests, the
 * Cartographer's own rule for what the map samples answers.
 * @param {import('./indexer.js').Work} work
 */
const drawn = (work) => (plate ? plate.workPosition(work.id) != null : sampled(work));

/**
 * The control that opened each visit's side, by the visit — the history
 * entry the Gate names (review F04, pass 2). For a card, the name that opened
 * it; for the index, the Search chip or the "See all" that turned to it. The return
 * target belongs to the visit, not to the work: a work opened twice, from two
 * places, has two openers. A card reached from another card — a related
 * work, a range's summit — inherits the opener of the visit it was reached
 * from, and so does an entry that keeps the same side (a chip, the
 * Table turned over it and back). Back
 * and forward bring a visit back with its entry, so its side closes to its
 * own opener.
 * @type {Map<string, HTMLElement>}
 */
const openers = new Map();

/** Keep the control that opened the side the current visit shows. @param {HTMLElement} control */
const remember = (control) => {
  const visit = gate.currentVisit();
  if (visit) openers.set(visit, control);
};

// ── The sides and the turn (ho-08.59 Decision 1, ho-08.64 Decisions 3 and 9a) ──

/** @typedef {'roads' | 'index' | 'card' | 'seal'} Front */
/** The column's front sides, in the order the sheet turns forward through them; the Table is past them all. */
const FRONT_ORDER = /** @type {Front[]} */ (['roads', 'index', 'card', 'seal']);

/** Which of the two card faces carries the card. */
let cardFace = 0;

/** The element that carries a front side. @param {Front} side */
const faceOf = (side) => (side === 'roads' ? roadsEl : side === 'index' ? indexEl : side === 'seal' ? sealEl : cardEls[cardFace]);

/**
 * What stands on the front of the column: the side, the work whose card it
 * is, and the visit that shows it. While the Table is up this is what waits
 * beneath it.
 * @type {{ side: Front, work: string | null, line: string | null, visit: string | null }}
 */
let front = { side: 'roads', work: null, line: null, visit: null };

/** Are the sheets turned to the Table? */
let tableUp = false;

/** The face of the column that shows, and each sheet's turn in degrees. */
let facing = roadsEl;
let angle = 0;
let mapAngle = 0;

/** The column's faces, and the two sheets' turns (src/turn.js): a face turned away cannot be seen while no turn runs. */
const columnFaces = [roadsEl, indexEl, ...cardEls, sealEl, tableEl];
const later = (/** @type {() => void} */ fn, /** @type {number} */ ms) => setTimeout(fn, ms);
const columnTurn = createTurn(turnEl, columnFaces, later);
const mapTurn = createTurn(mapTurnEl, [mapSheetEl, tableSheetEl], later);

/**
 * Turn the column to a face. The sheet has two faces and the column more
 * sides than that, so the arriving side is set on the face turned away, and
 * the sheet turns half round, forward or back. The side it leaves stays on
 * the face now turned away; the others are hidden. Only the side showing is
 * reachable.
 * @param {HTMLElement} face @param {boolean} forward @param {boolean} immediate
 */
const turnColumn = (face, forward, immediate) => {
  angle += forward ? 180 : -180;
  face.style.transform = `rotateY(${-angle}deg)`;
  for (const el of columnFaces) {
    el.style.visibility = el === face || el === facing ? 'visible' : 'hidden';
    el.inert = el !== face;
  }
  columnTurn.to(face, angle, immediate);
  facing = face;
};

/** Counts the turns to the Table and back, so what waits for one is dropped by the next. */
let turns = 0;

/**
 * Do some work once the sheets have turned, so nothing heavy is done while
 * they move (ho-08.65 Decision 2): at once where no turn is played, and never
 * if they are turned again first.
 * @param {() => void} work
 */
const afterTurn = (work) => {
  const turn = ++turns;
  const moving = [mapTurnEl, turnEl].flatMap((sheet) => sheet.getAnimations()).map((a) => a.finished);
  if (moving.length === 0) work();
  else void Promise.allSettled(moving).then(() => turn === turns && work());
};

/**
 * Turn the map sheet to the Table's map, or back to the garden's. The face
 * turned away is kept from a reader and its controls from the keyboard, but
 * the sheet itself is never made inert: that would have WebKit work through
 * every element of the drawing before the turn's first frame, and Safari then
 * shows only the end of the turn (ho-08.65 Decision 2, measured).
 * @param {boolean} up @param {boolean} immediate
 */
const turnMap = (up, immediate) => {
  mapAngle = up ? 180 : 0;
  mapSheetEl.ariaHidden = String(up);
  tableSheetEl.ariaHidden = String(!up);
  filtersEl.inert = up;
  byId('glass-row').inert = up;
  glass.measure();
  if (up) pictures.cancel();
  else if (hits && dirty) pictures.request();
  sealSpotsEl.inert = up;
  mapTurn.to(up ? tableSheetEl : mapSheetEl, mapAngle, immediate);
};

/** A control that still stands on the side showing, or null. @param {Element | null | undefined} el */
const standing = (el) =>
  el instanceof HTMLElement && el.isConnected && facing.contains(el) && el.offsetParent !== null ? el : null;

/**
 * Where focus returns when a visit's card closes (ho-08.58 Decision 1, as
 * ruled after review F04; ho-08.59 Decision 4): the control that opened that
 * visit's card; if it no longer stands (a search has since hidden it), the
 * work's name on the side the card closed to; otherwise that side's own
 * start — the roads' heading, or the index's search.
 * @param {string} closing the work whose card is closing
 * @param {string | null} visit the visit that showed it
 * @returns {HTMLElement | null}
 */
const returnTarget = (closing, visit) =>
  standing(visit ? openers.get(visit) : undefined) ??
  standing(facing.querySelector(`[data-open="${CSS.escape(closing)}"]`)) ??
  (facing === indexEl ? parts?.search : parts?.roadsHeading) ??
  null;

// ── The Table (ho-08.64 Decisions 3 and 4) ─────────────────────────────────

/** The page's clock, for the opening and the Table. @type {import('./opening-player.js').OpeningClock} */
const clock = {
  now: () => performance.now(),
  later: (fn, ms) => setTimeout(fn, ms),
  clear: (handle) => clearTimeout(/** @type {ReturnType<typeof setTimeout>} */ (handle)),
  frame: (fn) => requestAnimationFrame(fn),
};

/** The instrument, made on the first turn to it. @type {ReturnType<typeof createTable> | null} */
let table = null;

/** The catalog's name, for what is kept of it. */
const stamp = catalogStamp(data);

/** The Table's island, kept for the visit. After a reload the first turn to it builds it again. */
const island = createKeptDrawing(() => window.sessionStorage, stamp, ISLAND_KEY);
const keptIsland = { keep: island.keep, find: askedAgain ? async () => null : island.find };

/** The instrument, made the first time it is asked for. */
const theTable = () => {
  if (!table) {
    table = createTable({
      gate,
      indexer: createPlaygroundIndexer(data),
      worker: () => new Worker(new URL('./table-worker.js', import.meta.url), { type: 'module' }),
      clock,
      reducedMotion: reduceMotion,
      kept: keptIsland,
    });
    table.mount({ map: byId('table-map'), side: tableEl, status: byId('table-status') });
  }
  return table;
};

/** Light the place that shows. */
const light = () => {
  for (const [link, lit] of /** @type {Array<[HTMLElement, boolean]>} */ ([[gardenLink, !tableUp], [tableLink, tableUp]])) {
    if (lit) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
};

/** The garden's own clock, which stands still while the Table is up. */
const gardenClock = createHeldClock(clock);
/** The garden's animations that were held with it. @type {Animation[]} */
let heldMarks = [];
/** Let nothing of the garden's run where no one can see it. @param {boolean} held */
const holdGarden = (held) => {
  paper?.finish();
  recede.finish(); // it holds the beacons itself while the map changes
  map.toggleAttribute('data-hold-beacons', held);
  if (held) {
    gardenClock.hold();
    heldMarks = map.getAnimations({ subtree: true }).filter((a) => !isBeaconAnimation(a) && a.playState === 'running');
    for (const a of heldMarks) a.pause();
  } else {
    for (const a of heldMarks) a.play();
    heldMarks = [];
    gardenClock.release();
  }
};

// ── The sides, as the URL has them ─────────────────────────────────────────

/**
 * Where focus returns when the seal's side closes (ho-09.1): the seal on the
 * map that opened it, if it can still be pressed; else the start of the side
 * the column went back to.
 * @param {string | null} visit the visit that showed the seal
 * @returns {HTMLElement | null}
 */
const sealReturn = (visit) => {
  const opener = visit ? openers.get(visit) : undefined;
  if (opener?.isConnected && opener.offsetParent !== null && !opener.closest('[inert]')) return opener;
  return front.side === 'card' ? cardHeading() : front.side === 'index' ? parts?.search ?? null : parts?.roadsHeading ?? null;
};

/**
 * Show the side the URL names: the Table while it is up; else the seal's
 * side when it is open (ho-09.1); else the card when
 * it selects a work the catalog holds; else the roads or the index. When the
 * turn takes focus with it — focus was on the side turned away — it lands on
 * the arriving side: a card's name, a closing card's opener, the index's
 * opener on the way back to the roads, the search on the way to the index.
 * Turning to the Table puts it on the Table's heading, and turning back on
 * the header's button.
 * @param {boolean} first the page's first render: no turn is played
 */
const renderSide = (first) => {
  const view = gate.currentView();
  const work = selected();
  const was = front;
  const line = selectedLine();
  front = { side: view.seal ? 'seal' : work || line ? 'card' : view.side, work: work?.id ?? null, line: line ? lineKey(line) : null, visit: gate.currentVisit() };
  // An entry that keeps the side it came from (a chip, the Table) keeps its opener.
  if (front.side === was.side && front.visit && !openers.has(front.visit) && was.visit) {
    const kept = openers.get(was.visit);
    if (kept) openers.set(front.visit, kept);
  }
  const active = document.activeElement;
  const hadFocus = active == null || active === document.body || facing.contains(active);
  const another = work ? work.id !== was.work : line != null && front.line !== was.line;
  if (work && another) setCard(cardHtml(indexer, work, cardOpts(work)), work.name);
  else if (work) refreshCard(work);
  else if (line && another) setCard(lineCardHtml(indexer, line.key, line.ridge), line.ridge ? 'Range' : 'Relationship');

  if (view.table !== tableUp) {
    fullView.close(true); // back or forward, pressed in full view: the sheets turn with the map in its place
    tableUp = view.table;
    light();
    if (tableUp) theTable().show();
    else table?.stop();
    holdGarden(tableUp);
    turnMap(tableUp, first);
    turnColumn(tableUp ? tableEl : faceOf(front.side), tableUp, first);
    afterTurn(() => (tableUp ? table?.start() : playOnce()));
    if (!first) (tableUp ? byId(TABLE_HEADING) : gardenLink).focus({ preventScroll: true });
    if (!first && tableUp) reveal(mapTurnEl);
    return;
  }
  // A card set beneath the seal's side waits there, unturned, until the seal closes.
  const turnsCard = another && front.side === 'card';
  if (tableUp || (front.side === was.side && !turnsCard)) return;
  turnColumn(faceOf(front.side), FRONT_ORDER.indexOf(front.side) >= FRONT_ORDER.indexOf(was.side), first);
  if (turnsCard) {
    cardHeading()?.focus({ preventScroll: true });
    return;
  }
  if (front.side === 'seal') {
    if (!first) sealHeading()?.focus({ preventScroll: true });
    return;
  }
  if (first || !hadFocus) return;
  const target = was.side === 'seal'
    ? sealReturn(was.visit)
    : was.work
    ? returnTarget(was.work, was.visit)
    : front.side === 'roads'
      ? standing(was.visit ? openers.get(was.visit) : undefined) ?? parts?.roadsHeading
      : parts?.search;
  target?.focus({ preventScroll: true });
};

// ── The card (ho-08.58 Decision 2) ─────────────────────────────────────────

/** @param {import('./indexer.js').Work} work */
const cardOpts = (work) => ({ onMap: drawn(work), state: currentFilters() });

const cardHeading = () => /** @type {HTMLElement | null} */ (cardEls[cardFace].querySelector(`#${CARD_HEADING}`));
const sealHeading = () => /** @type {HTMLElement | null} */ (sealEl.querySelector(`#${SEAL_HEADING}`));

/**
 * Set a work's card on a card face. While a card shows, its own face is left
 * as it is, to be turned away, and the new card is set on the other; the one
 * turned away gives up its ids, so each is in the page once.
 * @param {string} html @param {string} label
 */
const setCard = (html, label) => {
  if (facing === cardEls[cardFace]) {
    for (const el of facing.querySelectorAll('[id]')) el.removeAttribute('id');
    cardFace = 1 - cardFace;
  }
  cardEls[cardFace].innerHTML = html;
  cardEls[cardFace].setAttribute('aria-label', label);
};

/**
 * The same card: set its bar and its theme chips as the URL now has them,
 * leaving "More" as the visitor left it.
 * @param {import('./indexer.js').Work} work
 */
const refreshCard = (work) => {
  const el = cardEls[cardFace];
  const { themes } = currentFilters();
  const bar = /** @type {HTMLElement} */ (el.querySelector('.card-bar'));
  const hadFocus = bar.contains(document.activeElement);
  bar.innerHTML = cardBarHtml(cardOpts(work));
  for (const chip of el.querySelectorAll('.card-themes .chip')) {
    if (chip instanceof HTMLElement) chip.setAttribute('aria-pressed', String(themes.includes(chip.dataset.value ?? '')));
  }
  if (hadFocus) {
    const next = /** @type {HTMLElement | null} */ (bar.querySelector('[data-action="glass"]') ?? bar.querySelector('button'));
    next?.focus({ preventScroll: true });
  }
};

// ── The full view (ho-08.66) ────────────────────────────────────────────────

const fullView = createFullView({
  well: byId('map-well'),
  frame: byId('map-frame'),
  sheet: mapSheetEl,
  bar: byId('full-bar'),
  closeButton: byId('full-close'),
  beneath: () => [/** @type {HTMLElement} */ (document.querySelector('.masthead-row')), filtersEl, /** @type {HTMLElement} */ (turnEl.parentElement)],
  reducedMotion: reduceMotion,
  painted: paintedBy(clock),
  giveFocusBack: () => {
    const button = filtersEl.querySelector('[data-action="full"]');
    if (button instanceof HTMLElement) button.focus({ preventScroll: true });
  },
});
byId('full-close').addEventListener('click', () => fullView.close());
// Left by the browser's back or forward, the page turns with the map in its
// place; left in the middle of a turn, the turn is over.
window.addEventListener('pageswap', () => {
  fullView.close(true);
  mapTurn.finish();
  columnTurn.finish();
});
// Coming back by the browser's own back, the page is as it was left, its map
// drawn; Safari paints the whole of it as the turn begins, and the turn's
// clock would run meanwhile. So the turn is held at its start until then.
window.addEventListener('pagereveal', (/** @type {any} TypeScript's DOM types do not carry the event's `viewTransition` everywhere */ ev) => {
  ev.viewTransition?.ready.then(() => {
    const turning = document.getAnimations().filter((a) => a.effect instanceof KeyframeEffect && a.effect.pseudoElement?.startsWith('::view-transition'));
    for (const a of turning) a.pause();
    paintedBy(clock)(() => {
      for (const a of turning) a.play();
    });
  }, () => undefined); // skipped: there is no turn to hold
});

// ── The pin (ho-08.65 Decision 4) ───────────────────────────────────────────

/** The work the pin stands on, or null for none. */
let pinnedTo = /** @type {string | null} */ (null);

/**
 * Stand the pin on the work whose card is open, if the map draws it. A card
 * opened during the opening gets its pin when the map comes to rest.
 */
const renderPin = () => {
  if (!plate) return;
  const id = selected()?.id ?? null;
  if (id === pinnedTo) return;
  pinnedTo = id;
  inkChanged();
  map.querySelector(`#${PIN_ID}`)?.remove();
  const point = id ? plate.workPosition(id) : null;
  if (point) map.querySelector('#plate-terrain')?.insertAdjacentHTML('beforeend', pinSvg(point));
};

// ── The chips on the map (ho-09) ────────────────────────────────────────────

const recede = createRecede(map, { painted: paintedBy(clock) });
/** The choice the map stands under: its works in one string, or null for none. */
let receded = /** @type {string | null} */ (null);

/**
 * Have the map recede to the works the chips choose, by the rule the index
 * uses. Chips pressed while it draws act when it comes to rest. Words typed
 * in the search do not act on it.
 *
 * Where the same press turns the column or the map's sheet, they turn first
 * and the map recedes once they have turned. Receding copies the whole map
 * and changes it, and Safari's engine spends half a second and more painting
 * that; begun with the turn, the turn's clock ran meanwhile and the column
 * was seen only at its end (measured in WebKit). What waits reads the chips
 * again when it acts, so it is never an earlier choice that is set.
 * @param {boolean} [ease] whether the change is seen to happen
 */
const renderRecede = (ease = true) => {
  if (!plate?.marks) return;
  const state = currentFilters();
  const ids = anyChip(state) ? indexer.works().filter((work) => drawn(work) && matchesFilter(work, state)).map((work) => work.id) : null;
  const want = ids && ids.join(' ');
  if (want === receded) return;
  const moving = ease ? stilled([turnEl, mapTurnEl, map.querySelector('#plate-terrain')]) : null;
  if (moving) {
    void moving.then(() => renderRecede());
    return;
  }
  receded = want;
  // Beneath the Table no one sees it happen.
  paper?.finish();
  recede.set(plate.marks, ids && new Set(ids), plate, ease && !tableUp && !reduceMotion());
  refreshTargets();
};

/** @type {ReturnType<typeof createMapHits> | null} */
let hits = null;
/** @type {ReturnType<typeof createMapPaper> | null} */
let paper = null;
const pointing = createPointing((target) => {
  const ease = !reduceMotion() && !tableUp;
  if (target) paper?.render(target, { ease, held: selected() !== null });
  else paper?.fade({ ease });
  if (hits) inkChanged();
});

/** @returns {MapTarget | null} */
const heldTarget = () => {
  const work = selected();
  return work && plate?.workPosition(work.id) ? { kind: 'work', id: work.id } : selectedLine();
};

function refreshTargets() {
  if (!hits) return;
  hits.render();
  pointing.hold(heldTarget(), true);
  pictures.invalidate();
  if (!tableUp) pictures.request();
}

function releaseDrawing() {
  pictures.invalidate();
  pendingWork = null;
  hits?.remove();
  paper?.remove();
  hits = paper = null;
  pointing.hold(null);
  lines.clear();
}

/** The same entry point for a press on the sheet and through the glass.
 * @param {MapTarget | null} target */
function pressMap(target) {
  if (!plate || tableUp) return;
  if (!target) {
    pointing.hold(null);
    if (selected() || selectedLine() || gate.currentView().seal) gate.setView({ work: null, seal: false, zoom: false });
    return;
  }
  if (target.kind === 'ends' && front.side === 'card' && front.line === lineKey(target)) return;
  if (target.kind === 'work' && front.side === 'card' && front.work === target.id) {
    bringGlass(target.id);
    return;
  }
  openingLine = target.kind === 'ends' ? target : null;
  gate.setView({ work: target.kind === 'work' ? target.id : null, seal: false, zoom: false });
  if (!fullView.isOpen()) reveal(turnEl);
}

map.addEventListener('pointermove', (ev) => {
  if (ev.pointerType !== 'touch' && !ev.buttons && hits) pointing.point(hits.atTarget(ev.target));
});
map.addEventListener('pointerleave', () => pointing.point(null));
map.addEventListener('click', (ev) => {
  if (hits) pressMap(hits.atTarget(ev.target));
});
new ResizeObserver(() => {
  hits?.render();
  glass.measure();
}).observe(map);
document.fonts.addEventListener('loadingdone', refreshTargets);

/** @param {boolean} [first] the page's first render */
const render = (first = false) => {
  const work = selected();
  // Card-to-card navigation keeps the glass available. Leaving the work
  // cards (including Back or a press on paper) ends only a card's request.
  if (cardOpenedGlass && !work) {
    cardOpenedGlass = false;
    glass.dismiss();
    pictures.cancel();
    glassStatus.textContent = '';
  }
  renderFilters();
  renderColumn();
  renderPin();
  sealSpotsEl.hidden = !plate; // the seals can be pressed only while the map is at rest
  renderSide(first);
  renderRecede(); // after the side, so a turn it starts is under way and the map waits for it
  // Only a lone work changes appearance when a hover becomes a selection.
  pointing.hold(heldTarget(), paper?.ringOnly);
  for (const chip of filtersEl.querySelectorAll('button[data-category]')) {
    if (!(chip instanceof HTMLButtonElement)) continue;
    const marked = marksChip(work, chip.dataset.category, chip.dataset.value);
    chip.toggleAttribute('data-marked', marked);
    if (marked) chip.setAttribute('aria-description', 'Belongs to the selected work');
    else chip.removeAttribute('aria-description');
  }
  // A legacy zoom link asks once on arrival. Visits to the seal and the
  // Table preserve its address while the visitor controls the switch.
  if (first && work && gate.currentView().zoom) bringGlass(work.id);
  if (pendingWork && work?.id !== pendingWork.id) pendingWork = null;
};

// The glass reads the same SVG points as an ordinary press.
const glassStatus = byId('glass-status');
const dome = byId('dome');
let cardOpenedGlass = false;
const glass = createGlass({
  onManualChange: () => { cardOpenedGlass = false; },
  frame: byId('map-frame'), dome,
  size: /** @type {HTMLInputElement} */ (byId('size')),
  power: /** @type {HTMLInputElement} */ (byId('power')),
  diameter: /** @type {HTMLOutputElement} */ (byId('diameter')),
  factor: /** @type {HTMLOutputElement} */ (byId('factor')),
  loupe: /** @type {HTMLButtonElement} */ (byId('loupe')),
  sliders: byId('sliders'),
  toggle: /** @type {HTMLButtonElement} */ (byId('toggle')),
  press: (x, y) => {
    const target = hits?.atPoint(x, y);
    if (target !== undefined) pressMap(target);
  },
  point: (x, y) => {
    const target = x == null || y == null ? null : hits?.atPoint(x, y);
    if (target !== undefined) pointing.point(target);
  },
  enabled: () => !tableUp && !!plate,
});

dome.addEventListener('pointerdown', () => {
  pointing.pause();
  if (dirty) pictures.request();
});
let ready = false;
let dirty = true;
function inkChanged() {
  dirty = true;
  if (glass.isOn() && !tableUp) pictures.request();
  else pictures.cancel();
}
const pictures = pictureQueue({
  capture: async (signal) => {
    await document.fonts.ready;
    return glassPicture(map, signal);
  },
  busy: () => glass.isDragging() || glass.isGliding() || tableUp,
  display: (canvas) => {
    glass.setPicture(canvas);
    delete dome.dataset.preparing;
    ready = true;
    dirty = false;
    glassStatus.textContent = '';
  },
  release: (canvas) => { canvas.width = canvas.height = 0; },
  clear: () => {
    ready = false;
    dirty = true;
    dome.dataset.preparing = '';
    glass.clear();
    glassStatus.textContent = glass.isOn() ? 'Preparing glass…' : '';
  },
  failed: (error) => {
    console.warn('Reading glass unavailable', error);
    if (glass.isOn()) glassStatus.textContent = 'Glass unavailable. Try again.';
  },
});

function requestGlass() {
  if (!glass.isOn()) {
    glassStatus.textContent = '';
    return;
  }
  if (!ready) glassStatus.textContent = 'Preparing glass…';
  if (hits && dirty && !tableUp) pictures.request();
}
byId('toggle').addEventListener('click', requestGlass);
byId('loupe').addEventListener('click', requestGlass);

/** @type {{id: string, fromCard: boolean} | null} */
let pendingWork = null;
/** @param {string} id @param {boolean} [fromCard] */
function bringGlass(id, fromCard = false) {
  if (!plate) {
    pendingWork = { id, fromCard };
    return;
  }
  pendingWork = null;
  const point = plate.workPosition(id);
  if (!point) return;
  if (!glass.isOn()) cardOpenedGlass = fromCard;
  glass.showAt(point.x / plate.width, point.y / plate.height);
  requestGlass();
  // A landscape phone can show only part of the stacked sheet. Scroll the
  // page itself. Scrolling the dome into view also shifts its internal tray.
  if (!tableUp && !fullView.isOpen() && window.matchMedia(STACKED).matches) {
    const frame = byId('map-frame').getBoundingClientRect();
    const centre = frame.top + frame.height * point.y / plate.height;
    const radius = dome.getBoundingClientRect().height / 2;
    if (centre - radius < 0 || centre + radius > window.innerHeight) {
      window.scrollBy({
        top: centre - window.innerHeight / 2,
        behavior: reduceMotion() ? 'auto' : 'smooth',
      });
    }
  }
}

// The chips are packed again as the window's width changes (Decision 8); as
// their own widths change, `chipWidths` packs them.
let packing = false;
window.addEventListener('resize', () => {
  if (packing) return;
  packing = true;
  requestAnimationFrame(() => {
    packing = false;
    packFilters();
  });
});

// ── The controls ───────────────────────────────────────────────────────────

/**
 * Press a chip: its value goes on or off in the Gate's filters, and a type or
 * a theme put on turns the column to Search in the same step of history
 * (`pressChip`, src/filters.js), with the list at its top. On or off, it brings
 * back the whole map, where what it does can be seen (ho-09).
 * @param {HTMLButtonElement} chip
 * @returns {boolean} whether the press asks for Search
 */
const toggleChip = (chip) => {
  const { category, value } = chip.dataset;
  if (!value || (category !== 'types' && category !== 'themes' && category !== 'doors')) return false;
  const { values, toSearch } = pressChip(currentFilters()[category] ?? [], category, value);
  const turns = toSearch && facing !== indexEl;
  if (toSearch) gate.setState({ [category]: values }, AT_SEARCH);
  else keepCard(() => gate.setState({ [category]: values }, { zoom: false }));
  if (turns && parts) parts.body.scrollTop = 0;
  return toSearch;
};

/** The column on Door, at rest: no search, no card, no zoom, no seal, no Table. */
const AT_DOOR = { side: /** @type {const} */ ('roads'), q: '', work: null, zoom: false, seal: false, table: false };
/** The column on Search, with the search as it stands. */
const AT_SEARCH = { side: /** @type {const} */ ('index'), work: null, zoom: false, seal: false, table: false };

/** Turn to a view, if it is not the one showing: pressing a pressed chip is no step in history. @param {typeof AT_DOOR | typeof AT_SEARCH} view */
const turnTo = (view) => {
  const now = gate.currentView();
  const same = view.side === now.side && !now.work && !selectedLine() && !now.zoom && !now.seal && !now.table && (!('q' in view) || now.q.trim() === '');
  if (!same) gate.setView(view);
};

const openTable = () => keepCard(() => gate.openTable(table?.values() ?? null));

/**
 * The two chips (ho-08.64 Decision 7), the same on every side. Search puts
 * focus in its field, with the list at its top when it comes from the roads;
 * the way back to the roads clears the search, because a search implies the
 * index.
 * @param {MouseEvent} ev
 * @returns {boolean} whether a chip was pressed
 */
const onSideChip = (ev) => {
  const chip = ev.target instanceof Element ? ev.target.closest('[data-side]') : null;
  if (!(chip instanceof HTMLElement) || !parts) return false;
  const fromRoads = facing === roadsEl;
  const fromSeal = facing === sealEl;
  if (chip.dataset.side === 'index') {
    turnTo(AT_SEARCH);
    if (fromRoads) {
      remember(chip);
      parts.body.scrollTop = 0;
    }
    parts.search.focus({ preventScroll: true });
  } else {
    turnTo(AT_DOOR);
    // From the seal, Door is a way on, not back: focus starts the roads, not at the seal on the map.
    if (fromSeal) parts.roadsHeading.focus({ preventScroll: true });
  }
  return true;
};
for (const el of [roadsEl, indexEl, ...cardEls, sealEl]) el.addEventListener('click', onSideChip);

/** A press the page answers itself, where a modified one is the browser's (a new tab). @param {MouseEvent} ev */
const plain = (ev) => !(ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey);

// The header is the same markup on every page, so its links are links. Here
// Garden and Cartography turn the sheets over, the garden coming back as it was
// left, and the one that is lit does nothing. The seal brings the garden to
// rest: the Table down and the column on Door.
light();
tableLink.addEventListener('click', (ev) => {
  if (!plain(ev)) return;
  ev.preventDefault();
  if (!tableUp) openTable();
});
gardenLink.addEventListener('click', (ev) => {
  if (!plain(ev)) return;
  ev.preventDefault();
  if (tableUp) keepCard(() => gate.setView({ table: false }));
});
homeLink.addEventListener('click', (ev) => {
  if (!plain(ev)) return;
  ev.preventDefault();
  turnTo(AT_DOOR);
  homeLink.focus({ preventScroll: true });
});

/**
 * Open a group of chips on a phone and close the other, or close the one that
 * is open. Nothing is set afresh, so the button keeps its focus.
 * @param {import('./filters.js').FilterGroup} group
 */
const fold = (group) => {
  openGroup = openGroup === group ? null : group;
  for (const button of filtersEl.querySelectorAll('[data-fold]')) {
    if (button instanceof HTMLElement) button.setAttribute('aria-expanded', String(button.dataset.fold === openGroup));
  }
  for (const el of filtersEl.querySelectorAll('.filter-group')) {
    if (el instanceof HTMLElement) el.toggleAttribute('data-open', el.dataset.group === openGroup);
  }
  packFilters();
};

filtersEl.addEventListener('click', (ev) => {
  const target = ev.target instanceof Element ? ev.target.closest('button') : null;
  if (!(target instanceof HTMLButtonElement)) return;
  if (target.dataset.fold === 'types' || target.dataset.fold === 'themes') {
    fold(target.dataset.fold);
    return;
  }
  if (target.dataset.action === 'full') {
    fullView.open();
    return;
  }
  if (target.dataset.action === 'new-map') {
    newMap();
    return;
  }
  if (target.dataset.action === 'show-all') {
    keepCard(() => gate.setState({ types: [], themes: [], buckets: [], media: [], status: [], doors: [] }, { q: '', zoom: false }));
    // "Show all" goes from the count; focus goes to the search where it shows.
    if (facing === indexEl) parts?.search.focus();
    else if (facing === roadsEl) parts?.searchChip.focus();
    return;
  }
  // Safari gives a pressed button no focus. The chip takes it, so a turn to
  // Search leaves it there and does not carry it to the search.
  target.focus({ preventScroll: true });
  toggleChip(target);
});

/** @param {Event} ev */
const onColumnClick = (ev) => {
  const target = ev.target instanceof Element ? ev.target.closest('button') : null;
  if (!(target instanceof HTMLButtonElement) || !parts) return;
  if (target.dataset.open) {
    gate.setView({ work: target.dataset.open, zoom: false, seal: false });
    remember(target);
  } else if (target.dataset.see) {
    // "See all": the index, with this door chosen and focus on its heading (Decision 8).
    gate.setState({ doors: [target.dataset.see] }, { side: 'index' });
    remember(target);
    parts.body.scrollTop = 0;
    parts.index.querySelector('h3')?.focus({ preventScroll: true });
  } else if (target.dataset.category) {
    toggleChip(target);
    parts.body.scrollTop = 0;
  }
};
roadsEl.addEventListener('click', onColumnClick);
indexEl.addEventListener('click', onColumnClick);

const closeCard = () => gate.setView({ work: null, zoom: false });

/** Is any of the card's text selected? @param {HTMLElement} el */
const selecting = (el) => {
  const selection = window.getSelection();
  return selection != null && !selection.isCollapsed && el.contains(selection.anchorNode);
};

for (const el of cardEls) {
  // A press lets go of a selection before its click arrives, so what was
  // selected is read as the press begins, and again as it ends.
  let held = false;
  el.addEventListener('pointerdown', () => {
    held = selecting(el);
  });
  el.addEventListener('click', (ev) => {
    if (!(ev.target instanceof Element)) return;
    const target = ev.target.closest('button');
    if (!target) {
      if (turnsBack(ev.target, held || selecting(el))) closeCard();
      return;
    }
    const action = target.dataset.action;
    if (action === 'let-go') closeCard();
    else if (action === 'glass') {
      const work = selected();
      if (work) bringGlass(work.id, true);
      if (!plate) reveal(mapTurnEl);
    } else if (action === 'more') {
      const long = el.querySelector('#card-long');
      if (!(long instanceof HTMLElement)) return;
      long.hidden = !long.hidden;
      target.setAttribute('aria-expanded', String(!long.hidden));
      target.textContent = long.hidden ? 'More' : 'Less';
    } else if (target.dataset.open) {
      gate.setView({ work: target.dataset.open, zoom: false });
    } else if (target.dataset.category && toggleChip(target)) parts?.search.focus({ preventScroll: true });
  });
}

// Escape turns a card back wherever focus is: after the Table it is on the
// header's button, and after a press on the card's text it is nowhere.
// In Full view clear the card first. A further Escape closes Full view.
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && fullView.isOpen()) {
    if (heldTarget()) pressMap(null);
    else fullView.close();
    return;
  }
  if (ev.key === 'Escape' && facing === sealEl) {
    if (!facing.contains(document.activeElement)) sealHeading()?.focus({ preventScroll: true });
    keepCard(() => gate.setView({ seal: false }));
    return;
  }
  if (ev.key !== 'Escape') return;
  pointing.hold(null);
  if (facing !== cardEls[cardFace]) return;
  // Taken back to the card first, focus then goes where a closing card sends it.
  if (!facing.contains(document.activeElement)) cardHeading()?.focus({ preventScroll: true });
  closeCard();
});

// ── The seal (ho-09.1) ─────────────────────────────────────────────────────

sealEl.innerHTML = sealSideHtml();
for (const spot of sealSpots()) {
  const button = sealSpotsEl.querySelector(`[data-spot="${spot.spot}"]`);
  if (button instanceof HTMLElement) Object.assign(button.style, spotBox(spot));
}
// A seal whose piece of furniture is not on the plate has nothing to stand on.
for (const button of sealSpotsEl.querySelectorAll('.seal-spot')) {
  if (button instanceof HTMLElement && !button.style.left) button.remove();
}

/**
 * Both map seals toggle the same side. Preserve the work or relationship
 * beneath it, as Escape does. Only opening needs to bring the column up.
 */
sealSpotsEl.addEventListener('click', (ev) => {
  const spot = ev.target instanceof Element ? ev.target.closest('.seal-spot') : null;
  if (!(spot instanceof HTMLElement) || !plate) return;
  fullView.close(true);
  const opening = !gate.currentView().seal;
  keepCard(() => gate.setView({ seal: opening }));
  if (opening) {
    remember(spot);
    reveal(turnEl);
  }
});

/** The rune the pointer is over, and the one focused or tapped. @type {string | null} */
let runeHovered = null;
let runeHeld = /** @type {string | null} */ (null);
/** The entry a target is in, by its rune. @param {EventTarget | null} target */
const runeOf = (target) => (target instanceof Element ? /** @type {HTMLElement | null} */ (target.closest('.seal-rune'))?.dataset.rune ?? null : null);
const runeList = /** @type {HTMLElement} */ (sealEl.querySelector('.seal-runes'));
const runeHeads = /** @type {HTMLElement[]} */ ([...sealEl.querySelectorAll('.seal-rune-head')]);
/**
 * Light the rune pointed at, or else the one held: its strokes stand out of
 * the seal. Where the column is short and the runes fold (styles.css sets
 * --folded), its reading is the one open, and with none chosen the first's is;
 * each name's `aria-expanded` says whether its reading shows.
 */
const lightRune = () => {
  const rune = runeHovered ?? runeHeld;
  if (rune) sealEl.dataset.lit = rune;
  else delete sealEl.dataset.lit;
  const open = rune ?? SEAL_TEXT.runes[0].id;
  sealEl.dataset.open = open;
  const folded = getComputedStyle(runeList).getPropertyValue('--folded').trim() === '1';
  for (const head of runeHeads) head.setAttribute('aria-expanded', String(!folded || runeOf(head) === open));
};
lightRune();
// The column's height decides whether the runes fold, so it is read again as it changes.
new ResizeObserver(() => lightRune()).observe(/** @type {HTMLElement} */ (sealEl.querySelector('.seal-body')));
sealEl.addEventListener('pointerover', (ev) => {
  if (ev.pointerType !== 'mouse') return; // a touch lights by its tap, below
  runeHovered = runeOf(ev.target);
  lightRune();
});
sealEl.addEventListener('pointerleave', () => {
  runeHovered = null;
  lightRune();
});
sealEl.addEventListener('focusin', (ev) => {
  runeHeld = runeOf(ev.target);
  lightRune();
});
sealEl.addEventListener('focusout', (ev) => {
  if (runeOf(ev.relatedTarget) == null) runeHeld = null;
  lightRune();
});
sealEl.addEventListener('click', (ev) => {
  runeHeld = runeOf(ev.target);
  lightRune();
});
// The arrows walk the four names, as Tab does.
runeList.addEventListener('keydown', (ev) => {
  const at = runeHeads.indexOf(/** @type {HTMLElement} */ (ev.target));
  if (at < 0 || (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp')) return;
  ev.preventDefault();
  runeHeads[(at + (ev.key === 'ArrowDown' ? 1 : runeHeads.length - 1)) % runeHeads.length].focus();
});

indexEl.addEventListener('input', (ev) => {
  if (ev.target instanceof HTMLInputElement && ev.target.id === 'q') {
    gate.setView({ q: ev.target.value }, { replace: true });
  }
});

// ── The opening ────────────────────────────────────────────────────────────

let seed = carto.activeSeed();
let opened = false;

/** Turns while a map draws itself (ho-08.67). */
const compass = createCompass(byId('compass'), paintedBy(clock));
/** The line beneath the map while it draws. */
const unfolding = createUnfolding(byId('unfolding'), gardenClock);
/** The finished map, kept for a return to the page. */
const keptDrawing = createKeptDrawing(() => window.sessionStorage, stamp);
/** The opening being played, so another map can stop it. @type {ReturnType<typeof playOpening> | null} */
let opening = null;
/** The finished map being put away, or null. @type {Promise<void> | null} */
let keeping = null;
// A link off the page pressed in that moment waits for it, a second at most.
document.addEventListener('click', (ev) => {
  const link = ev.target instanceof Element ? ev.target.closest('a[href]') : null;
  if (!keeping || !(link instanceof HTMLAnchorElement) || link.target || !gate.leadsAway(link.href)) return;
  if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
  ev.preventDefault();
  void Promise.race([keeping, new Promise((done) => { later(() => done(undefined), 1000); })]).then(() => gate.leave(link.href));
});
/** Counts the maps asked for, so one that is overtaken before it begins is not drawn. */
let maps = 0;

/**
 * Play the opening when the garden is first seen: on arrival, or for a
 * visitor who arrives at the Table, as the sheets first turn back from it. A
 * garden drawn before is set at rest on a return, beneath the Table too. A
 * reload brings a new garden, or the one its address names, with its opening.
 */
function playOnce() {
  if (opened) return;
  opened = true;
  drawMap();
}

/** Is this garden to be set at rest, because this visit has drawn it and this is no reload? */
const atRest = () => keptMap.drawn(seed) && !askedAgain;

/**
 * The map stands: the page takes it up, and what was asked for while it drew,
 * or by the URL on arrival (a card, a zoom), takes effect.
 * @param {import('./kept-drawing.js').RestingMap} rest @param {boolean} seen it did not draw itself, so it fades in
 */
function standMap(rest, seen) {
  map.setAttribute('viewBox', `0 0 ${rest.width} ${rest.height}`);
  plate = rest;
  receded = null;
  renderRecede(!seen); // a map set at rest is set as the chips have it
  if (rest.marks) {
    hits = createMapHits(map, rest);
    paper = createMapPaper(map, rest, indexer);
    refreshTargets();
  }
  if (tableUp) holdGarden(true);
  else if (seen) map.setAttribute('data-arriving', '');
  render();
  document.documentElement.dataset.opening = 'rest';
  glass.measure();
  if (pendingWork) bringGlass(pendingWork.id, pendingWork.fromCard);
  // The Table's island, if it was built before, so that it is there for the turn.
  later(() => void theTable().prepare(), 1000);
}

/** Draw the garden of the seed in force: with its opening, or at rest if this visit has drawn it or motion is reduced. */
async function drawMap() {
  const mine = ++maps;
  const seen = atRest();
  const kept = seen ? await keptDrawing.find(seed) : null;
  if (mine !== maps) return;
  if (!kept && seen && tableUp) {
    opened = false; // not kept: worked out when the sheets turn back to it, and not while the Table is up
    return;
  }
  if (kept) {
    map.innerHTML = kept.svg;
    unfolding.clear();
    standMap(kept, true);
    return;
  }
  // Let the column, the filters and the compass paint before the first frame is composed.
  requestAnimationFrame(() => {
    if (mine !== maps) return;
    const still = seen || reduceMotion();
    if (still) {
      compass.clear();
      unfolding.wait();
    } else {
      compass.turn(seed);
      unfolding.begin(beatsIn(indexer));
    }
    setTimeout(() => {
      if (mine !== maps) return;
      keptMap.keep(seed);
      opening = playOpening(map, {
        indexer,
        state: { themes: [], media: [], status: [] },
        seed,
        dials: LANDED_TUNERS,
        layers: LANDED_LAYERS,
        writing: true,
        reducedMotion: still,
        clock: gardenClock,
        onPhase: (phase) => still || unfolding.phase(phase),
        onBeat: (step) => unfolding.beat(step),
        onRest: (rest) => {
          standMap(rest, seen);
          if (still) unfolding.clear();
          compass.settle();
          // Kept at once, so that leaving just after it settles finds it on the way back (ho-09),
          // unless the visit has moved on to another garden meanwhile (ho-09.2).
          const drawn = seed;
          const now = keptDrawing.keep(drawn, rest, indexer.works().map((work) => work.id), () => keptMap.seed() === drawn).then(() => {
            if (keeping === now) keeping = null;
          });
          keeping = now;
        },
      });
    }, 0);
  });
}

/** Has "New map" been pressed on this page? Then no address it holds names the map drawn. */
let redrawn = false;

/**
 * "New map" (ho-08.67): draw a garden no one has seen, with its opening, over
 * whatever the map shows, a map still drawing too. The column stays as it is;
 * an open card's pin stands on the new map when it comes to rest. The new
 * garden is the one this visit keeps.
 */
function newMap() {
  releaseDrawing();
  opening?.cancel();
  opening = null;
  plate = null;
  recede.finish();
  pinnedTo = null;
  redrawn = true;
  map.removeAttribute('data-arriving');
  delete document.documentElement.dataset.opening;
  gate.dropSeed({ zoom: false });
  seed = carto.reseed();
  // Under a phone's map the button may be pressed with the map half off the screen.
  if (window.matchMedia(STACKED).matches) byId('map-frame').scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'nearest' });
  drawMap();
}

/**
 * Put away what the map shows or is drawing, for another garden or for none:
 * its opening, the compass, the line beneath it, the pin and the glass picture.
 */
function clearMap() {
  releaseDrawing();
  maps++;
  opening?.cancel();
  opening = null;
  compass.clear();
  unfolding.clear();
  plate = null;
  recede.finish();
  pinnedTo = null;
  map.removeAttribute('data-arriving');
  delete document.documentElement.dataset.opening;
}

/**
 * The browser brings this page back whole from its cache, by back or forward
 * (ho-09.2). It is a return, whatever brought it the first time, and it shows
 * what `restored` (src/kept-map.js) says: the garden the visit keeps, at rest
 * once it has been drawn, its opening still to come while it has not, and an
 * address that names a seed keeps its garden. What this page had begun of an
 * older garden, an opening or its keeping, does not land. The page does not
 * reload itself.
 */
window.addEventListener('pageshow', (ev) => {
  if (!ev.persisted) return;
  askedAgain = false;
  const then = restored({
    kept: keptMap.seed(),
    shown: seed,
    named: gate.currentSeed() !== null,
    begun: opened,
    settled: plate !== null,
    tableUp,
    drawn: keptMap.drawn,
  });
  if (then.act === 'stay') return;
  if (then.act === 'settle') {
    // Its own garden, half drawn: if it has come to rest on another page since, set it so.
    const mine = maps;
    void keptDrawing.find(seed).then((kept) => {
      if (!kept || mine !== maps || plate) return;
      clearMap();
      map.innerHTML = kept.svg;
      standMap(kept, true);
    });
    return;
  }
  if (opened) clearMap();
  seeds.resume(then.seed);
  seed = carto.reseed();
  if (then.act === 'wait') {
    // An unseen garden beneath the Table: nothing drawn now, its opening kept for when it is first seen.
    if (opened) map.innerHTML = '';
    opened = false;
    return;
  }
  drawMap();
});

gate.onChange(() => {
  const visit = gate.currentVisit();
  if (openingLine && visit) lines.set(visit, openingLine);
  openingLine = null;
  // Back, to an entry that names the seed this page arrived with: that map is gone.
  if (redrawn && gate.currentSeed() !== null) gate.dropSeed();
  else render();
});
render(true);
showNotice(/** @type {HTMLDialogElement} */ (byId('notice')), { narrow: window.matchMedia(NARROW).matches, storage: () => window.localStorage });
// Arriving at the Table, the garden is put back beneath it once the Table stands,
// so it is there for the turn and holds nothing up now.
if (!tableUp) playOnce();
else if (atRest()) later(playOnce, 2500);

console.log(`初心の園 — Shoshin no Sono. Indexer ready: ${indexer.works().length} works indexed; seed ${seed}.`);
