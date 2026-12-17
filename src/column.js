/**
 * The column (ho-08.57, ho-08.59, ho-08.64) — the sheet beside the map, and
 * its sides. Five Roads In, on arrival: one road per door, sized to share the
 * column's height. The index: the search, the doors as chips that choose, and
 * one index sorted by door. A work's card is src/card.js's, and the
 * Cartographer's Table src/table.js's. Every side carries the same row at its
 * top, three chips that turn the column: Door, Search, Table. Pure: every
 * function maps the Indexer and the Gate's state and view to an HTML string or
 * a list; src/main.js owns the DOM, the turning between sides, the scrolling
 * and the focus.
 *
 * Typeset in the map's register: rules, small caps, dotted leaders and
 * underlined text links, as on the board Card-Flip.
 */

import { escapeHtml, filterWorks } from './filters.js';

/** @typedef {import('./gate.js').FilterState} FilterState */
/** @typedef {import('./gate.js').ColumnView} ColumnView */
/** @typedef {ReturnType<typeof import('./indexer.js').createIndexer>} Indexer */
/** @typedef {import('./indexer.js').Work} Work */

/** The column's heading, ruled 12 December 2026. */
export const HEADING = 'Five Roads In';

/**
 * The sides the column's two chips turn to (ho-08.64 Decision 7), in order:
 * Five Roads In and the index. The Cartographer's Table is not a side of the
 * garden but a place beside it, and the header leads there (ho-08.67).
 * @type {ReadonlyArray<readonly ['roads' | 'index', string]>}
 */
export const SIDES = Object.freeze([['roads', 'Door'], ['index', 'Search']]);

/**
 * The two chips, the same row at the top of every side; the chip for the side
 * showing is pressed. A work's card is neither, so there neither is.
 * @param {'roads' | 'index' | null} showing @returns {string}
 */
export const sideChipsHtml = (showing) =>
  `<div class="chips side-chips" role="group" aria-label="Sides of the column">${SIDES
    .map(([side, name]) => `<button type="button" class="chip" aria-pressed="${side === showing}" data-side="${side}">${name}</button>`)
    .join('')}</div>`;

/**
 * The works the index lists: those the chips pass and the search matches.
 * @param {Indexer} indexer @param {FilterState} state @param {string} q
 * @returns {Set<string>}
 */
export function shownIds(indexer, state, q) {
  const found = new Set(indexer.search(q).map((w) => w.id));
  return new Set(filterWorks(indexer, state).filter((w) => found.has(w.id)).map((w) => w.id));
}

/**
 * A door's works in index order (Decision 4): its features first, the leading
 * one first, then the rest A–Z by name.
 * @param {Indexer} indexer @param {string} doorId @returns {Work[]}
 */
export function indexOrder(indexer, doorId) {
  const works = indexer.worksByDoor(doorId);
  const features = works.filter((w) => w.featured);
  const rest = works.filter((w) => !w.featured).sort((a, b) => a.name.localeCompare(b.name, 'en'));
  return [...features, ...rest];
}

/**
 * A work's name as a button that opens its card (ho-08.58 Decision 1). The
 * page turns the column over to the card named by `data-open`.
 * @param {Work} work @param {string} cls
 */
export const openHtml = (work, cls) =>
  `<button type="button" class="${cls}" data-open="${escapeHtml(work.id)}">${escapeHtml(work.name)}</button>`;

/** A work's line under its name: the hero line, else its short description. @param {Work} work */
export const heroLine = (work) => work.hero ?? work.short_description;

/**
 * A work's types as the index row ends on them, by their labels.
 * @param {Indexer} indexer @param {Work} work @returns {string}
 */
export function typeText(indexer, work) {
  const labels = indexer.portfolio?.types ?? {};
  return (work.type ?? work.media).map((t) => labels[t] ?? t).join(', ');
}

/** The magnifier in the search field. */
const MAGNIFIER =
  '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="6.5" cy="6.5" r="5" fill="none" stroke="currentColor" stroke-width="1.2"></circle><path d="M10.2 10.2 L15 15" stroke="currentColor" stroke-width="1.2"></path></svg>';

/**
 * The roads' heading row: the three chips, Door pressed, and "Five Roads In"
 * at their right. The heading takes focus when a card closes and the name
 * that opened it no longer stands (review F04).
 * @returns {string}
 */
export function roadsHeadHtml() {
  return `${sideChipsHtml('roads')}
<h2 class="column-title" tabindex="-1">${HEADING}</h2>`;
}

/**
 * "See all" on a road: it turns to the index with its door's chip pressed
 * (ho-08.64 Decision 8).
 * @param {{ id: string, name: string }} door
 */
const seeAllHtml = (door) =>
  `<button type="button" class="link see-all" data-see="${escapeHtml(door.id)}" aria-label="See all: ${escapeHtml(door.name)}">See all</button>`;

/**
 * Five Roads In: one road per door, in the doors' order. A road shows the
 * door's name and "See all", then its leading feature's name, a button that
 * opens its card, with its main link, then the feature's hero line. The name
 * sits in its own span, so the styles can hold it to two lines (Decision 2).
 * A door with no feature shows its name and "See all" alone.
 * @param {Indexer} indexer @returns {string}
 */
export function roadsHtml(indexer) {
  return indexer
    .doors()
    .map((door) => {
      const lead = indexer.leadFeature(door.id);
      const head = `<div class="road-head"><span class="smallcaps">${escapeHtml(door.name)}</span>${seeAllHtml(door)}</div>`;
      if (!lead) return `<section class="road" data-door="${escapeHtml(door.id)}">${head}</section>`;
      const dest = indexer.mainLink(lead.id);
      const link = dest ? `<a class="road-dest" href="${escapeHtml(dest.url)}">${escapeHtml(dest.label)}</a>` : '';
      return `<section class="road" data-door="${escapeHtml(door.id)}" data-work="${escapeHtml(lead.id)}">${head}
<div class="road-work"><button type="button" class="road-name" data-open="${escapeHtml(lead.id)}"><span class="road-name-text">${escapeHtml(lead.name)}</span></button>${link}</div>
<p class="road-hero">${escapeHtml(heroLine(lead))}</p></section>`;
    })
    .join('');
}

/**
 * The doors as chips that choose (ho-08.64 Decision 8): more than one can be
 * pressed, and with none pressed the index shows every door.
 * @param {Indexer} indexer @param {string[]} [chosen] @returns {string}
 */
export function doorChipsHtml(indexer, chosen = []) {
  return indexer
    .doors()
    .map((door) => `<button type="button" class="chip" aria-pressed="${chosen.includes(door.id)}" data-category="doors" data-value="${escapeHtml(door.id)}">${escapeHtml(door.name)}</button>`)
    .join('');
}

/** The search field, holding the search as typed. @param {string} q @returns {string} */
export function searchHtml(q) {
  return `<label class="search">
${MAGNIFIER}
<span class="visually-hidden">Search the works</span>
<input type="search" id="q" name="q" autocomplete="off" spellcheck="false" placeholder="Search by name, tool or topic" value="${escapeHtml(q)}">
</label>`;
}

/**
 * One index row: the name, a button that opens the work's card; "door
 * feature" for a feature; a dotted leader and the work's types.
 * @param {Indexer} indexer @param {Work} work @returns {string}
 */
function rowHtml(indexer, work) {
  const note = work.featured ? '<span class="row-note">door feature</span>' : '';
  return `<li class="row" data-work="${escapeHtml(work.id)}">${openHtml(work, 'row-name')}${note}<span class="leader" aria-hidden="true"></span><span class="row-type">${escapeHtml(typeText(indexer, work))}</span></li>`;
}

/**
 * The index: one section per door, in the doors' order, each its works in
 * index order as far as `shown` lists them. With doors chosen, those doors'
 * sections alone (ho-08.64 Decision 8). Every one of them keeps its heading so
 * "See all" always lands, even when nothing is shown at all (review F05); a
 * door with nothing shown says so, and with nothing shown anywhere one line
 * above the doors says so first. A door's heading takes focus when "See all"
 * turns to it (ho-08.59 Decision 3).
 * @param {Indexer} indexer @param {Set<string>} shown @param {string[]} [chosen] @returns {string}
 */
export function indexHtml(indexer, shown, chosen = []) {
  const none = shown.size === 0 ? '<p class="none">No works match.</p>' : '';
  return none + indexer
    .doors()
    .filter((door) => chosen.length === 0 || chosen.includes(door.id))
    .map((door) => {
      const rows = indexOrder(indexer, door.id).filter((w) => shown.has(w.id));
      const body = rows.length > 0
        ? `<ul class="rows">${rows.map((w) => rowHtml(indexer, w)).join('')}</ul>`
        : '<p class="none">None here match.</p>';
      return `<section class="index-door" id="door-${escapeHtml(door.id)}" data-door="${escapeHtml(door.id)}" aria-label="${escapeHtml(door.name)}"><h3 class="smallcaps index-door-name" tabindex="-1">${escapeHtml(door.name)}</h3>${body}</section>`;
    })
    .join('');
}

/**
 * The roads' side, whole: the heading row, then the five roads.
 * @param {Indexer} indexer @returns {string}
 */
export function roadsSideHtml(indexer) {
  return `<div class="column-head">${roadsHeadHtml()}</div>
<div class="roads" id="roads">${roadsHtml(indexer)}</div>`;
}

/**
 * The index's side, whole: the three chips, the search holding what was
 * typed, the doors that choose, and the index answering the chips and the
 * search. The top stands still; the index scrolls beneath it. The doors'
 * chips are named "Door" as the chips under the map are named Type and
 * Theme (ho-09): at the start of their row, so the column loses no height,
 * and on a phone above them. The group says it to a reader, so the word is
 * for the eye.
 * @param {Indexer} indexer @param {FilterState} state @param {ColumnView} view
 * @returns {string}
 */
export function indexSideHtml(indexer, state, view) {
  return `<div class="column-head">${sideChipsHtml('index')}</div>
${searchHtml(view.q)}
<div class="chips door-chips" id="door-chips" role="group" aria-label="Filter by door"><span class="smallcaps door-label" aria-hidden="true">Door</span>${doorChipsHtml(indexer, state.doors)}</div>
<div class="index-body" id="index-body"><div class="index" id="index">${indexHtml(indexer, shownIds(indexer, state, view.q), state.doors)}</div></div>`;
}
