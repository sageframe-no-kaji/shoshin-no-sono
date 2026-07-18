/**
 * Relief map — the pen-and-ink sketch DEM (practitioner-requested at the
 * range pass, re-landed denser + shaded the next day): the heightfield drawn
 * as an oblique PROFILE-LINE relief with analytic hillshading, the classical
 * physiographic-diagram form pushed toward an engraved shaded relief — every
 * terrain row a fine ink profile displaced by elevation, hidden lines removed
 * against a running horizon, and the light doing the modelling: a NW sun
 * shades each sample, the profile ink runs THIN on lit slopes and HEAVY in
 * shadow, and the darkest flanks carry short downslope hatch strokes. No
 * fills, no tints — line weight and hatch density are the shading pattern.
 *
 * Projection: oblique. Depth (the grid's y) compresses by `foreshorten` and
 * shears rightward by up to `shear` px at the far edge; elevation lifts the
 * line by `zScale` px per field unit. Hidden-line removal walks rows FRONT to
 * BACK keeping, per screen column, the highest screen-y drawn so far. Sea
 * rows (elevation 0) draw in a lighter water stroke.
 *
 * Pure: a Heightfield in, an SVG string + its viewBox size out. No DOM, no
 * Indexer, no Gate.
 */

import { REGISTER } from './register.js';

/** @typedef {import('./field.js').Heightfield} Heightfield */

/**
 * @typedef {Object} ReliefOpts
 * @property {number} [rowStep] Draw every Nth grid row (1 = the full grid).
 * @property {number} [zScale] Px of lift per field unit — the vertical exaggeration.
 * @property {number} [foreshorten] Depth compression (0..1) — how flat the view angle is.
 * @property {number} [shear] Rightward shift of the FAR edge in px — the oblique angle.
 * @property {number} [weight] Base profile stroke weight (the mid tone).
 * @property {number} [shade] Hillshade strength 0..1 — 0 is uniform line work,
 *   1 is full tonal separation plus shadow hatching.
 */

const RELIEF_DEFAULTS = {
  rowStep: 1,
  zScale: 14,
  foreshorten: 0.62,
  shear: 90,
  weight: 0.4,
  shade: 0.7,
};

/** Elevation below this is sea for styling purposes (the datum is exact 0). */
const SEA_EPS = 1e-6;
/** A farther point must clear the horizon by this much to draw — kills z-fighting. */
const CLEAR_EPS = 0.35;

/** The NW sun of a standard hillshade, normalized (x right, y down-page, z up). */
const LIGHT = { x: -0.53, y: -0.53, z: 0.66 };
/** Slope→normal scaling for the shade term — by feel against the register. */
const SHADE_SLOPE = 6;

/** Tone buckets: [minShade, weightFactor, opacity]. Order lit → shadow. */
const TONES = /** @type {const} */ ([
  [0.62, 0.7, 0.5], // lit — thin, faint
  [0.4, 1.0, 0.72], // mid
  [-Infinity, 1.55, 0.88], // shadow — heavy
]);
/** Below this shade the flank also hatches. */
const HATCH_BELOW = 0.34;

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
  const topPad = hf.max * o.zScale + 8;
  const width = hf.width + o.shear;
  const height = topPad + hf.height * o.foreshorten + 10;
  const rowGap = cell * o.foreshorten * o.rowStep; // face height between profiles

  const at = (/** @type {number} */ i, /** @type {number} */ j) =>
    hf.field[Math.max(0, Math.min(rows - 1, j)) * cols + Math.max(0, Math.min(cols - 1, i))];

  /**
   * Hillshade at a grid sample: central-difference normal against the NW sun,
   * clamped to [0, 1]. 1 = fully lit, 0 = deepest shadow.
   * @param {number} i @param {number} j
   */
  const shadeAt = (i, j) => {
    const gx = ((at(i + 1, j) - at(i - 1, j)) / (2 * cell)) * SHADE_SLOPE;
    const gy = ((at(i, j + 1) - at(i, j - 1)) / (2 * cell)) * SHADE_SLOPE;
    const inv = 1 / Math.hypot(gx, gy, 1);
    const dot = (-gx * inv) * LIGHT.x + (-gy * inv) * LIGHT.y + inv * LIGHT.z;
    return Math.max(0, Math.min(1, dot));
  };

  /** Tone bucket for a shade value — everything is mid with the dial at 0. @param {number} s */
  const toneOf = (s) => {
    if (o.shade <= 0) return 1;
    for (let t = 0; t < TONES.length; t++) if (s >= TONES[t][0]) return t;
    /* v8 ignore next */
    return TONES.length - 1;
  };

  const horizon = new Float64Array(Math.ceil(width) + 2).fill(Infinity);
  /** @type {string[][]} land path fragments per tone bucket */
  const land = TONES.map(() => []);
  /** @type {string[]} */
  const sea = [];
  /** @type {string[]} the shadow-flank hatch strokes */
  const hatch = [];

  const rowIndices = [];
  for (let j = rows - 1; j >= 0; j -= o.rowStep) rowIndices.push(j);

  for (const j of rowIndices) {
    const depth = (rows - 1 - j) / Math.max(1, rows - 1); // 0 front → 1 back
    const baseY = topPad + j * cell * o.foreshorten;
    const xShift = depth * o.shear;
    /** @type {{ x: number, y: number, key: number, on: boolean, s: number }[]} */
    const pts = [];
    for (let i = 0; i < cols; i++) {
      const h = hf.field[j * cols + i];
      const x = i * cell + xShift;
      const y = baseY - h * o.zScale;
      const col = Math.round(x);
      const on = y < horizon[col] - CLEAR_EPS;
      if (y < horizon[col]) horizon[col] = y;
      const isSea = h <= SEA_EPS;
      const s = isSea ? 1 : shadeAt(i, j);
      // run key: -1 = sea, else the tone bucket
      pts.push({ x, y, key: isSea ? -1 : toneOf(s), on, s });
    }
    // Emit visible runs, split at sea/tone transitions (the shared point
    // repeats so the line stays continuous), and hatch the darkest flanks.
    let run = '';
    let runKey = 0;
    let count = 0;
    const flush = () => {
      if (count >= 2) (runKey === -1 ? sea : land[runKey]).push(run);
      run = '';
      count = 0;
    };
    for (const p of pts) {
      if (!p.on) {
        flush();
        continue;
      }
      if (count > 0 && p.key !== runKey) {
        run += `L${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
        count += 1;
        flush();
      }
      if (count === 0) {
        run = `M${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
        runKey = p.key;
        count = 1;
      } else {
        run += `L${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
        count += 1;
      }
      // The engraved shadow hatch: a short downslope stroke into the face
      // below the line, length by darkness, on alternating samples so the
      // flank reads as hatching rather than fill.
      if (o.shade > 0 && p.key >= 0 && p.s < HATCH_BELOW && Math.round(p.x) % 2 === 0) {
        const len = Math.min(rowGap * 1.15, (1 + 3.5 * (HATCH_BELOW - p.s)) * o.shade * 2.2);
        hatch.push(`M${p.x.toFixed(1)} ${p.y.toFixed(1)}L${(p.x + 0.6).toFixed(1)} ${(p.y + len).toFixed(1)}`);
      }
    }
    flush();
  }

  let svg = `<rect x="0" y="0" width="${width.toFixed(0)}" height="${height.toFixed(0)}" fill="${REGISTER.paper}"/>`;
  if (sea.length > 0) {
    svg += `<path d="${sea.join('')}" fill="none" stroke="${REGISTER.waterInk}" stroke-width="${(o.weight * 0.7).toFixed(2)}" opacity="0.4" stroke-linecap="round"/>`;
  }
  if (hatch.length > 0) {
    svg += `<path d="${hatch.join('')}" fill="none" stroke="${REGISTER.ink}" stroke-width="${(o.weight * 0.75).toFixed(2)}" opacity="${(0.5 * o.shade + 0.2).toFixed(2)}" stroke-linecap="round"/>`;
  }
  for (let t = 0; t < TONES.length; t++) {
    if (land[t].length === 0) continue;
    // The dial lerps each tone's weight/opacity back toward the uniform mid.
    const wf = 1 + (TONES[t][1] - 1) * o.shade;
    const op = 0.72 + (TONES[t][2] - 0.72) * o.shade;
    svg += `<path d="${land[t].join('')}" fill="none" stroke="${REGISTER.ink}" stroke-width="${(o.weight * wf).toFixed(2)}" opacity="${op.toFixed(2)}" stroke-linecap="round"/>`;
  }
  return { svg, width, height };
}
