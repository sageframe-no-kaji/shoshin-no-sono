/**
 * The work card (ho-08.58 Decision 2) — the back of the column. Selecting a
 * work turns the column over to its card: the name, the hero line, type and
 * status with the work's door, the short description with "More" for the
 * long, where it goes, the range it is part of, its related works, its themes
 * and when it was last updated. Pure: every function maps the Indexer and a
 * work to an HTML string; src/main.js owns the turn, the focus and the zoom.
 *
 * Typeset in the column's register, as on the board Card-Shodo: rules, small
 * caps, dotted leaders and underlined text links. A part the catalog holds
 * nothing for is left out, never shown empty.
 */

import { escapeHtml } from './filters.js';
import { isCodeLink, isPiece } from './indexer.js';
import { sideChipsHtml, typeText } from './column.js';
import { zoomLabel } from './zoom.js';

/** @typedef {ReturnType<typeof import('./indexer.js').createIndexer>} Indexer */
/** @typedef {import('./indexer.js').Work} Work */
/** @typedef {import('./gate.js').FilterState} FilterState */

/** The card's heading id: focus moves to it when the card opens. */
export const CARD_HEADING = 'card-heading';

/** The zoom control's words. */
export const ZOOM_LABEL = 'Zoom to it on the map';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/**
 * A catalog date as the card reads it: `2026-12-11` → "11 December 2026".
 * Anything else is shown as written.
 * @param {string} iso @returns {string}
 */
export function longDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const month = MONTHS[Number(m[2]) - 1];
  return month ? `${Number(m[3])} ${month} ${m[1]}` : iso;
}

/**
 * Where a link goes, as the card shows it beside the link: a GitHub link by
 * its owner and repository, any other by its host and path, without the
 * scheme, `www.` or a closing slash. A link that does not parse is shown as
 * written.
 * @param {string} url @returns {string}
 */
export function destination(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return url;
  }
  const path = u.pathname.replace(/\/+$/, '');
  if (u.hostname === 'github.com' || u.hostname === 'www.github.com') return path.replace(/^\//, '') || 'github.com';
  return `${u.hostname.replace(/^www\./, '')}${path}`;
}

/** Outlets a piece is published on, where a journal is what it is published in. */
const ON = /^(LinkedIn|Medium|Substack)\b|\.[a-z]{2,}$/i;
const IN = /\b(Journal|Magazine|Review|Press)\b/i;

/**
 * Where a piece with no address was published, in plain words (Andrew, 15
 * December 2026, ho-08.66): "Published in Thresholds Journal", "Published on
 * LinkedIn". An outlet that publishes nothing, a college or a fellowship, is
 * named and no more is claimed of it.
 * @param {string} outlet @returns {string}
 */
export const publishedText = (outlet) => (ON.test(outlet) ? `Published on ${outlet}` : IN.test(outlet) ? `Published in ${outlet}` : outlet);

/**
 * A work's status in the card's words: its status bucket's label where the
 * catalog gives one ("In development"), else its raw status, spaced.
 * @param {Indexer} indexer @param {Work} work @returns {string}
 */
export function statusText(indexer, work) {
  const bucket = work.status_bucket ? indexer.portfolio?.buckets?.[work.status_bucket] : undefined;
  return bucket ?? work.status.replace(/[-_]+/g, ' ');
}

/**
 * One row: a left part, a dotted leader, a quiet right part.
 * @param {string} left HTML @param {string} right text
 */
const rowHtml = (left, right) =>
  `<li class="row">${left}<span class="leader" aria-hidden="true"></span><span class="row-type">${escapeHtml(right)}</span></li>`;

/**
 * A button that turns the card to another work.
 * @param {Work} work
 */
const openHtml = (work) =>
  `<button type="button" class="row-name" data-open="${escapeHtml(work.id)}">${escapeHtml(work.name)}</button>`;

/**
 * A section with its small-caps heading, or nothing when it has no rows.
 * @param {string} title @param {string[]} rows @param {string} cls
 */
const sectionHtml = (title, rows, cls) =>
  rows.length === 0
    ? ''
    : `<section class="card-part ${cls}"><h3 class="smallcaps card-part-title">${title}</h3><ul class="rows">${rows.join('')}</ul></section>`;

/**
 * The card's top bar: the three chips that turn the column, none of them
 * pressed (ho-08.64 Decision 7), and, for a work the map draws, the zoom — a
 * control while the map shows the whole territory, a note while zoomed.
 * @param {{ onMap: boolean, zoomed: boolean }} opts @returns {string}
 */
export function cardBarHtml({ onMap, zoomed }) {
  const zoom = !onMap
    ? ''
    : zoomed
      ? `<span class="card-shown">Shown on the map at ${zoomLabel()}</span>`
      : `<button type="button" class="link card-zoom" data-action="zoom">${ZOOM_LABEL}</button>`;
  return sideChipsHtml(null) + zoom;
}

/** What on a card answers a press of its own. */
const CONTROLS = 'a, button, input, select, textarea, summary, label';

/**
 * Does a press on a card turn the column back to the side the card was
 * opened from (ho-08.64 Decision 9)? On any blank part of it, or on plain
 * text; not on a control, and not where the press made, or let go, a
 * selection of the card's text.
 * @param {{ closest: (selector: string) => unknown }} target what was pressed
 * @param {boolean} selecting text was selected when the press began or when it ended
 * @returns {boolean}
 */
export const turnsBack = (target, selecting) => !selecting && !target.closest(CONTROLS);

/**
 * The heading: the name, with its Japanese name and its translation where the
 * work has them. The heading takes focus when the card opens.
 * @param {Work} work @returns {string}
 */
export function titleHtml(work) {
  const native = work.native_script ? `<span class="card-native" lang="ja">${escapeHtml(work.native_script)}</span>` : '';
  const gloss = work.native_translation ? `<span class="card-gloss">${escapeHtml(work.native_translation)}</span>` : '';
  return `<div class="card-title"><h2 class="card-name" id="${CARD_HEADING}" tabindex="-1">${escapeHtml(work.name)}</h2>${native}${gloss}</div>`;
}

/**
 * Type and status in small caps, the door at the right.
 * @param {Indexer} indexer @param {Work} work @returns {string}
 */
export function kindHtml(indexer, work) {
  const door = indexer.doors().find((d) => d.id === work.door);
  const types = typeText(indexer, work);
  const kind = [types, statusText(indexer, work)].filter(Boolean).map((p) => escapeHtml(p)).join('<span class="card-dot" aria-hidden="true"> · </span>');
  const doorHtml = door ? `<span class="card-door">${escapeHtml(door.name)}</span>` : '';
  return `<div class="card-kind smallcaps"><span class="card-kind-text">${kind}</span>${doorHtml}</div>`;
}

/**
 * The short description and, where the catalog holds a long one, "More",
 * which opens it in place beneath.
 * @param {Work} work @returns {string}
 */
export function descriptionHtml(work) {
  const long = (work.substantive_description ?? []).filter((p) => p.trim() !== '');
  const more = long.length > 0
    ? ` <button type="button" class="link card-more" data-action="more" aria-expanded="false" aria-controls="card-long">More</button>`
    : '';
  const short = work.short_description ? escapeHtml(work.short_description) : '';
  const lead = short || more ? `<p class="card-short">${short}${more}</p>` : '';
  const body = long.length > 0
    ? `<div class="card-long" id="card-long" hidden>${long.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}</div>`
    : '';
  return lead + body;
}

/**
 * Where it goes: the main link first, then the others, each with its
 * destination at the end of its leader. A piece of writing's link names its
 * publisher, so its destination is the host alone. A piece with no address
 * says where it was published, as text. Nothing for a work with neither.
 * @param {Indexer} indexer @param {Work} work @returns {string}
 */
export function linksHtml(indexer, work) {
  const piece = isPiece(work);
  const rows = indexer.links(work.id).map((d) => {
    const goes = destination(/** @type {string} */ (d.url));
    return rowHtml(`<a class="card-link" href="${escapeHtml(d.url)}">${escapeHtml(d.label)}</a>`, piece && !isCodeLink(d) ? goes.split('/')[0] : goes);
  });
  if (rows.length === 0 && piece && work.outlet) rows.push(`<li class="row"><span class="row-name-text">${escapeHtml(publishedText(work.outlet))}</span></li>`);
  return sectionHtml('Where it goes', rows, 'card-links');
}

/**
 * Part of (ho-08.58 Decision 2, as repaired after review F01 and F02): the
 * range, by its name. Where the catalog or an owner's ruling names the range's
 * summit, the name is a button that turns the card to the summit's, and the
 * leader ends on "range" — "range around Pālana" where the summit is named
 * otherwise; the summit's own card names the range as text and says it is its
 * summit. Where no summit is named, the range is named in plain words and no
 * member is called its summit. Where the family has a destination of its own,
 * the leader ends on that link instead, so the family's site is reachable from
 * every member. Nothing for a rangeless work.
 * @param {Indexer} indexer @param {Work} work @returns {string}
 */
export function rangeHtml(indexer, work) {
  const range = indexer.rangeOf(work.id);
  if (!range) return '';
  const { family, summit, links } = range;
  const name = escapeHtml(family.name);
  const left = summit && summit.id !== work.id
    ? `<button type="button" class="row-name" data-open="${escapeHtml(summit.id)}">${name}</button>`
    : `<span class="row-name-text">${name}</span>`;
  const words = !summit
    ? 'range'
    : summit.id === work.id
      ? 'this is its summit'
      : summit.name === family.name ? 'range' : `range around ${summit.name}`;
  const right = links.length > 0
    ? links.map((d) => `<a class="card-link" href="${escapeHtml(d.url)}">${escapeHtml(destination(/** @type {string} */ (d.url)))}</a>`).join(' ')
    : `<span class="row-type">${escapeHtml(words)}</span>`;
  return sectionHtml('Part of', [`<li class="row">${left}<span class="leader" aria-hidden="true"></span>${right}</li>`], 'card-range');
}

/**
 * Related: each related work as a button that turns the card to it, the
 * relation in plain words at the end of its leader.
 * @param {Indexer} indexer @param {Work} work @returns {string}
 */
export function relatedHtml(indexer, work) {
  const rows = indexer.related(work.id).map((r) => rowHtml(openHtml(r.work), r.relation));
  return sectionHtml('Related', rows, 'card-related');
}

/**
 * Themes, as the same chips the filters show: pressing one narrows the index
 * as the filter's own chip does.
 * @param {Indexer} indexer @param {Work} work @param {FilterState} state @returns {string}
 */
export function themesHtml(indexer, work, state) {
  if (work.themes.length === 0) return '';
  const labels = indexer.portfolio?.themes ?? {};
  const chips = work.themes
    .map((t) => {
      const on = state.themes.includes(t);
      return `<button type="button" class="chip" aria-pressed="${on}" data-category="themes" data-value="${escapeHtml(t)}">${escapeHtml(labels[t] ?? t)}</button>`;
    })
    .join('');
  return `<section class="card-part card-themes"><h3 class="smallcaps card-part-title">Themes</h3><div class="chips" role="group" aria-label="Filter by theme">${chips}</div></section>`;
}

/**
 * The whole card for a work, in Decision 2's order.
 * @param {Indexer} indexer @param {Work} work
 * @param {{ onMap: boolean, zoomed: boolean, state: FilterState }} opts
 *   whether the map draws the work, whether it is zoomed to it, and the
 *   filters (for the theme chips)
 * @returns {string}
 */
export function cardHtml(indexer, work, opts) {
  const hero = work.hero ? `<p class="card-hero">${escapeHtml(work.hero)}</p>` : '';
  return `<div class="card-bar">${cardBarHtml(opts)}</div>
<div class="card-body" data-work="${escapeHtml(work.id)}">
${titleHtml(work)}${hero}${kindHtml(indexer, work)}
${descriptionHtml(work)}
${linksHtml(indexer, work)}${rangeHtml(indexer, work)}${relatedHtml(indexer, work)}${themesHtml(indexer, work, opts.state)}
<p class="card-updated">Updated ${escapeHtml(longDate(work.last_updated))}</p>
</div>`;
}
