/**
 * Relief map — the pen-and-ink sketch DEM (practitioner-requested at the
 * range pass): the heightfield drawn as an oblique PROFILE-LINE relief, the
 * classical physiographic-diagram form — every Nth terrain row a fine ink
 * profile displaced by elevation, hidden lines removed against a running
 * horizon, no shading, no fill. Pure line work in the register.
 *
 * Projection: oblique. Depth (the grid's y) compresses by `foreshorten` and
 * shears rightward by up to `shear` px at the far edge; elevation lifts the
 * line by `zScale` px per field unit. Hidden-line removal walks rows FRONT to
 * BACK keeping, per screen column, the highest screen-y drawn so far — a
 * farther point draws only where it clears everything nearer (the Tanaka /
 * joy-plot horizon). Sea rows (elevation 0) draw in a lighter water stroke,
 * so the flat sea reads as calm ruled water around the landform.
 *
 * Pure: a Heightfield in, an SVG string + its viewBox size out. No DOM, no
 * Indexer, no Gate.
 */

import { REGISTER } from './register.js';

/** @typedef {import('./field.js').Heightfield} Heightfield */

/**
 * @typedef {Object} ReliefOpts
 * @property {number} [rowStep] Draw every Nth grid row (smaller = denser engraving).
 * @property {number} [zScale] Px of lift per field unit — the vertical exaggeration.
 * @property {number} [foreshorten] Depth compression (0..1) — how flat the view angle is.
 * @property {number} [shear] Rightward shift of the FAR edge in px — the oblique angle.
 * @property {number} [weight] Land profile stroke weight.
 */

const RELIEF_DEFAULTS = {
  rowStep: 3,
  zScale: 14,
  foreshorten: 0.62,
  shear: 90,
  weight: 0.55,
};

/** Elevation below this is sea for styling purposes (the datum is exact 0). */
const SEA_EPS = 1e-6;
/** A farther point must clear the horizon by this much to draw — kills z-fighting. */
const CLEAR_EPS = 0.35;

/**
 * @typedef {Object} Relief
 * @property {string} svg the drawn profiles (no outer <svg> element)
 * @property {number} width viewBox width
 * @property {number} height viewBox height
 */

/**
 * Draw the relief.
 * @param {Heightfield} hf
 * @param {ReliefOpts} [opts]
 * @returns {Relief}
 */
export function reliefSvg(hf, opts) {
  const o = { ...RELIEF_DEFAULTS, ...opts };
  const { cols, rows, cell } = hf;
  const topPad = hf.max * o.zScale + 8; // room for the tallest lifted line
  const width = hf.width + o.shear;
  const height = topPad + hf.height * o.foreshorten + 10;

  // Per-screen-column horizon: the highest (smallest) screen y drawn by any
  // NEARER row. Farther rows draw only above it.
  const horizon = new Float64Array(Math.ceil(width) + 2).fill(Infinity);

  /** @type {string[]} land path fragments */
  const land = [];
  /** @type {string[]} sea path fragments */
  const sea = [];

  // Front (largest j) to back — nearer profiles claim the horizon first.
  const rowIndices = [];
  for (let j = rows - 1; j >= 0; j -= o.rowStep) rowIndices.push(j);

  for (const j of rowIndices) {
    const depth = (rows - 1 - j) / Math.max(1, rows - 1); // 0 front → 1 back
    const baseY = topPad + j * cell * o.foreshorten;
    const xShift = depth * o.shear;
    /** @type {{ x: number, y: number, sea: boolean, on: boolean }[]} */
    const pts = [];
    for (let i = 0; i < cols; i++) {
      const h = hf.field[j * cols + i];
      const x = i * cell + xShift;
      const y = baseY - h * o.zScale;
      const col = Math.round(x);
      const on = y < horizon[col] - CLEAR_EPS;
      if (y < horizon[col]) horizon[col] = y;
      pts.push({ x, y, sea: h <= SEA_EPS, on });
    }
    // Emit visible runs, split at land/sea transitions so the two strokes
    // can differ. A run needs two points to draw.
    let run = '';
    let runSea = true;
    let count = 0;
    const flush = () => {
      if (count >= 2) (runSea ? sea : land).push(run);
      run = '';
      count = 0;
    };
    for (const p of pts) {
      if (!p.on) {
        flush();
        continue;
      }
      if (count > 0 && p.sea !== runSea) {
        // close the previous run on this point so the line stays continuous
        run += `L${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
        count += 1;
        flush();
      }
      if (count === 0) {
        run = `M${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
        runSea = p.sea;
        count = 1;
      } else {
        run += `L${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
        count += 1;
      }
    }
    flush();
  }

  let svg = `<rect x="0" y="0" width="${width.toFixed(0)}" height="${height.toFixed(0)}" fill="${REGISTER.paper}"/>`;
  if (sea.length > 0) {
    svg += `<path d="${sea.join('')}" fill="none" stroke="${REGISTER.waterInk}" stroke-width="${(o.weight * 0.7).toFixed(2)}" opacity="0.4" stroke-linecap="round"/>`;
  }
  if (land.length > 0) {
    svg += `<path d="${land.join('')}" fill="none" stroke="${REGISTER.ink}" stroke-width="${o.weight.toFixed(2)}" opacity="0.78" stroke-linecap="round"/>`;
  }
  return { svg, width, height };
}
