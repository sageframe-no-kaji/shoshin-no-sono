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

/** Is any chip on? @param {FilterState} state @returns {boolean} */
export const anyChip = (state) => Object.values(state).some((values) => values.length > 0);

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
 * @param {string} [after] markup set at the end of the label row
 * @returns {string}
 */
function groupHtml(category, title, values, active, labels, after = '') {
  const tip = `tip-${category}`;
  const chips = values
    .map((v) => {
      const on = active.includes(v);
      return `<button type="button" class="chip" aria-pressed="${on}" data-category="${category}" data-value="${escapeHtml(v)}">${escapeHtml(labels[v] ?? v)}</button>`;
    })
    .join('');
  return `<div class="filter-group" data-group="${category}">
  <div class="filter-head">
    <span class="smallcaps">${title}</span>
    <button type="button" class="info" aria-label="What ${title.toLowerCase()} means" aria-describedby="${tip}">i</button>
    <span class="tip" role="tooltip" id="${tip}">${escapeHtml(TIPS[category])}</span>${after}
  </div>
  <div class="chips" role="group" aria-label="Filter by ${title.toLowerCase()}">${chips}</div>
</div>`;
}

/**
 * The filters, whole: the Type group, then the Theme group with the count
 * line at the end of its label row, as on the board.
 * @param {Indexer} indexer
 * @param {FilterState} state
 * @param {{ shown: number, listed: number, onMap: number, narrowed: boolean }} counts
 * @returns {string}
 */
export function filtersHtml(indexer, state, counts) {
  const vocab = chipVocabulary(indexer);
  const labels = indexer.portfolio ?? { types: {}, themes: {} };
  const count = `<span class="count" aria-live="polite">${countHtml(counts)}</span>`;
  return (
    groupHtml('types', 'Type', vocab.types, state.types ?? [], labels.types) +
    groupHtml('themes', 'Theme', vocab.themes, state.themes, labels.themes, count)
  );
}
