import { keySwatch } from './key-map.js';
import { riversSvg } from './river-map.js';
import { rangeCrestSvg } from './range-map.js';
import { escapeHtml } from './filters.js';

/** @typedef {{ ho: string, title: string, description: string, href: string, created: string, status: string }} TimelineRow */

/** @param {TimelineRow[]} rows */
export function timelineHtml(rows) {
  return rows.map(row => {
    const description = row.description === row.title ? '' : ` title="${escapeHtml(row.description)}"`;
    const status = ['complete', 'done'].includes(row.status) ? '' : ` (${escapeHtml(row.status)})`;
    const date = escapeHtml(row.created);
    return `<li><time datetime="${date}">${date}</time> <span><a href="${escapeHtml(row.href)}"${description}>Ho ${escapeHtml(row.ho)} · ${escapeHtml(row.title)}</a>${status}</span></li>`;
  }).join('\n');
}

/** @param {string} viewBox @param {string} drawing */
function sampleSvg(viewBox, drawing) {
  return `<svg viewBox="${viewBox}" aria-hidden="true" focusable="false">${drawing}</svg>`;
}

/** Four samples share the face key's marks. The island is a window onto
 * the sheet drawn at the foot of the page, so it keeps its actual coast.
 * @param {Pick<import('./archipelago.js').Island, 'x'|'y'|'reach'> | undefined} island */
export function markSamples(island) {
  const seed = 61;
  const box = '-12 -8 24 16';
  const key = (/** @type {string} */ kind) => sampleSvg(box, keySwatch(kind, 0, 0, seed));
  /** @type {import('./cartographer.js').CartographyCrest} */
  const crest = { aId: 'a', bId: 'b', ax: 4, ay: 19, bx: 42, by: 9, grade: 'bonded' };
  // The river layer samples every fourth cell before smoothing the route.
  const river = { pts: [5, 5, 7, 9, 11, 13, 13, 11, 9, 9, 11, 13, 15, 17, 19, 19, 19, 19, 21, 23, 25]
    .map((y, i) => ({ x: 3 + 2 * i, y })) };
  return {
    peak: key('peak'),
    town: key('town'),
    range: sampleSvg('0 0 46 30', rangeCrestSvg([crest], { weight: 1.6, ticks: 3, seed })),
    trail: key('trail'),
    road: key('road'),
    river: sampleSvg('0 0 46 30', riversSvg([river])),
    island: island ? sampleSvg(`${island.x - island.reach} ${island.y - island.reach} ${2 * island.reach} ${2 * island.reach}`, '<use href="#plate-terrain"/>') : '',
  };
}
