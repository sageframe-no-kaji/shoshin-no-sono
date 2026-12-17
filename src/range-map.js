/**
 * Range map — the two marks that carry range membership at REAL map density
 * (the practitioner's ruling after session 10's emergent-only synthesis failed
 * against the crowded field):
 *
 *   rangeCrestSvg       the DRAWN ridge crest — session 10's variant B revived:
 *                       a fine ink line along each family's spine connectors,
 *                       weight/continuity graded by closeness (bold & ticked
 *                       massif → light shared-code → dashed suite tie), the
 *                       categorical mark that survives any ambient density.
 *                       The saddle field (src/ranges.js) stays underneath as
 *                       quiet support; the crest is what the eye reads.
 *   familyBeaconColors  the range-colored beacons — the one licensed color
 *                       signal. A family's beacons burn in its `color` when
 *                       the catalog carries one, else in a muted earth hue
 *                       assigned from the session-10 palette; a mix dial lerps
 *                       the whole channel back to the default amber.
 *
 * Pure: values in, SVG strings / color maps out. No DOM, no Indexer, no Gate.
 */

import { REGISTER } from './register.js';
import { tagEnds } from './label-map.js';
import { mulberry32, hashSeed } from './field.js';
import { BEACON_AMBER } from './beacon-map.js';

/**
 * The muted earth palette (session 10, variant B's hexes extended to ten in
 * the same register — never saturated UI color), and an eleventh since
 * ho-08.7: the modelled catalog has eleven ranges, and the eleventh
 * (Endeavors) wrapped round to Kanyō's umber gold, where the standing ruling
 * gives each range its own subtle colour. Assigned to families in catalog
 * order when `families[].color` is null; a real color pass writes values into
 * works.json and wins automatically.
 */
export const RANGE_HUES = Object.freeze([
  '#8A6D3B', // umber gold (Kanyō in the session)
  '#5F6E52', // moss
  '#6B6470', // slate violet
  '#9A6B4B', // sienna
  '#566A70', // storm blue
  '#7A5A6E', // heather
  '#77704F', // dry field
  '#5E7266', // cedar
  '#8A5F55', // clay
  '#6E6A58', // lichen
  '#5A607A', // dusk indigo (ho-08.7) — at least ΔE 10 from every hue above, in their lightness and chroma
]);

/** @param {string} hex @returns {[number, number, number]} */
const rgb = (hex) => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

/** Lerp two hex colors. @param {string} a @param {string} b @param {number} t */
const mixHex = (a, b, t) => {
  const ca = rgb(a);
  const cb = rgb(b);
  const c = ca.map((v, i) => Math.round(v + (cb[i] - v) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};

/**
 * Per-peak beacon colors for the range channel. Each family with members gets
 * its catalog `color`, else a stable palette hue by catalog position; `mix`
 * lerps from the default amber (0 — the channel off, every beacon amber) to
 * the full range hue (1). Rangeless peaks are absent from the map and fall
 * back to amber in the beacon renderer.
 * @param {import('./cartographer.js').CartographyRange[]} ranges
 * @param {number} mix 0..1 amber → range hue
 * @returns {Record<string, string>}
 */
export const familyBeaconColors = (ranges, mix) => {
  /** @type {Record<string, string>} */
  const colors = {};
  const t = Math.max(0, Math.min(1, mix));
  if (t <= 0) return colors;
  ranges.forEach((r, i) => {
    if (r.memberIds.length === 0) return;
    const hue = r.color ?? RANGE_HUES[i % RANGE_HUES.length];
    const c = t >= 1 ? hue : mixHex(BEACON_AMBER, hue, t);
    for (const id of r.memberIds) colors[id] = c;
  });
  return colors;
};

/**
 * @typedef {Object} CrestOpts
 * @property {number} weight Master stroke weight — 0 hides the layer.
 * @property {number} ticks Tick half-length in px — 0 draws no ticks.
 * @property {number} seed Layout seed; bows and tick sides are deterministic from it.
 * @property {boolean} [works] Name on each crest the two mountains it joins (ho-09).
 */

/**
 * The closeness ladder as drawn line grammar (session 10 variant B): how bold
 * the crest is, whether it carries ticks, and whether it is continuous.
 * @type {Record<import('./ranges.js').RangeConnector['grade'], { w: number, op: number, ticks: boolean, dash: string | null }>}
 */
export const CREST_GRADES = Object.freeze({
  bonded: { w: 1.3, op: 0.72, ticks: true, dash: null },
  sub: { w: 1.1, op: 0.62, ticks: true, dash: null },
  'shared-code': { w: 0.95, op: 0.6, ticks: false, dash: null },
  suite: { w: 0.7, op: 0.5, ticks: false, dash: '3.5 3' },
  kindred: { w: 0, op: 0, ticks: false, dash: null }, // scattered hills — no tie
});

/**
 * Draw the range crests. Each crest is a shallow quadratic from summit to
 * summit — the bow direction and magnitude are seeded from the pair, so the
 * line reads hand-surveyed rather than ruled — in the ladder's grammar, with
 * short downslope ticks on the ticked grades (the Lehmann gesture at crest
 * scale). Ink only, never color: the crest is structure, the beacon carries
 * the family's hue.
 * @param {import('./cartographer.js').CartographyCrest[]} crests
 * @param {CrestOpts} opts
 * @returns {string}
 */
export const rangeCrestSvg = (crests, opts) => {
  const W = opts.weight;
  if (W <= 0) return '';
  let out = '';
  for (const c of crests) {
    const g = CREST_GRADES[c.grade];
    if (!g || g.w <= 0) continue;
    const rng = mulberry32(hashSeed(`crest:${c.aId}|${c.bId}`, opts.seed));
    const dx = c.bx - c.ax;
    const dy = c.by - c.ay;
    const len = Math.hypot(dx, dy);
    if (len < 1) continue;
    // Perpendicular bow: ±6–10% of the gap, side seeded per pair.
    const side = rng() < 0.5 ? 1 : -1;
    const bow = side * len * (0.06 + rng() * 0.04);
    const nx = (-dy / len) * bow;
    const ny = (dx / len) * bow;
    const mx = (c.ax + c.bx) / 2 + nx;
    const my = (c.ay + c.by) / 2 + ny;
    const w = (g.w * W).toFixed(2);
    const before = out.length;
    const dash = g.dash ? ` stroke-dasharray="${g.dash}"` : '';
    out +=
      `<path d="M${c.ax.toFixed(1)} ${c.ay.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${c.bx.toFixed(1)} ${c.by.toFixed(1)}" ` +
      `fill="none" stroke="${REGISTER.ink}" stroke-width="${w}" opacity="${g.op}" stroke-linecap="round"${dash}/>`;
    if (g.ticks && opts.ticks > 0) {
      // Sample the quadratic away from the summits; ticks hang off the bow
      // side like hachures off a crest.
      const n = Math.max(2, Math.round(len / 9));
      for (let i = 1; i < n; i++) {
        const t = i / n;
        if (t < 0.18 || t > 0.82) continue;
        const omt = 1 - t;
        const px = omt * omt * c.ax + 2 * omt * t * mx + t * t * c.bx;
        const py = omt * omt * c.ay + 2 * omt * t * my + t * t * c.by;
        // Tangent of the quadratic at t → its normal carries the tick.
        const tx = 2 * omt * (mx - c.ax) + 2 * t * (c.bx - mx);
        const ty = 2 * omt * (my - c.ay) + 2 * t * (c.by - my);
        const tl = Math.hypot(tx, ty) || 1;
        const hx = (-ty / tl) * side * opts.ticks;
        const hy = (tx / tl) * side * opts.ticks;
        out +=
          `<line x1="${px.toFixed(1)}" y1="${py.toFixed(1)}" x2="${(px + hx).toFixed(1)}" y2="${(py + hy).toFixed(1)}" ` +
          `stroke="${REGISTER.ink}" stroke-width="${(0.45 * W).toFixed(2)}" opacity="${(g.op * 0.8).toFixed(2)}"/>`;
      }
    }
    if (opts.works) out = out.slice(0, before) + tagEnds(out.slice(before), `${c.aId}|${c.bId}`);
  }
  return out;
};
