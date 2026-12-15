/**
 * The column (ho-08.57, ho-08.59) — the sheet beside the map, with three
 * sides (ho-08.59 Decision 1). Five Roads In, on arrival: the heading, a
 * Search button, and one road per door, sized to share the column's height.
 * The index: the way back to the roads, the search, a line of the doors that
 * jump to their sections, and one index sorted by door. The third side, a
 * work's card, is src/card.js's. Pure: every function maps the Indexer and
 * the Gate's state and view to an HTML string or a list; src/main.js owns the
 * DOM, the turning between sides, the scrolling and the focus.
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
 * The sides the column's three chips turn to (ho-08.64 Decision 7), in order:
 * Five Roads In, the index, and the Cartographer's Table.
 * @type {ReadonlyArray<readonly ['roads' | 'index' | 'table', string]>}
 */
export const SIDES = Object.freeze([['roads', 'Door'], ['index', 'Search'], ['table', 'Table']]);

/**
 * The three chips, the same row at the top of every side; the chip for the
 * side showing is pressed. A work's card is none of the three, so there none is.
 * @param {'roads' | 'index' | 'table' | null} showing @returns {string}
 */
export const sideChipsHtml = (showing) =>
  `<div class="chips side-chips" role="group" aria-label="Sides of the column">${SIDES
    .map(([side, name]) => `<button type="button" class="chip" aria-pressed="${side === showing}" data-side="${side}">${name}</button>`)
    .join('')}</div>`;

/** The index's way back to the roads (ho-08.59 Decision 4), named for where it goes. */
export const ROADS_BACK = `← ${HEADING}`;

/** The roads' button that turns the column to the index (ho-08.59 Decision 3). */
export const SEARCH_LABEL = 'Search';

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

/** The magnifier beside "Search" and in the field. @param {number} size */
const magnifier = (size) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 16 16" aria-hidden="true"><circle cx="6.5" cy="6.5" r="5" fill="none" stroke="currentColor" stroke-width="1.2"></circle><path d="M10.2 10.2 L15 15" stroke="currentColor" stroke-width="1.2"></path></svg>`;

/**
 * The roads' heading row: "Five Roads In" and, at its right, Search. The
 * heading takes focus when a card closes and the name that opened it no
 * longer stands (review F04).
 * @returns {string}
 */
export function roadsHeadHtml() {
  return `<h2 class="column-title" tabindex="-1">${HEADING}</h2>
<button type="button" class="side-turn" data-action="search">${magnifier(13)} ${SEARCH_LABEL}</button>`;
}

/**
 * A control that turns to the index at a door: "See all" on a road, a door's
 * name in the index's line of doors.
 * @param {{ id: string, name: string }} door @param {string} text @param {string} cls
 */
const jumpHtml = (door, text, cls) =>
  `<button type="button" class="${cls}" data-jump="${escapeHtml(door.id)}"${text === door.name ? '' : ` aria-label="${escapeHtml(`${text}: ${door.name}`)}"`}>${escapeHtml(text)}</button>`;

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
      const head = `<div class="road-head"><span class="smallcaps">${escapeHtml(door.name)}</span>${jumpHtml(door, 'See all', 'link see-all')}</div>`;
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
 * The index's line of door names, each a jump to its section (ho-08.59
 * Decision 1); it was the folded roads in ho-08.57.
 * @param {Indexer} indexer @returns {string}
 */
export function doorLineHtml(indexer) {
  return indexer
    .doors()
    .map((door) => jumpHtml(door, door.name, 'link door-jump'))
    .join('<span class="door-sep" aria-hidden="true">·</span>');
}

/** The search field, holding the search as typed. @param {string} q @returns {string} */
export function searchHtml(q) {
  return `<label class="search">
${magnifier(16)}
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
 * index order as far as `shown` lists them. Every door keeps its heading so
 * "See all" always lands, even when nothing is shown at all (review F05); a
 * door with nothing shown says so, and with nothing shown anywhere one line
 * above the doors says so first. A door's heading takes focus when "See all"
 * turns to it (ho-08.59 Decision 3).
 * @param {Indexer} indexer @param {Set<string>} shown @returns {string}
 */
export function indexHtml(indexer, shown) {
  const none = shown.size === 0 ? '<p class="none">No works match.</p>' : '';
  return none + indexer
    .doors()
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
 * The index's side, whole: the way back to the roads, the search holding
 * what was typed, the line of doors, and the index answering the chips and
 * the search. The top stands still; the index scrolls beneath it.
 * @param {Indexer} indexer @param {FilterState} state @param {ColumnView} view
 * @returns {string}
 */
export function indexSideHtml(indexer, state, view) {
  return `<div class="column-head index-head"><button type="button" class="link side-back" data-action="roads">${escapeHtml(ROADS_BACK)}</button></div>
${searchHtml(view.q)}
<nav class="door-line" id="door-line" aria-label="Doors">${doorLineHtml(indexer)}</nav>
<div class="index-body" id="index-body"><div class="index" id="index">${indexHtml(indexer, shownIds(indexer, state, view.q))}</div></div>`;
}
