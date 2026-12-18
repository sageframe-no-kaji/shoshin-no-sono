/** The column card for a map connection (ho-09.3 Decisions 4 and 5). */

import { CARD_HEADING } from './card.js';
import { openHtml, typeText } from './column.js';
import { escapeHtml } from './filters.js';
import { RELATION_WORDS } from './indexer.js';

/** @typedef {ReturnType<typeof import('./indexer.js').createIndexer>} Indexer */
/** @typedef {import('./indexer.js').Edge} Edge */
/** @typedef {import('./indexer.js').Work} Work */

/** @param {Indexer} indexer @param {Work} work @returns {string} */
function endpointRow(indexer, work) {
  return `<li class="row">${openHtml(work, 'row-name')}<span class="leader" aria-hidden="true"></span><span class="row-type">${escapeHtml(typeText(indexer, work))}</span></li>`;
}

/**
 * Read a directed edge from its source, regardless of the order of the IDs.
 * Symmetric edges read in pair order so the Indexer's mirror reads the same.
 * @param {Edge} edge @param {Work} a @param {Work} b @returns {string}
 */
function relationSentence(edge, a, b) {
  const left = escapeHtml(a.name);
  const right = escapeHtml(b.name);
  if (edge.type === 'paired_with') return `${left} is paired with ${right}.`;
  if (edge.type === 'companion_to') return `${left} and ${right} are companions.`;

  const [source, target] = edge.source === a.id ? [left, right] : [right, left];
  const words = RELATION_WORDS[edge.type]?.in ?? edge.type.replace(/_/g, ' ');
  if (words.startsWith('its ')) return `${source} is ${target}’s ${escapeHtml(words.slice(4))}.`;
  const phrase = /\bits?\b/.test(words)
    ? escapeHtml(words).replace(/\bits?\b/, (word) => word === 'its' ? `${target}’s` : target)
    : `${escapeHtml(words)} ${target}`;
  return `${source} ${phrase}.`;
}

/** @param {Indexer} indexer @param {Edge} edge @param {Work} a @param {Work} b @returns {string} */
function relationshipHtml(indexer, edge, a, b) {
  const note = edge.note?.trim() ? `<p class="card-short">${escapeHtml(edge.note)}</p>` : '';
  const essay = edge.articulated_in ? indexer.getWork(edge.articulated_in) : undefined;
  const link = essay ? indexer.mainLink(essay.id) : null;
  const outward = link?.url && /^https?:\/\//i.test(link.url)
    ? ` · <a class="card-link" href="${escapeHtml(link.url)}">${escapeHtml(link.label)}</a>`
    : '';
  const citation = essay
    ? `<p class="card-short">Articulated in ${openHtml(essay, 'row-name')}${outward}</p>`
    : '';
  return `<div><p class="card-short">${relationSentence(edge, a, b)}</p>${note}${citation}</div>`;
}

/**
 * Render the two works, their catalog relationships and, for a ridge, their
 * shared range. Invalid pairs have no card.
 * @param {Indexer} indexer
 * @param {string} key sorted endpoint IDs separated by a space
 * @param {boolean} ridge whether the pressed mark is a ridge line
 * @returns {string}
 */
export function lineCardHtml(indexer, key, ridge) {
  const ids = key.split(' ');
  if (ids.length !== 2 || ids[0] === ids[1]) return '';
  const a = indexer.getWork(ids[0]);
  const b = indexer.getWork(ids[1]);
  if (!a || !b) return '';

  const edges = [
    ...indexer.getOutgoing(a.id).filter((edge) => edge.target === b.id),
    ...indexer.getIncoming(a.id).filter((edge) => edge.source === b.id),
  ];
  // The same words, note and citation should appear once, even when a
  // symmetric edge answers in both directions.
  const relations = [...new Set(edges.map((edge) => relationshipHtml(indexer, edge, a, b)))];
  const relationships = relations.length
    ? `<section class="card-part"><h3 class="smallcaps card-part-title">${relations.length === 1 ? 'Relationship' : 'Relationships'}</h3>${relations.join('')}</section>`
    : '';

  const family = ridge ? indexer.rangeOf(a.id)?.family : undefined;
  const sharedRange = family && family.id === indexer.rangeOf(b.id)?.family.id
    ? `<div class="card-kind smallcaps"><span class="card-kind-text">${escapeHtml(family.name)}</span></div>`
    : '';

  return `<div class="card-bar"><button type="button" class="chip" data-action="let-go">Let go</button></div>
<div class="card-body">
  <div class="card-title"><h2 class="card-name" id="${CARD_HEADING}" tabindex="-1">${ridge ? 'A ridge line' : 'Connection'}</h2></div>
  ${sharedRange}
  <section class="card-part"><h3 class="smallcaps card-part-title">Between</h3><ul class="rows">${endpointRow(indexer, a)}${endpointRow(indexer, b)}</ul></section>
  ${relationships}
</div>`;
}
