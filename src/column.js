/**
 * The column (ho-08.57 Decision 4) — a windowshade beside the map. Open, on
 * arrival, it reads "Five Roads In", one road per door; folded, the roads roll
 * up into one line of door names. Beneath either sits the search, and below
 * that one index sorted by door. Pure: every function maps the Indexer and the
 * Gate's state and view to an HTML string or a list; src/main.js owns the DOM,
 * the scrolling and the fold's toggling.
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

/**
 * The heading row and the fold button. The heading takes focus when a card
 * closes and the name that opened it no longer stands (review F04).
 * @param {ColumnView} view @returns {string}
 */
export function columnHeadHtml(view) {
  const label = view.fold ? 'Unfold' : 'Fold away';
  const chevron = view.fold ? 'M1 3 L5 7 L9 3' : 'M1 7 L5 3 L9 7';
  return `<h2 class="column-title" tabindex="-1">${HEADING}</h2>
<button type="button" class="fold" data-action="fold" aria-expanded="${!view.fold}" aria-controls="roads">${label} <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="${chevron}" fill="none" stroke="currentColor" stroke-width="1.2"></path></svg></button>`;
}

/**
 * The "See all" control that scrolls the index to a door.
 * @param {{ id: string, name: string }} door @param {string} text @param {string} cls
 */
const jumpHtml = (door, text, cls) =>
  `<button type="button" class="${cls}" data-jump="${escapeHtml(door.id)}"${text === door.name ? '' : ` aria-label="${escapeHtml(`${text}: ${door.name}`)}"`}>${escapeHtml(text)}</button>`;

/**
 * Five Roads In: one road per door, in the doors' order. A road shows the
 * door's name and "See all", then its leading feature's name, a button that
 * opens its card, with its main link, then the feature's hero line. A door with no feature shows its
 * name and "See all" alone.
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
<div class="road-work">${openHtml(lead, 'road-name')}${link}</div>
<p class="road-hero">${escapeHtml(heroLine(lead))}</p></section>`;
    })
    .join('');
}

/** The folded roads: one line of door names, each a jump. @param {Indexer} indexer @returns {string} */
export function doorLineHtml(indexer) {
  return indexer
    .doors()
    .map((door) => jumpHtml(door, door.name, 'link door-jump'))
    .join('<span class="door-sep" aria-hidden="true">·</span>');
}

/** The search field, holding the search as typed. @param {string} q @returns {string} */
export function searchHtml(q) {
  return `<label class="search">
<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="6.5" cy="6.5" r="5" fill="none" stroke="currentColor" stroke-width="1.2"></circle><path d="M10.2 10.2 L15 15" stroke="currentColor" stroke-width="1.2"></path></svg>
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
 * above the doors says so first.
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
      return `<section class="index-door" id="door-${escapeHtml(door.id)}" data-door="${escapeHtml(door.id)}" aria-label="${escapeHtml(door.name)}"><h3 class="smallcaps index-door-name">${escapeHtml(door.name)}</h3>${body}</section>`;
    })
    .join('');
}

/**
 * The column, whole, as it first renders: the heading row; then, in the
 * scrolling body, the roads (hidden when folded), the door line (hidden when
 * open) with the search beneath it, held at the top as the index scrolls, and
 * the index.
 * @param {Indexer} indexer @param {FilterState} state @param {ColumnView} view
 * @returns {string}
 */
export function columnHtml(indexer, state, view) {
  return `<div class="column-head">${columnHeadHtml(view)}</div>
<div class="column-body" id="column-body">
<div class="roads" id="roads"${view.fold ? ' hidden' : ''}>${roadsHtml(indexer)}</div>
<div class="column-fixed">
<nav class="door-line" id="door-line" aria-label="Doors"${view.fold ? '' : ' hidden'}>${doorLineHtml(indexer)}</nav>
${searchHtml(view.q)}
</div>
<div class="index" id="index">${indexHtml(indexer, shownIds(indexer, state, view.q))}</div>
</div>`;
}
