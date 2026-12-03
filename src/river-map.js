/**
 * River map (ho-08.1) — the mark for a river: a single tapering line in the
 * fresh-water blue, thin at the spring and heavier at the mouth, over a cream casing
 * that clears the hachure ground (session 11, panel A).
 *
 * Pure: routed rivers in (src/hydrology.js), an SVG string out. No DOM, no
 * Indexer, no Gate, no URL. The routed path is a chain of grid cells; the
 * mark smooths it into a drawn curve. The notch in the field is wider than
 * the smoothing moves the line, so the drawn river stays in its valley.
 */

import { REGISTER } from './register.js';

/** @typedef {{ x: number, y: number }} Point */

/**
 * @typedef {Object} RiverMarkOpts
 * @property {number} [ink] Master ink strength 0–1 (the `rivers` dial; 0 hides).
 * @property {number} [springWeight] Stroke width at the spring (default 0.5).
 * @property {number} [mouthWeight] Stroke width at the mouth (default 1.6).
 * @property {number} [clear] Cream casing beyond the stroke, per side (default 1.2).
 */

/** How many constant-width pieces a river's taper is drawn in. */
const TAPER_STEPS = 14;

/** Every Nth routed cell is kept before smoothing (plus both ends). */
const STRIDE = 4;

/**
 * Turn the routed cell path into a drawn curve. The route steps in the
 * grid's eight directions, so on a smooth slope it is a run of ruled
 * segments with kinks between them; keeping every fourth cell and then
 * cutting corners (Chaikin, endpoints held) draws the bearing those steps
 * approximate. The line moves about a cell off the route at most — inside
 * the notch.
 * @param {Point[]} pts @param {number} [passes]
 * @returns {Point[]}
 */
export function smoothRiver(pts, passes = 3) {
  let out = pts.filter((_p, i) => i % STRIDE === 0 || i === pts.length - 1);
  for (let p = 0; p < passes && out.length > 2; p++) {
    /** @type {Point[]} */
    const next = [out[0]];
    for (let i = 0; i < out.length - 1; i++) {
      const a = out[i];
      const b = out[i + 1];
      next.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
      next.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
    }
    next.push(out[out.length - 1]);
    out = next;
  }
  return out;
}

/** @param {Point[]} pts @returns {string} */
function pathD(pts) {
  let d = `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) d += `L${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`;
  return d;
}

/**
 * The rivers layer: every casing first, then every tapered line, so one
 * river's casing never cuts another's ink where they meet.
 * @param {{ pts: Point[] }[]} rivers
 * @param {RiverMarkOpts} [opts]
 * @returns {string}
 */
export function riversSvg(rivers, opts = {}) {
  const ink = Math.max(0, Math.min(1, opts.ink ?? 1));
  const w0 = opts.springWeight ?? 0.5;
  const w1 = opts.mouthWeight ?? 1.6;
  const clear = opts.clear ?? 1.2;
  if (ink <= 0) return '';
  const lines = rivers.filter((r) => r.pts.length >= 2).map((r) => smoothRiver(r.pts));
  if (lines.length === 0) return '';
  let casing = '';
  let marks = '';
  for (const pts of lines) {
    casing +=
      `<path d="${pathD(pts)}" fill="none" stroke="${REGISTER.paper}" ` +
      `stroke-width="${(w1 + 2 * clear).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    const steps = Math.min(TAPER_STEPS, pts.length - 1);
    for (let s = 0; s < steps; s++) {
      const a = Math.floor((s * (pts.length - 1)) / steps);
      const b = Math.floor(((s + 1) * (pts.length - 1)) / steps);
      const t = (s + 0.5) / steps;
      const w = w0 + (w1 - w0) * Math.pow(t, 0.85);
      marks +=
        `<path d="${pathD(pts.slice(a, b + 1))}" fill="none" stroke="${REGISTER.freshWater}" ` +
        `stroke-width="${w.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
  }
  return `<g class="rivers" opacity="${ink.toFixed(2)}">${casing}${marks}</g>`;
}
