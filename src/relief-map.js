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
import { mulberry32 } from './field.js';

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

/* ── The ridge style (2026-07-18) ─────────────────────────────────────────────
 *
 * The second relief form: the hand-drawn-atlas mountain, ridge crests with
 * fall-line strokes running downhill off them — the physiographic sketch and
 * the fantasy-map massif, not the profile-line joy plot. Same oblique
 * projection and the same running-horizon hidden-line removal as reliefSvg;
 * what changes is the mark. A crest is a north-south local maximum chained
 * along x into a drawn ridgeline; from each crest short strokes walk the
 * gradient downhill on both flanks, and the SHADING is carried by those
 * strokes — dense, long, heavy on the SE (shadow) flank, sparse, short, faint
 * on the NW (lit) flank against the same NW sun. No fills: stroke density and
 * weight are the tone, exactly as in the profile style.
 */

/** Ridge tunables shared with RELIEF_DEFAULTS carry the same values; seed drives
 * the stroke jitter (mulberry32 — reproducible, never Math.random). */
const RIDGE_DEFAULTS = {
  zScale: 14,
  foreshorten: 0.62,
  shear: 90,
  weight: 0.4,
  shade: 0.7,
  seed: 1,
};

/** Crest extraction, all relative to the field max so the look holds across
 * scales: a crest sample must clear its N/S neighbors by MELT and sit above
 * MIN_ELEV; a chain hops at most JUMP rows column-to-column with elevations
 * within CLOSE, and must run at least MIN_CHAIN samples to draw. */
const CREST_MIN_ELEV = 0.08; // × max — below this is foothill, not ridge
const CREST_MELT = 0.001; // × max — how much a crest must top its N/S neighbors
//   (tiny: smooth massifs top their neighbors only slightly; minElev, not melt,
//   keeps the low crenellated foothills out — melt only breaks flat-ground ties)
const CREST_CLOSE = 0.16; // × max — column-to-column elevation continuity
const CREST_JUMP = 2; // rows a chain may wander per column
const CREST_MIN_CHAIN = 4; // samples — shorter chains are noise, dropped
/** Crest silhouette weight (× base) and its slight drawn wobble in px. */
const CREST_WF = 1.5;
const CREST_WOBBLE = 0.5;

/** Fall-line walk: launch a walker off each crest sample by FLANK_OFFSET rows
 * to each flank, then descend STEP grid units per step for a seeded count of
 * steps, wobbling by WOBBLE px. Density and length ride the flank darkness. */
const FALL_FLANK_OFFSET = 0.7;
const FALL_STEP = 1.0;
const FALL_STEPS_MIN = 3;
const FALL_STEPS_MAX = 9;
const FALL_WOBBLE = 0.35;
/** The lit flank keeps this floor of its samples even at full chiaroscuro, so
 * the NW side reads as sparse strokes rather than empty paper. */
const FALL_LIT_FLOOR = 0.15;
/** Shade below this routes a stroke to the shadow bucket; at/above, the lit. */
const FALL_SHADOW_CUT = 0.5;
/** Fall bucket weights (× base) and opacities: shadow heavy, lit faint, and
 * the symmetric mid used when the shade dial is at 0. */
const FALL_SHADOW_WF = 1.2;
const FALL_LIT_WF = 0.5;
const FALL_MID_WF = 1.0;
const FALL_SHADOW_OP = 0.85;
const FALL_LIT_OP = 0.4;
const FALL_MID_OP = 0.6;

/** Rule a waterline every Nth grid row across the calm sea. */
const SEA_ROW_STEP = 4;

/**
 * @typedef {Object} RidgeOpts
 * @property {number} [zScale] Px of lift per field unit — the vertical exaggeration.
 * @property {number} [foreshorten] Depth compression (0..1) — how flat the view angle is.
 * @property {number} [shear] Rightward shift of the FAR edge in px — the oblique angle.
 * @property {number} [weight] Base stroke weight (the fall-line mid tone).
 * @property {number} [shade] Chiaroscuro strength 0..1 — 0 is symmetric minimal
 *   strokes, 1 is dense/heavy shadow flank against sparse/faint lit flank.
 * @property {number} [seed] Seed for the deterministic stroke jitter.
 */

/**
 * Draw the ridge-style relief.
 * @param {Heightfield} hf
 * @param {RidgeOpts} [opts]
 * @returns {Relief}
 */
export function reliefRidgesSvg(hf, opts) {
  const o = { ...RIDGE_DEFAULTS, ...opts };
  const { cols, rows, cell } = hf;
  const topPad = hf.max * o.zScale + 8;
  const width = hf.width + o.shear;
  const height = topPad + hf.height * o.foreshorten + 10;
  const rnd = mulberry32(o.seed >>> 0);

  const at = (/** @type {number} */ i, /** @type {number} */ j) =>
    hf.field[Math.max(0, Math.min(rows - 1, j)) * cols + Math.max(0, Math.min(cols - 1, i))];

  /** Bilinear height at a continuous grid coordinate — the fall walk needs it
   * between samples. @param {number} fi @param {number} fj */
  const sampleH = (fi, fj) => {
    const i0 = Math.floor(fi);
    const j0 = Math.floor(fj);
    const tx = fi - i0;
    const ty = fj - j0;
    const a = at(i0, j0);
    const b = at(i0 + 1, j0);
    const c = at(i0, j0 + 1);
    const d = at(i0 + 1, j0 + 1);
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  };

  /**
   * Hillshade at a continuous sample against the NW sun — the same analytic
   * shade reliefSvg uses, so the two styles model the light identically.
   * @param {number} fi @param {number} fj
   */
  const shadeAt = (fi, fj) => {
    const gx = ((sampleH(fi + 1, fj) - sampleH(fi - 1, fj)) / (2 * cell)) * SHADE_SLOPE;
    const gy = ((sampleH(fi, fj + 1) - sampleH(fi, fj - 1)) / (2 * cell)) * SHADE_SLOPE;
    const inv = 1 / Math.hypot(gx, gy, 1);
    const dot = -gx * inv * LIGHT.x + -gy * inv * LIGHT.y + inv * LIGHT.z;
    return Math.max(0, Math.min(1, dot));
  };

  /** Project a continuous (fi, fj, h) to screen — the shared oblique math. @param {number} fi @param {number} fj @param {number} h */
  const project = (fi, fj, h) => {
    const depth = fj >= rows - 1 ? 0 : (rows - 1 - fj) / Math.max(1, rows - 1);
    const baseY = topPad + fj * cell * o.foreshorten;
    return { x: fi * cell + depth * o.shear, y: baseY - h * o.zScale, fj };
  };

  // The running horizon, snapshot per row (ho-08 hidden-line, ridge form): a
  // point at grid row j is occluded by any NEARER terrain (rows > j) that
  // projects higher in its screen column. reliefSvg carries one evolving
  // horizon because it draws whole rows front-to-back; ridge marks land at
  // arbitrary rows, so we snapshot the horizon BEFORE folding each row in and
  // test a mark against the snapshot for its own row.
  const spanW = Math.ceil(width) + 2;
  /** @type {Float64Array[]} horizonAt[j] = min screen-y over rows nearer than j */
  const horizonAt = new Array(rows);
  const running = new Float64Array(spanW).fill(Infinity);
  /**
   * Rasterize a projected profile segment into the running horizon — every
   * integer column the segment spans takes the interpolated screen-y (min).
   * A terrain row is a CONTINUOUS silhouette, so its horizon must fill the gaps
   * between grid samples; otherwise a stroke that wanders to a fractional
   * column between samples slips through an unfilled slot and never occludes.
   * @param {{x: number, y: number}} a @param {{x: number, y: number}} b
   */
  const raster = (a, b) => {
    let x0 = a.x;
    let y0 = a.y;
    let x1 = b.x;
    let y1 = b.y;
    // Terrain rows always run left→right, but raster is a general segment helper
    // — the swap keeps it correct if ever fed a reversed pair.
    /* v8 ignore start */
    if (x1 < x0) {
      [x0, x1] = [x1, x0];
      [y0, y1] = [y1, y0];
    } /* v8 ignore stop */
    const c0 = Math.max(0, Math.round(x0));
    const c1 = Math.min(spanW - 1, Math.round(x1));
    const dx = x1 - x0;
    for (let c = c0; c <= c1; c++) {
      const y = dx > 1e-9 ? y0 + ((y1 - y0) * (c - x0)) / dx : Math.min(y0, y1);
      if (y < running[c]) running[c] = y;
    }
  };
  for (let j = rows - 1; j >= 0; j--) {
    horizonAt[j] = running.slice();
    let prev = project(0, j, hf.field[j * cols]);
    for (let i = 1; i < cols; i++) {
      const p = project(i, j, hf.field[j * cols + i]);
      raster(prev, p);
      prev = p;
    }
  }

  /** Is a projected point visible — clear of the horizon of everything nearer? @param {{x: number, y: number, fj: number}} p */
  const visible = (p) => {
    const col = Math.round(p.x);
    /* v8 ignore next */
    if (col < 0 || col >= spanW) return true;
    const jr = Math.max(0, Math.min(rows - 1, Math.floor(p.fj)));
    return p.y < horizonAt[jr][col] - CLEAR_EPS;
  };

  /**
   * Emit a projected polyline into a bucket, split wherever the horizon hides
   * it — a stroke never draws through nearer terrain.
   * @param {{x: number, y: number, fj: number}[]} pts @param {string[]} bucket
   */
  const emitPoly = (pts, bucket) => {
    let run = '';
    let count = 0;
    const flush = () => {
      if (count >= 2) bucket.push(run);
      run = '';
      count = 0;
    };
    for (const p of pts) {
      if (!visible(p)) {
        flush();
        continue;
      }
      run += `${count === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
      count += 1;
    }
    flush();
  };

  const max = hf.max;
  /** @type {string[]} */
  const crest = [];
  /** @type {string[]} */
  const fallShadow = [];
  /** @type {string[]} */
  const fallLit = [];
  /** @type {string[]} */
  const fallMid = [];
  /** @type {string[]} */
  const sea = [];

  // ── Sea: sparse ruled waterlines, so the land rises out of calm water ──────
  for (let j = 0; j < rows; j += SEA_ROW_STEP) {
    /** @type {{x: number, y: number, fj: number}[]} */
    let waterRun = [];
    const flushWater = () => {
      if (waterRun.length >= 2) emitPoly(waterRun, sea);
      waterRun = [];
    };
    for (let i = 0; i < cols; i++) {
      if (hf.field[j * cols + i] <= SEA_EPS) waterRun.push(project(i, j, 0));
      else flushWater();
    }
    flushWater();
  }

  // ── Crests + fall lines: only where there is terrain to model ──────────────
  if (max > 0) {
    const minElev = CREST_MIN_ELEV * max;
    const melt = CREST_MELT * max;
    const close = CREST_CLOSE * max;
    // Crest samples per column (a column may host several ridge crossings).
    /** @type {number[][]} */
    const crestCols = [];
    for (let i = 0; i < cols; i++) {
      /** @type {number[]} */
      const js = [];
      for (let j = 1; j < rows - 1; j++) {
        const h = at(i, j);
        if (h <= minElev) continue;
        if (h > at(i, j - 1) + melt && h > at(i, j + 1) + melt) js.push(j);
      }
      crestCols.push(js);
    }

    // Chain crest samples left→right into ridgelines: from each unused sample,
    // hop to the nearest in-continuity crest in the next column until none fits.
    /** @type {Set<number>} */
    const used = new Set();
    /** @type {{ i: number, j: number }[][]} */
    const chains = [];
    for (let i = 0; i < cols; i++) {
      for (const j0 of crestCols[i]) {
        if (used.has(i * rows + j0)) continue;
        /** @type {{ i: number, j: number }[]} */
        const chain = [];
        let ci = i;
        let cj = j0;
        for (;;) {
          const key = ci * rows + cj;
          if (used.has(key)) break;
          used.add(key);
          chain.push({ i: ci, j: cj });
          const next = crestCols[ci + 1];
          if (!next) break;
          let best = -1;
          let bestDj = Infinity;
          for (const nj of next) {
            if (used.has((ci + 1) * rows + nj)) continue;
            const dj = Math.abs(nj - cj);
            if (dj > CREST_JUMP || dj >= bestDj) continue;
            if (Math.abs(at(ci + 1, nj) - at(ci, cj)) > close) continue;
            bestDj = dj;
            best = nj;
          }
          if (best < 0) break;
          ci += 1;
          cj = best;
        }
        if (chain.length >= CREST_MIN_CHAIN) chains.push(chain);
      }
    }

    for (const chain of chains) {
      // The drawn crest: the chain projected with a fine seeded wobble so it
      // reads as a pen line, not a plotted one.
      /** @type {{x: number, y: number, fj: number}[]} */
      const crestPts = [];
      for (const { i, j } of chain) {
        const p = project(i, j, at(i, j));
        p.y += (rnd() - 0.5) * CREST_WOBBLE;
        crestPts.push(p);
      }
      emitPoly(crestPts, crest);

      // Fall lines off both flanks of each crest sample. The south (SE) flank
      // faces away from the NW sun into shadow — kept dense, long, heavy; the
      // north (NW) flank is lit — kept sparse, short, faint. That asymmetry IS
      // the shading, and the shade dial scales it (0 = symmetric minimal).
      for (const { i, j } of chain) {
        for (const dir of /** @type {const} */ ([1, -1])) {
          let fi = i;
          let fj = j + FALL_FLANK_OFFSET * dir;
          const s = shadeAt(fi, fj);
          const darkness = 1 - s;
          const keep =
            o.shade <= 0 ? 0.5 : (1 - o.shade) * 0.5 + o.shade * (FALL_LIT_FLOOR + (1 - FALL_LIT_FLOOR) * darkness);
          if (rnd() >= keep) continue;
          const lengthFrac = o.shade <= 0 ? 0.5 : (1 - o.shade) * 0.5 + o.shade * darkness;
          const steps = FALL_STEPS_MIN + Math.round((FALL_STEPS_MAX - FALL_STEPS_MIN) * lengthFrac);
          /** @type {{x: number, y: number, fj: number}[]} */
          const walk = [project(fi, fj, sampleH(fi, fj))];
          for (let s2 = 0; s2 < steps; s2++) {
            const gx = sampleH(fi + 0.5, fj) - sampleH(fi - 0.5, fj);
            const gy = sampleH(fi, fj + 0.5) - sampleH(fi, fj - 0.5);
            let ux = -gx;
            let uy = -gy;
            const mag = Math.hypot(ux, uy);
            // A walker launched off the crest is always on a slope; this guards
            // the rare dead-flat shoulder, pushing on downhill along the flank.
            /* v8 ignore start */
            if (mag < 1e-6) {
              ux = 0;
              uy = dir;
            } /* v8 ignore stop */ else {
              ux /= mag;
              uy /= mag;
            }
            const wob = (rnd() - 0.5) * FALL_WOBBLE;
            fi += ux * FALL_STEP - uy * wob;
            fj += uy * FALL_STEP + ux * wob;
            const h = sampleH(fi, fj);
            if (h <= SEA_EPS || fi < 0 || fi > cols - 1 || fj < 0 || fj > rows - 1) break;
            walk.push(project(fi, fj, h));
          }
          const bucket = o.shade <= 0 ? fallMid : darkness >= 1 - FALL_SHADOW_CUT ? fallShadow : fallLit;
          emitPoly(walk, bucket);
        }
      }
    }
  }

  let svg = `<rect x="0" y="0" width="${width.toFixed(0)}" height="${height.toFixed(0)}" fill="${REGISTER.paper}"/>`;
  if (sea.length > 0) {
    svg += `<path d="${sea.join('')}" fill="none" stroke="${REGISTER.waterInk}" stroke-width="${(o.weight * 0.7).toFixed(2)}" opacity="0.4" stroke-linecap="round"/>`;
  }
  // Fall strokes paint light → dark so the shadow flank sits on top; the shade
  // dial lerps each bucket's weight/opacity back toward the uniform mid.
  /** @type {[string[], number, number][]} */
  const fallBuckets = [
    [fallLit, FALL_LIT_WF, FALL_LIT_OP],
    [fallMid, FALL_MID_WF, FALL_MID_OP],
    [fallShadow, FALL_SHADOW_WF, FALL_SHADOW_OP],
  ];
  for (const [buf, wfBase, opBase] of fallBuckets) {
    if (buf.length === 0) continue;
    const wf = 1 + (wfBase - 1) * o.shade;
    const op = FALL_MID_OP + (opBase - FALL_MID_OP) * o.shade;
    svg += `<path d="${buf.join('')}" fill="none" stroke="${REGISTER.ink}" stroke-width="${(o.weight * wf).toFixed(2)}" opacity="${op.toFixed(2)}" stroke-linecap="round"/>`;
  }
  if (crest.length > 0) {
    svg += `<path d="${crest.join('')}" fill="none" stroke="${REGISTER.ink}" stroke-width="${(o.weight * CREST_WF).toFixed(2)}" opacity="0.9" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  return { svg, width, height };
}
