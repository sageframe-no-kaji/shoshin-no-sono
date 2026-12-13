/**
 * The grid view — the catalog as cards, organized by door, narrowed by
 * the Garden Gate's filter state. Pure: every function here maps (indexer,
 * state) to an HTML string; src/main.js owns the DOM. No component below the
 * Indexer is touched — the grid never sees raw catalog JSON.
 *
 * Aesthetic is deliberately mute; ho-04 owns the visual register.
 */

import { matchesFilter } from './filter.js';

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
 * (see src/filter.js): multiplicative across categories, additive within.
 * @param {Indexer} indexer
 * @param {FilterState} state
 * @returns {Work[]}
 */
export function filterWorks(indexer, state) {
  return indexer.works().filter(w => {
    const archivedEssay = w.source_kind === 'essay' && (w.source_status ?? w.status) === 'archived';
    return (!archivedEssay || state.status.includes(w.status)) && matchesFilter(w, state);
  });
}

/**
 * Filter chips are derived from the corpus, not hardcoded — new vocabulary
 * values appear automatically as works carry them.
 * @param {Indexer} indexer
 * @returns {{ themes: string[], media: string[], status: string[] }}
 */
export function chipVocabulary(indexer) {
  const themes = new Set();
  const media = new Set();
  const status = new Set();
  for (const w of indexer.works()) {
    for (const t of w.themes) themes.add(t);
    for (const m of w.media) media.add(m);
    status.add(w.status);
  }
  const sorted = (/** @type {Set<string>} */ s) => [...s].sort();
  return { themes: indexer.portfolio ? Object.keys(indexer.portfolio.themes) : sorted(themes), media: sorted(media), status: sorted(status) };
}

/** @param {string} text @param {number} max @returns {string} */
const truncate = (text, max) => (text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`);

/** @param {Work} w @param {Indexer['portfolio']} portfolio @returns {string} */
function cardHtml(w, portfolio) {
  const native = w.native_script
    ? `<span class="card-native" lang="ja" title="${escapeHtml(w.native_translation ?? '')}">${escapeHtml(w.native_script)}</span>`
    : '';
  const line = w.hero ?? truncate(w.short_description, 140);
  const status = w.status_bucket && portfolio ? portfolio.buckets[w.status_bucket] : w.status;
  const badges = [...(w.type?.map(t => portfolio?.types[t] ?? t) ?? w.media), status]
    .map((b) => `<span class="badge">${escapeHtml(b)}</span>`)
    .join('');
  const primary = w.deployment[0]?.url
    ? `<a class="card-cta" href="${escapeHtml(w.deployment[0].url)}">${escapeHtml(w.deployment[0].label)}</a>`
    : '';
  const companions = w.deployment.slice(1).filter(d => d.role && d.url && d.url !== w.repo)
    .map(d => `<a href="${escapeHtml(d.url)}">${escapeHtml(d.label)}</a>`).join('');
  const repo = w.repo
    ? `<a class="card-repo" href="${escapeHtml(w.repo)}">repo</a>`
    : '';
  return `<article class="card" data-work="${escapeHtml(w.id)}">
    <h3 class="card-name">${escapeHtml(w.name)} ${native}</h3>
    <p class="card-line">${escapeHtml(line)}</p>
    <p class="card-badges">${badges}</p>
    <p class="card-links">${primary}${companions}${repo}</p>
  </article>`;
}

/**
 * @param {string} title
 * @param {string} category
 * @param {string[]} values
 * @param {string[]} active
 * @param {Record<string, string>} [labels]
 * @param {Map<string, number>} [counts]
 * @returns {string}
 */
function chipRow(title, category, values, active, labels = {}, counts) {
  const chips = values
    .map(
      (v) =>
        `<button class="chip${active.includes(v) ? ' chip-active' : ''}" aria-pressed="${active.includes(v)}" data-category="${category}" data-value="${escapeHtml(v)}">${escapeHtml(labels[v] ?? v)}${counts ? ` (${counts.get(v) ?? 0})` : ''}</button>`,
    )
    .join('');
  return `<div class="chip-row" role="group" aria-label="${title}" data-chip-row="${category}"><span class="filter-label">${title}</span>${chips}</div>`;
}

/**
 * The full catalog body: chip bar, share/reset controls, one section per door,
 * in door order, each led by its feature (the Indexer's `worksByDoor` order).
 * @param {Indexer} indexer
 * @param {FilterState} state
 * @returns {string}
 */
export function renderCatalog(indexer, state) {
  const vocab = chipVocabulary(indexer);
  const matched = new Set(filterWorks(indexer, state).map((w) => w.id));
  const anyFilter = Object.values(state).some(values => values.length > 0);
  const portfolio = indexer.portfolio;
  const rows = [];
  if (portfolio) {
    const counts = new Map();
    for (const w of filterWorks(indexer, { ...state, buckets: [] })) {
      if (w.status_bucket) counts.set(w.status_bucket, (counts.get(w.status_bucket) ?? 0) + 1);
    }
    rows.push(chipRow('Type', 'types', Object.keys(portfolio.types), state.types ?? [], portfolio.types));
    rows.push(chipRow('Theme', 'themes', vocab.themes, state.themes, portfolio.themes));
    rows.push(chipRow('Status', 'buckets', Object.keys(portfolio.buckets), state.buckets ?? [], portfolio.buckets, counts));
    if (state.media.length) rows.push(chipRow('Media', 'media', state.media, state.media));
    if (state.status.length) rows.push(chipRow('Catalog status', 'status', state.status, state.status));
  } else {
    rows.push(chipRow('Theme', 'themes', vocab.themes, state.themes));
    rows.push(chipRow('Media', 'media', vocab.media, state.media));
    rows.push(chipRow('Status', 'status', vocab.status, state.status));
  }
  const controls = `<div class="controls">
    ${rows.join('')}
    <div class="actions">
      <button class="action" data-action="share">share this view</button>
      ${anyFilter ? '<button class="action" data-action="reset">reset filters</button>' : ''}
    </div>
  </div>`;

  const sections = indexer
    .doors()
    .map((d) => {
      const members = indexer.worksByDoor(d.id).filter((w) => matched.has(w.id));
      if (members.length === 0) return '';
      const intro = d.intro ? `<p class="door-intro">${escapeHtml(d.intro)}</p>` : '';
      return `<section class="door" data-door="${escapeHtml(d.id)}">
        <h2 class="door-name">${escapeHtml(d.name)}</h2>
        ${intro}
        <div class="cards">${members.map(w => cardHtml(w, portfolio)).join('')}</div>
      </section>`;
    })
    .join('');

  const body =
    matched.size > 0
      ? sections
      : `<p class="no-matches">No works match the active filters. <button class="action" data-action="reset">reset filters</button></p>`;

  const familyLinks = indexer.families().filter(f => f.deployment?.length &&
    indexer.familyMembers(f.id).some(w => matched.has(w.id))).map(f =>
    `<p class="card-links">${escapeHtml(f.name)} · ${f.deployment?.filter(d => d.url).map(d =>
      `<a href="${escapeHtml(d.url)}">${escapeHtml(d.label)}</a>`).join(' ')}</p>`).join('');

  return `${controls}<p class="count">${matched.size} of ${indexer.works().length} works</p>${familyLinks}${body}`;
}
