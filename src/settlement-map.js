/**
 * Settlement render (ho-07) — settlement blocks drawn in the frozen register.
 * Pure: a block list in, an SVG string out, no DOM. The register (visual-
 * register.html §2): solid ink blocks with a paper-stroke party-wall separator,
 * the street read as the void between walls (no road stroke), terracotta spent
 * once on the city's landmark and nowhere else.
 *
 * The register values are commitments, exposed as `opts` only so the renderer
 * is testable (the ho-06 Decision 4 posture). Recorded in
 * ho-process/hos/ho-07-town-placement.md.
 */

import { REGISTER } from './register.js';

/** @typedef {import('./settlements.js').Block} Block */

/** @param {number} n @returns {number} 2-decimal round, matching the spike's precision */
const round2 = (n) => Math.round(n * 100) / 100;

/** Frozen party-wall separator weight (design/visual-register.html §2) — a
 * stroke weight, not a color, so it stays local; colors come from src/register.js. */
const SEP = 0.4;

/** Outline weight of an OPEN block (ho-08.2) — a collected essay's building,
 * or the capital's landmark for a city it publishes: paper inside, ink line. */
const OPEN = 0.9;

/** REGISTER.ink (#2B2B2B) as RGB channels — the dark end of the building lerp. */
const INK_DARK = [0x2b, 0x2b, 0x2b];
/** The light end of the building lerp — a light warm grey, deliberately NOT a
 * register color; it exists only as the far pole of the `townInk` dial. */
const INK_LIGHT = [0xa8, 0xa2, 0x97];

/**
 * Settlement building fill: lerp from register ink to a light warm grey by the
 * page's `townInk` dial (ho-07.6). Clamped to [0, 1]; 0 is pure register ink.
 * @param {number} t building lightness 0 (ink) → 1 (light warm grey)
 * @returns {string} an `rgb(r,g,b)` fill value
 */
export function townInkColor(t) {
  const u = Math.max(0, Math.min(1, t));
  const c = INK_DARK.map((d, i) => Math.round(d + (INK_LIGHT[i] - d) * u));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/**
 * @typedef {{ ink?: string, paper?: string, terra?: string, sep?: number, open?: number, scale?: number }} SettlementMapOpts
 * `scale` is the building-size dial: each block scales about its own center,
 * so the town keeps its seat and street pattern while the buildings shrink.
 */

/**
 * Cream clearing for a settlement: each block rendered as a fat cream stroke
 * following the actual building outline — same mechanism as the label knockout
 * (paint-order / thick stroke) but applied to rects. Render BEFORE the ink
 * blocks so the clearing sits under the buildings.
 * @param {Block[]} blocks
 * @param {number} [pad] clearing half-width in px (default 16)
 * @param {string} [paper] clearing color (default register paper)
 * @param {number} [scale] building-size dial — scales each block about its own
 *   center (seats and spacing hold; only the buildings shrink or grow)
 * @returns {string} SVG fragment
 */
export function settlementClearingSvg(blocks, pad = 16, paper = REGISTER.paper, scale = 1) {
  if (blocks.length === 0) return '';
  const sw = round2(pad * 2);
  let svg = '';
  for (const b of blocks) {
    const w = b.w * scale;
    const h = b.h * scale;
    svg +=
      `<rect x="${round2(-w / 2)}" y="${round2(-h / 2)}" width="${round2(w)}" height="${round2(h)}" ` +
      `transform="translate(${round2(b.x)},${round2(b.y)}) rotate(${round2(b.a || 0)})" ` +
      `fill="${paper}" stroke="${paper}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  }
  return svg;
}

/**
 * Render one settlement's blocks as SVG `<rect>`s in settlement-local space.
 * The caller wraps this in a `<g transform="translate(seatX,seatY)">`, so the
 * blocks stay origin-relative here. Terracotta marks the city landmark; every
 * other block is ink. A block flagged `open` (ho-08.2) draws as an outline in
 * its own color over paper — resident essays solid, collected essays open.
 * An empty block list renders nothing.
 * @param {Block[]} blocks
 * @param {SettlementMapOpts} [opts]
 * @returns {string} SVG fragment
 */
export function settlementSvg(blocks, opts = {}) {
  const ink = opts.ink ?? REGISTER.ink;
  const paper = opts.paper ?? REGISTER.paper;
  const terra = opts.terra ?? REGISTER.terra;
  const sep = opts.sep ?? SEP;
  const scale = opts.scale ?? 1;
  const open = opts.open ?? OPEN;
  let svg = '';
  for (const b of blocks) {
    const color = b.terra ? terra : ink;
    // An open block is inset by half its line so it keeps a solid block's footprint.
    const w = Math.max(0, b.w * scale - (b.open ? open : 0));
    const h = Math.max(0, b.h * scale - (b.open ? open : 0));
    svg +=
      `<rect x="${round2(-w / 2)}" y="${round2(-h / 2)}" width="${round2(w)}" height="${round2(h)}" ` +
      `transform="translate(${round2(b.x)},${round2(b.y)}) rotate(${round2(b.a || 0)})" ` +
      (b.open
        ? `fill="${paper}" stroke="${color}" stroke-width="${open}"/>`
        : `fill="${color}" stroke="${paper}" stroke-width="${sep}"/>`);
  }
  return svg;
}
