/**
 * The filters at the foot of the map sheet (ho-08.57 Decision 3): Type at the
 * left and Theme at the right, each a label with an "i" that explains it, and
 * its chips; and the count line. Pure: every function here maps the Indexer
 * and the Gate's state to an HTML string or a list; src/main.js owns the DOM.
 *
 * `filterWorks` and `chipVocabulary` moved here from the retired grid.js
 * (ho-03), unchanged: the filter_composition rule they apply is
 * src/filter.js's.
 */

import { matchesFilter } from './filter.js';
import { sampled } from './cartographer.js';

/** @typedef {import('./gate.js').FilterState} FilterState */
/** @typedef {ReturnType<typeof import('./indexer.js').createIndexer>} Indexer */
/** @typedef {import('./indexer.js').Work} Work */

/** @param {unknown} value @returns {string} */
export function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
}

/**
 * The works matching the active filter, per the shared filter_composition rule
 * (see src/filter.js): multiplicative across categories, additive within. An
 * archived essay is listed only when a status filter asks for its status.
 * @param {Indexer} indexer
 * @param {FilterState} state
 * @returns {Work[]}
 */
export function filterWorks(indexer, state) {
  return indexer.works().filter((w) => admitted(w, state) && matchesFilter(w, state));
}

/**
 * Does the listing admit this work at all, before any chip narrows it? Every
 * work but an archived essay; an archived essay only when a status filter asks
 * for its status.
 * @param {Work} w @param {FilterState} state @returns {boolean}
 */
const admitted = (w, state) => {
  const archivedEssay = w.source_kind === 'essay' && (w.source_status ?? w.status) === 'archived';
  return !archivedEssay || state.status.includes(w.status);
};

/**
 * The count's whole (review F06): the works the listing admits under this
 * state, with no chip narrowing them. "N of M" counts N within this M, so N
 * can never exceed it: a URL that asks for the archived essays counts them on
 * both sides.
 * @param {Indexer} indexer @param {FilterState} state @returns {number}
 */
export const listedCount = (indexer, state) => indexer.works().filter((w) => admitted(w, state)).length;

/**
 * The order the type chips are set in, as Andrew approved them on the board
 * Card-Flip: the Software door's types, then the Method door's, then the
 * rest. A type the vocabulary gains later follows, in vocabulary order.
 */
export const TYPE_ORDER = Object.freeze([
  'application', 'utility', 'instrument', 'infrastructure', 'method', 'reference', 'writing', 'site', 'endeavor',
]);

/**
 * Filter chips are derived from the corpus, not hardcoded — new vocabulary
 * values appear automatically as works carry them. A classified catalog's
 * types and themes come from its vocabularies; types in TYPE_ORDER.
 * @param {Indexer} indexer
 * @returns {{ types: string[], themes: string[], media: string[], status: string[] }}
 */
export function chipVocabulary(indexer) {
  const types = new Set();
  const themes = new Set();
  const media = new Set();
  const status = new Set();
  for (const w of indexer.works()) {
    for (const t of w.type ?? []) types.add(t);
    for (const t of w.themes) themes.add(t);
    for (const m of w.media) media.add(m);
    status.add(w.status);
  }
  const sorted = (/** @type {Set<string>} */ s) => [...s].sort();
  const portfolio = indexer.portfolio;
  const declared = portfolio ? Object.keys(portfolio.types) : sorted(types);
  const rank = (/** @type {string} */ t) => {
    const i = TYPE_ORDER.indexOf(t);
    return i === -1 ? TYPE_ORDER.length : i;
  };
  return {
    types: declared.map((t, i) => ({ t, i })).sort((a, b) => rank(a.t) - rank(b.t) || a.i - b.i).map(({ t }) => t),
    themes: portfolio ? Object.keys(portfolio.themes) : sorted(themes),
    media: sorted(media),
    status: sorted(status),
  };
}

/**
 * What the "i" beside each label says. The Type note's last clause on the
 * board ("and the map marks them") is held back: in this ho a chip does not
 * change the map.
 */
export const TIPS = Object.freeze({
  types: 'What kind of thing a work is: an application, an essay, a method. Choose one and the index lists only those works.',
  themes: 'What a work is about. A work can carry more than one theme, and a theme runs across every door.',
});

/**
 * The state with only the doors the catalog holds (ho-08.64 Decision 8). The
 * Gate reads a door's id as written; one the catalog does not hold has no
 * chip to press or to put right, so it is no choice, and does no harm.
 * @param {Indexer} indexer @param {FilterState} state @returns {FilterState}
 */
export function knownDoors(indexer, state) {
  if (!state.doors) return state;
  const ids = new Set(indexer.doors().map((d) => d.id));
  return { ...state, doors: state.doors.filter((id) => ids.has(id)) };
}

/** Is any chip on? @param {FilterState} state @returns {boolean} */
export const anyChip = (state) => Object.values(state).some((values) => values.length > 0);

/**
 * What pressing a chip does (Andrew, 15 December 2026, ho-08.65). It puts its
 * value on or lets it go; and a type or a theme put on turns the column to
 * Search, so the list is seen to narrow. Letting one go does not turn it, and
 * a door's chip stands on Search already.
 * @param {string[]} on the category's values that are on
 * @param {'types' | 'themes' | 'doors'} category @param {string} value
 * @returns {{ values: string[], toSearch: boolean }}
 */
export function pressChip(on, category, value) {
  const letGo = on.includes(value);
  return { values: letGo ? on.filter((v) => v !== value) : [...on, value], toSearch: !letGo && category !== 'doors' };
}

/**
 * The count line (Decision 3): "N works, M on the map" at rest, and
 * "N of M · Show all" when a chip is on or a search is typed — N the works
 * the index lists, M the works it lists with nothing narrowing it.
 * @param {{ shown: number, listed: number, onMap: number, narrowed: boolean }} counts
 * @returns {string}
 */
export function countHtml({ shown, listed, onMap, narrowed }) {
  if (!narrowed) return `${listed} ${listed === 1 ? 'work' : 'works'}, ${onMap} on the map`;
  return `${shown} of ${listed} · <button type="button" class="link" data-action="show-all">Show all</button>`;
}

/**
 * The works the map draws, by the completion rule (src/cartographer.js).
 * @param {Indexer} indexer @returns {number}
 */
export const onMapCount = (indexer) => indexer.works().filter(sampled).length;

/**
 * One filter group: its label, its "i" and its note, and its chips.
 * @param {'types' | 'themes'} category
 * @param {string} title
 * @param {string[]} values
 * @param {string[]} active
 * @param {Record<string, string>} labels
 * @param {boolean} open whether a phone shows it (see `filtersHtml`)
 * @returns {string}
 */
function groupHtml(category, title, values, active, labels, open) {
  const tip = `tip-${category}`;
  const chips = values
    .map((v) => {
      const on = active.includes(v);
      return `<button type="button" class="chip" aria-pressed="${on}" data-category="${category}" data-value="${escapeHtml(v)}">${escapeHtml(labels[v] ?? v)}</button>`;
    })
    .join('');
  return `<div class="filter-group" id="filter-${category}" data-group="${category}"${open ? ' data-open' : ''}>
  <div class="filter-head">
    <span class="smallcaps">${title}</span>
    <button type="button" class="info" aria-label="What ${title.toLowerCase()} means" aria-describedby="${tip}">i</button>
    <span class="tip" role="tooltip" id="${tip}">${escapeHtml(TIPS[category])}</span>
  </div>
  <div class="chips" role="group" aria-label="Filter by ${title.toLowerCase()}">${chips}</div>
</div>`;
}

/** @typedef {'types' | 'themes'} FilterGroup */

/**
 * The button a phone opens a group with (ho-08.66): its name, and how many of
 * its chips are on.
 * @param {FilterGroup} category @param {string} title @param {number} on @param {boolean} open
 * @returns {string}
 */
const foldHtml = (category, title, on, open) =>
  `<button type="button" class="chip fold" data-fold="${category}" aria-expanded="${open}" aria-controls="filter-${category}">${title}` +
  `${on > 0 ? `<span aria-hidden="true"> · ${on}</span><span class="visually-hidden">, ${on} on</span>` : ''}</button>`;

/**
 * The filters, whole: one line, then the Type group and the Theme group. The
 * line carries the count. On a desktop it lies on the Theme group's label
 * row, at the end, as on the board; on a phone it stands by itself under the
 * map, with a button for each group, and of the groups only the open one
 * shows (Andrew, 15 December 2026, ho-08.66). After the count is "New map",
 * which draws another garden (ho-08.67), and on a desktop the way to the
 * map's full view.
 * @param {Indexer} indexer
 * @param {FilterState} state
 * @param {{ shown: number, listed: number, onMap: number, narrowed: boolean }} counts
 * @param {FilterGroup | null} [open] the group a phone has open
 * @returns {string}
 */
export function filtersHtml(indexer, state, counts, open = null) {
  const vocab = chipVocabulary(indexer);
  const labels = indexer.portfolio ?? { types: {}, themes: {} };
  const count = `<span class="count" aria-live="polite">${countHtml(counts)}</span>`;
  return (
    `<div class="filter-line">${foldHtml('types', 'Type', state.types?.length ?? 0, open === 'types')}${foldHtml('themes', 'Theme', state.themes.length, open === 'themes')}${count}<button type="button" class="link new-map" data-action="new-map">New map</button><button type="button" class="link full-open" data-action="full">Full view</button></div>` +
    groupHtml('types', 'Type', vocab.types, state.types ?? [], labels.types, open === 'types') +
    groupHtml('themes', 'Theme', vocab.themes, state.themes, labels.themes, open === 'themes')
  );
}

/**
 * How far a measured width may run past the row and still count as fitting:
 * the browser lays out in fractions of a pixel, and the widths are measured
 * as it laid them out.
 */
const FIT_SLACK = 0.01;

/**
 * Wrap chips in a given order the way the browser's flex-wrap does: as many
 * as fit on a row, then the next row. A chip wider than the row stands alone.
 * @param {number[]} order the chips' indices, in the order they are set
 * @param {number[]} widths each chip's width @param {number} rowWidth @param {number} gap
 * @returns {number[][]} the rows, each its chips' indices in order
 */
export function wrapRows(order, widths, rowWidth, gap) {
  /** @type {number[][]} */
  const rows = [];
  let used = 0;
  for (const i of order) {
    const row = rows.at(-1);
    if (row && used + gap + widths[i] <= rowWidth + FIT_SLACK) {
      row.push(i);
      used += gap + widths[i];
    } else {
      rows.push([i]);
      used = widths[i];
    }
  }
  return rows;
}

/**
 * The order to set a group's chips in (ho-08.59 Decision 8): into the fewest
 * rows the width allows, with no row ending in room for a chip set below it.
 * Pure: from the chips' widths, in their vocabulary order, the row's width
 * and the gap between chips, to an order of their indices.
 *
 * The change is kept as small as it can be. The chips are wrapped in
 * vocabulary order, as they first stand; then a chip on a later row that fits
 * in an earlier row's room moves up, the last row's first, until none
 * does — so Tending, alone at the foot, joins Craft's row. Where that does not reach the
 * fewest rows, the rows are found by search instead (a group holds ten chips
 * or so): each chip, in vocabulary order, on the earliest row with room for
 * it, backtracking where that fails, and then moved up as before. Within a
 * row the chips stand in vocabulary order, so where the vocabulary order
 * already packs, it is kept. Set in the returned order, the browser's own
 * wrapping makes exactly these rows: each row's chips fit together, and no
 * later chip fits after them.
 * @param {number[]} widths each chip's width, in vocabulary order
 * @param {number} rowWidth @param {number} gap
 * @returns {number[]}
 */
export function packChips(widths, rowWidth, gap) {
  const n = widths.length;
  const w = widths.map((x) => Math.min(x, rowWidth));
  const fits = (/** @type {number} */ room, /** @type {number} */ x) => x <= room + FIT_SLACK;
  const inOrder = (/** @type {number[][]} */ rows) => rows.flatMap((row) => [...row].sort((a, b) => a - b));
  const moved = settle(wrapRows(w.map((_, i) => i), w, rowWidth, gap), w, rowWidth, gap, fits);
  for (let k = 1; k <= n; k++) {
    if (k === moved.length) return inOrder(moved);
    const rows = placeAll(w, rowWidth, gap, k, fits);
    if (rows) return inOrder(settle(rows, w, rowWidth, gap, fits));
  }
  return [];
}

/**
 * Place every chip on at most `k` rows, each on the earliest row with room,
 * backtracking where that fails; null when `k` rows cannot hold them.
 * @param {number[]} w @param {number} rowWidth @param {number} gap @param {number} k
 * @param {(room: number, x: number) => boolean} fits
 * @returns {number[][] | null}
 */
function placeAll(w, rowWidth, gap, k, fits) {
  const used = new Array(k).fill(0);
  /** @type {number[][]} */
  const rows = Array.from({ length: k }, () => []);
  let left = w.reduce((a, b) => a + b, 0);
  /** @param {number} i @param {number} opened @returns {boolean} */
  const place = (i, opened) => {
    if (i === w.length) return true;
    // Every chip left needs its width on some row: give up when the rows
    // left cannot hold that much.
    const room = used.reduce((a, u, r) => a + (r < opened ? Math.max(0, rowWidth - u - gap) : rowWidth), 0);
    if (left > room + FIT_SLACK * w.length) return false;
    for (let r = 0; r < Math.min(opened + 1, k); r++) {
      const next = rows[r].length === 0 ? w[i] : used[r] + gap + w[i];
      if (!fits(rowWidth, next)) continue;
      const before = used[r];
      used[r] = next;
      rows[r].push(i);
      left -= w[i];
      if (place(i + 1, Math.max(opened, r + 1))) return true;
      left += w[i];
      rows[r].pop();
      used[r] = before;
    }
    return false;
  };
  return place(0, 0) ? rows.filter((row) => row.length > 0) : null;
}

/**
 * Move a chip from a later row to the earliest row with room for it, until no
 * chip can move. The last row is looked at first, so a chip left alone at the
 * foot is the one that moves. A chip only ever moves up, so this ends.
 * @param {number[][]} rows @param {number[]} w @param {number} rowWidth @param {number} gap
 * @param {(room: number, x: number) => boolean} fits
 * @returns {number[][]}
 */
function settle(rows, w, rowWidth, gap, fits) {
  const width = (/** @type {number[]} */ row) => row.reduce((a, i) => a + w[i], 0) + gap * Math.max(0, row.length - 1);
  for (let moved = true; moved; ) {
    moved = false;
    for (let r = rows.length - 1; r >= 1 && !moved; r--) {
      for (const i of rows[r]) {
        const to = rows.slice(0, r).findIndex((row) => fits(rowWidth, width(row) + gap + w[i]));
        if (to === -1) continue;
        rows[to].push(i);
        rows[r] = rows[r].filter((j) => j !== i);
        moved = true;
        break;
      }
    }
  }
  return rows.filter((row) => row.length > 0);
}
