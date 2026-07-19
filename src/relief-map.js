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
import { mulberry32, hashSeed } from './field.js';
import { townInkColor } from './settlement-map.js';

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

/* ── The pencil relief (2026-07-18, session 12) ──────────────────────────────
 *
 * The relief's rendered form — the session-12 design winner, replacing the
 * rejected first ridge attempt (crest + sparse fall strokes: outline on empty
 * paper, no tonal mass). Tone is drawn, not filled: seeded PENCIL HACHURE —
 * short fall-line strokes walking the gradient downhill, laid dense and dark
 * on the shadow flanks and thinning to bare paper on the lit faces and the
 * snow-bleached summits. A cream-cased drawn coastline rings the land; the
 * sea carries the committed engraved register (crest bands parallel to shore
 * with feather combs) foreshortened into the oblique and hidden behind nearer
 * terrain; drawn crest lines ride on top. Same oblique projection and
 * running-horizon hidden-line removal as reliefSvg; every mark derives from
 * the DEM alone, every jitter from the seed.
 */

/** @typedef {{ id: string, x: number, y: number, level: number, match: boolean }} ReliefTown
 * A settlement to seat in the oblique world: recto field-space position, size
 * band 0–3, and whether it matches the active filter (non-matching recede). */
/** @typedef {{ x: number, y: number, hue: string, glow: number }} ReliefBeacon
 * A summit signal-fire: recto field-space position, resolved hue, and the
 * page-resolved glow strength (the recto's opacity × importance spread). */
/** @typedef {{ id: string, pts: { x: number, y: number }[] }} ReliefRoute
 * A routed recto polyline (road or trail) to drape over the oblique terrain. */

const PENCIL_DEFAULTS = {
  zScale: 18,
  foreshorten: 0.58,
  shear: 80,
  shade: 0.95,
  stride: 1,
  crestWeight: 0.6,
  coastWeight: 1,
  seaPad: 0,
  townScale: 1,
  townInk: 0, // 0 = register ink → 1 = light warm grey, the recto's townInkColor ramp
  cliff: 0.6,
  turn: 0,
  towns: /** @type {ReliefTown[]} */ ([]),
  beacons: /** @type {ReliefBeacon[]} */ ([]),
  roads: /** @type {ReliefRoute[]} */ ([]),
  trails: /** @type {ReliefRoute[]} */ ([]),
  seed: 1,
};

/** Shade→darkness shaping: darkness = 1 − shade^GAMMA, then the summit bleach. */
const PENCIL_GAMMA = 0.72;
/** How completely the highest ground bleaches toward paper (the snow-cap read). */
const PENCIL_ELEV_BLEACH = 0.78;
/** Elevation curve of the bleach — high powers keep it to the true summits. */
const PENCIL_BLEACH_EXP = 1.7;
/** Below this darkness a sample lays no stroke — lit faces and caps stay paper. */
const PENCIL_PAPER_FLOOR = 0.09;
/** Hachure buckets: [darkness floor, stroke width, opacity], dark → light. */
const PENCIL_TONES = /** @type {const} */ ([
  [0.5, 0.52, 0.72], // dark — the shadow flanks
  [0.3, 0.42, 0.5], // mid
  [-Infinity, 0.34, 0.28], // light — the last strokes before bare paper
]);
/** Strokes per launch cell: darkness above these cuts lays up to 4 / 2. */
const PENCIL_DENSE_CUT = 0.55;
const PENCIL_MID_CUT = 0.3;
/** Chance margin an extra stroke survives — rng() must beat darkness + this. */
const PENCIL_EXTRA_KEEP = 0.12;
/** Launch jitter within the stride cell, walk step, and per-step wobble. */
const PENCIL_JITTER = 0.95;
const PENCIL_STEP = 0.55;
const PENCIL_WOBBLE = 0.32;
/** Stroke length in walk steps: MIN + darkness × SPAN. */
const PENCIL_STEPS_MIN = 3;
const PENCIL_STEPS_SPAN = 4;
/** The drawn crest line's seeded wobble in px, and its ink opacity. */
const PENCIL_CREST_WOBBLE = 0.25;
const PENCIL_CREST_OP = 0.85;

/** The cliff read (practitioner-requested): where the local slope nears or
 * passes SLOPE_REF (field units per px), the hachure walks shorter steps —
 * short dense strokes instead of long hairs — and shadow tone deepens. The
 * `cliff` opt (0..1) scales both effects. */
const CLIFF_SLOPE_REF = 0.35;
const CLIFF_STEP_SHRINK = 0.55; // × cliff × steepness taken off the walk step
const CLIFF_DARKEN = 0.9; // × cliff × steepness added to the darkness

/** Draped routes: roads are a cream-cased ink line; trails a fine rail with
 * perpendicular rungs (the recto's grammar at the sketch's scale). */
const ROAD_CASE_W = 2.6;
const ROAD_INK_W = 0.85;
const TRAIL_W = 0.45;
const TRAIL_RUNG_GAP = 7; // px of screen arc between rungs
const TRAIL_RUNG_HALF = 1; // px half-length of a rung
/** Sub-cell sampling step (grid cells) when draping a route over the DEM. */
const DRAPE_STEP = 0.8;

/** Crest extraction (shared grammar with the recto's ranges), all relative to
 * the field max so the look holds across scales: a crest sample must clear its
 * N/S neighbors by MELT and sit above MIN_ELEV; a chain hops at most JUMP rows
 * column-to-column with elevations within CLOSE, and runs at least MIN_CHAIN
 * samples to draw. */
const CREST_MIN_ELEV = 0.08; // × max — below this is foothill, not ridge
const CREST_MELT = 0.001; // × max — how much a crest must top its N/S neighbors
const CREST_CLOSE = 0.16; // × max — column-to-column elevation continuity
const CREST_JUMP = 2; // rows a chain may wander per column
const CREST_MIN_CHAIN = 4; // samples — shorter chains are noise, dropped

/** The engraved sea: crest bands are iso-lines of distance-to-shore, spaced
 * BAND px starting GAP px out, each a seeded sine of the along-crest arc; a
 * feather comb of short seaward strokes subsamples the bands. */
const SEA_COAST_GAP_PX = 13;
const SEA_BAND_PX = 11;
const SEA_BANDS = 22;
const SEA_WAVELENGTH_PX = 42;
const SEA_AMP_PX = 2;
const SEA_WILD = 0.3; // per-band wavelength/amplitude variation
const SEA_FEATHER_PROB = 0.4;
const SEA_FEATHER_LEN_PX = 7;
const SEA_TREMBLE = 0.45; // hand tremble on crest points, px

/** Town clusters: blocks-per-level, scatter radius, and block sizing (px) —
 * all scaled by the townScale opt (the town-size dial). */
const TOWN_COUNTS = /** @type {const} */ ([3, 4, 6, 7]);
const TOWN_SPREAD = /** @type {const} */ ([3, 4.2, 5.6, 7]);
const TOWN_BLOCK_W = 2.2;
const TOWN_BLOCK_H = 2.6;
const TOWN_LEVEL_GROW = 0.45; // × level added to both block dimensions
/** Cream clearing under a cluster: spread + this, squashed to the oblique. */
const TOWN_CLEAR_PAD = 2;
const TOWN_CLEAR_SQUASH = 0.45;
/** Non-matching towns recede to this opacity (matching draw near-full). */
const TOWN_MATCH_OP = 0.92;
const TOWN_FADE_OP = 0.3;

/** The coastline: the shore contour at just-above-datum, cream-cased. */
const COAST_LEVEL = 0.001;
/** A coast point hides only inside a covered run at least this long — brief
 * flickers behind a foothill are bridged so the near shore stays one line. */
const COAST_MIN_HIDE = 7;
/** The shore contour sits at ground level, so it z-fights the flat sea row
 * just in front of it: wherever the crossing lands within CLEAR_EPS of that
 * row's screen line, whole stretches read "hidden" and the shore gaps. The
 * visibility probe lifts the coast by this much — enough to win the tie with
 * water at its own level, far too little to see past real terrain in front. */
const COAST_PROBE_LIFT = 0.6;
/** Cream casing width added around the coast ink. */
const COAST_CASE_PX = 2;

/** @typedef {{ x: number, y: number, fj: number }} ProjPt projected screen point */

/**
 * Clamped grid accessor.
 * @param {Heightfield} hf
 * @returns {(i: number, j: number) => number}
 */
const clampAt = (hf) => (i, j) =>
  hf.field[Math.max(0, Math.min(hf.rows - 1, j)) * hf.cols + Math.max(0, Math.min(hf.cols - 1, i))];

/**
 * Bilinear sample of the heightfield at a continuous grid coordinate.
 * @param {Heightfield} hf
 * @returns {(fi: number, fj: number) => number}
 */
const bilinearAt = (hf) => {
  const at = clampAt(hf);
  return (fi, fj) => {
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
};

/**
 * Analytic NW-sun hillshade precomputed over the whole grid — the same light
 * reliefSvg models per sample. 1 = fully lit, 0 = deepest shadow.
 * @param {Heightfield} hf
 * @returns {Float64Array}
 */
function computeShade(hf) {
  const { cols, rows, cell } = hf;
  const at = clampAt(hf);
  const out = new Float64Array(cols * rows);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const gx = ((at(i + 1, j) - at(i - 1, j)) / (2 * cell)) * SHADE_SLOPE;
      const gy = ((at(i, j + 1) - at(i, j - 1)) / (2 * cell)) * SHADE_SLOPE;
      const inv = 1 / Math.hypot(gx, gy, 1);
      const dot = -gx * inv * LIGHT.x + -gy * inv * LIGHT.y + inv * LIGHT.z;
      out[j * cols + i] = dot < 0 ? 0 : dot > 1 ? 1 : dot;
    }
  return out;
}

/**
 * Chamfer distance-to-shore over the sea in cell units — the sea's iso-field
 * (land cells are 0). Two-pass 3-4 chamfer with Borgefors weights.
 * @param {Heightfield} hf
 * @returns {Float64Array}
 */
function shoreDist(hf) {
  const { cols, rows, field } = hf;
  const N = cols * rows;
  const BIG = 1e6;
  const d = new Float64Array(N);
  for (let k = 0; k < N; k++) d[k] = field[k] > SEA_EPS ? 0 : BIG;
  const A = 0.9619;
  const B = 1.3604;
  /** @type {[number, number, number][]} */
  const fwd = [
    [-1, 0, A],
    [-1, -1, B],
    [0, -1, A],
    [1, -1, B],
  ];
  /** @type {[number, number, number][]} */
  const bwd = [
    [1, 0, A],
    [1, 1, B],
    [0, 1, A],
    [-1, 1, B],
  ];
  /** @param {number} i @param {number} j @param {number} idx @param {[number, number, number][]} off */
  const relax = (i, j, idx, off) => {
    for (const [dx, dy, w] of off) {
      const x = i + dx;
      const y = j + dy;
      if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
      const v = d[y * cols + x] + w;
      if (v < d[idx]) d[idx] = v;
    }
  };
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const idx = j * cols + i;
      if (d[idx] !== 0) relax(i, j, idx, fwd);
    }
  for (let j = rows - 1; j >= 0; j--)
    for (let i = cols - 1; i >= 0; i--) {
      const idx = j * cols + i;
      if (d[idx] !== 0) relax(i, j, idx, bwd);
    }
  return d;
}

/**
 * Marching squares over a scalar grid: the unordered crossing segments
 * [x0, y0, x1, y1] (continuous grid coords) of the iso-line at `level`.
 * @param {Float64Array} field @param {number} cols @param {number} rows @param {number} level
 * @returns {[number, number, number, number][]}
 */
function isoSegments(field, cols, rows, level) {
  /** @type {[number, number, number, number][]} */
  const segs = [];
  const at = (/** @type {number} */ i, /** @type {number} */ j) => field[j * cols + i];
  for (let j = 0; j < rows - 1; j++)
    for (let i = 0; i < cols - 1; i++) {
      const a = at(i, j); // TL
      const b = at(i + 1, j); // TR
      const c = at(i + 1, j + 1); // BR
      const e = at(i, j + 1); // BL
      const A = a > level;
      const Bv = b > level;
      const C = c > level;
      const E = e > level;
      /** @type {[number, number][]} */
      const edges = [];
      if (A !== Bv) edges.push([i + (level - a) / (b - a), j]); // top
      if (Bv !== C) edges.push([i + 1, j + (level - b) / (c - b)]); // right
      if (C !== E) edges.push([i + (level - e) / (c - e), j + 1]); // bottom
      if (A !== E) edges.push([i, j + (level - a) / (e - a)]); // left
      if (edges.length === 2) segs.push([edges[0][0], edges[0][1], edges[1][0], edges[1][1]]);
      else if (edges.length === 4) {
        // saddle cell — pair top/left and right/bottom
        segs.push([edges[0][0], edges[0][1], edges[3][0], edges[3][1]]);
        segs.push([edges[1][0], edges[1][1], edges[2][0], edges[2][1]]);
      }
    }
  return segs;
}

/**
 * Chain unordered iso-segments into continuous polylines (so the shore is one
 * stroke with round joins, not a bead of round-capped fragments).
 * @param {[number, number, number, number][]} segs
 * @returns {[number, number][][]}
 */
function chainSegments(segs) {
  const key = (/** @type {number} */ x, /** @type {number} */ y) => Math.round(x * 50) + ',' + Math.round(y * 50);
  /** @type {Map<string, { idx: number, from: [number, number], to: [number, number] }[]>} */
  const adj = new Map();
  segs.forEach((s, idx) => {
    /** @type {[[number, number], [number, number]][]} */
    const both = [
      [[s[0], s[1]], [s[2], s[3]]],
      [[s[2], s[3]], [s[0], s[1]]],
    ];
    for (const [p, q] of both) {
      const k = key(p[0], p[1]);
      if (!adj.has(k)) adj.set(k, []);
      /** @type {{ idx: number, from: [number, number], to: [number, number] }[]} */ (adj.get(k)).push({
        idx,
        from: p,
        to: q,
      });
    }
  });
  /** @type {Set<number>} */
  const used = new Set();
  /** @type {[number, number][][]} */
  const chains = [];
  /** Consume unused segments outward from a point, one link at a time.
   * @param {[number, number]} startPt @returns {[number, number][]} */
  const walkFrom = (startPt) => {
    /** @type {[number, number][]} */
    const pts = [];
    let k = key(startPt[0], startPt[1]);
    for (;;) {
      const list = adj.get(k) || [];
      let nx = null;
      for (const e of list)
        if (!used.has(e.idx)) {
          nx = e;
          break;
        }
      if (!nx) break;
      used.add(nx.idx);
      pts.push(nx.to);
      k = key(nx.to[0], nx.to[1]);
    }
    return pts;
  };
  // Walk BOTH directions from each seed segment: marching squares hands the
  // segments back in row-major order with a consistent winding, so a one-way
  // walk would fragment a straight shore into 2-point stubs (and stub-length
  // covered runs would defeat the coast's occlusion gap-bridging).
  segs.forEach((s, idx) => {
    if (used.has(idx)) return;
    used.add(idx);
    /** @type {[number, number]} */
    const from = [s[0], s[1]];
    /** @type {[number, number]} */
    const to = [s[2], s[3]];
    const fwd = walkFrom(to);
    const bwd = walkFrom(from);
    chains.push([...bwd.reverse(), from, to, ...fwd]);
  });
  return chains;
}

/**
 * Rotate a heightfield by k quarter-turns clockwise — the cardinal views: the
 * same island seen from its other shores, each view lit by its own upper-left
 * sun (the shade is computed on the rotated grid, so lighting is
 * viewer-relative, the usual convention for a multi-panel relief).
 * @param {Heightfield} hf @param {number} k quarter-turns CW (already normalized 1..3)
 * @returns {Heightfield}
 */
function rotateHeightfield(hf, k) {
  const { cols, rows, cell, field, max } = hf;
  const nc = k === 2 ? cols : rows;
  const nr = k === 2 ? rows : cols;
  const nf = new Float64Array(nc * nr);
  for (let nj = 0; nj < nr; nj++)
    for (let ni = 0; ni < nc; ni++) {
      let oi;
      let oj;
      if (k === 1) {
        oi = nj;
        oj = rows - 1 - ni;
      } else if (k === 2) {
        oi = cols - 1 - ni;
        oj = rows - 1 - nj;
      } else {
        oi = cols - 1 - nj;
        oj = ni;
      }
      nf[nj * nc + ni] = field[oj * cols + oi];
    }
  return { cols: nc, rows: nr, cell, width: (nc - 1) * cell, height: (nr - 1) * cell, max, field: nf };
}

/**
 * Surround a heightfield with `pad` cells of exact-0 open sea on every side —
 * the "zoom out": the island sits back from the plate edges and the engraved
 * sea gets room to march. The datum is preserved; max is untouched.
 * @param {Heightfield} hf @param {number} pad cells of sea to add per side
 * @returns {Heightfield}
 */
function padHeightfield(hf, pad) {
  const { cols, rows, cell, field, max } = hf;
  const nc = cols + 2 * pad;
  const nr = rows + 2 * pad;
  const nf = new Float64Array(nc * nr); // zero-filled — sea at the exact datum
  for (let j = 0; j < rows; j++) nf.set(field.subarray(j * cols, (j + 1) * cols), (j + pad) * nc + pad);
  return { cols: nc, rows: nr, cell, width: hf.width + 2 * pad * cell, height: hf.height + 2 * pad * cell, max, field: nf };
}

/**
 * Crest chains — N/S local maxima chained left→right along x, DEM only.
 * @param {Heightfield} hf
 * @returns {{ i: number, j: number }[][]}
 */
function crestChains(hf) {
  const { cols, rows, max } = hf;
  const at = clampAt(hf);
  const minElev = CREST_MIN_ELEV * max;
  const melt = CREST_MELT * max;
  const close = CREST_CLOSE * max;
  /** @type {number[][]} crest samples per column */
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
  /** @type {Set<number>} */
  const used = new Set();
  /** @type {{ i: number, j: number }[][]} */
  const chains = [];
  for (let i = 0; i < cols; i++)
    for (const j0 of crestCols[i]) {
      if (used.has(i * rows + j0)) continue;
      /** @type {{ i: number, j: number }[]} */
      const chain = [];
      let ci = i;
      let cj = j0;
      for (;;) {
        const k = ci * rows + cj;
        if (used.has(k)) break;
        used.add(k);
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
  return chains;
}

/**
 * @typedef {Object} PencilOpts
 * @property {number} [zScale] Px of lift per field unit — the vertical exaggeration.
 * @property {number} [foreshorten] Depth compression (0..1) — how flat the view angle is.
 * @property {number} [shear] Rightward shift of the FAR edge in px — the oblique angle.
 * @property {number} [shade] Hachure strength 0..1 — 0 is a quiet plate (sea,
 *   coast, crests on bare paper), 1 is full chiaroscuro.
 * @property {number} [stride] Launch a hachure walker every Nth grid cell
 *   (1 = the full grid; 2 quarters the density).
 * @property {number} [crestWeight] Drawn crest-line stroke weight.
 * @property {number} [coastWeight] Coastline ink weight (its cream casing rides +2 px).
 * @property {number} [seaPad] Px of open sea added on every side — the zoom-out margin.
 * @property {number} [townScale] Multiplier on town block/cluster sizes — the town-size dial.
 * @property {number} [townInk] Building fill 0..1 — register ink toward light warm grey (the recto's townInkColor ramp).
 * @property {number} [cliff] 0..1 — how hard steep faces read as cliffs (short dense dark strokes).
 * @property {number} [turn] Quarter-turns clockwise (0–3) — the cardinal views.
 * @property {ReliefTown[]} [towns] Settlements to seat on the terrain (recto field space).
 * @property {ReliefBeacon[]} [beacons] Summit signal-fires (recto field space).
 * @property {ReliefRoute[]} [roads] Routed road polylines to drape (recto field space).
 * @property {ReliefRoute[]} [trails] Routed trail polylines to drape (recto field space).
 * @property {number} [seed] Seed for every deterministic jitter — strokes, waves, tremble.
 */

/**
 * Draw the pencil relief.
 * @param {Heightfield} hfIn
 * @param {PencilOpts} [opts]
 * @returns {Relief}
 */
export function reliefPencilSvg(hfIn, opts) {
  const o = { ...PENCIL_DEFAULTS, ...opts };
  const k = ((Math.round(o.turn) % 4) + 4) % 4;
  const turned = k > 0 ? rotateHeightfield(hfIn, k) : hfIn;
  const padCells = Math.max(0, Math.round(o.seaPad / hfIn.cell));
  const hf = padCells > 0 ? padHeightfield(turned, padCells) : turned;
  // Recto field-space positions (towns, beacons, routes) turn with the world
  // and shift with the sea apron.
  const markOff = padCells * hfIn.cell;
  /** @param {number} x @param {number} y @returns {{ x: number, y: number }} */
  const rot = (x, y) =>
    k === 0
      ? { x, y }
      : k === 1
        ? { x: hfIn.height - y, y: x }
        : k === 2
          ? { x: hfIn.width - x, y: hfIn.height - y }
          : { x: y, y: hfIn.width - x };
  const { cols, rows, cell, max } = hf;
  const topPad = max * o.zScale + 8;
  const width = hf.width + o.shear;
  const height = topPad + hf.height * o.foreshorten + 12;

  /** The shared oblique projection. @param {number} fi @param {number} fj @param {number} h @returns {ProjPt} */
  const project = (fi, fj, h) => {
    const depth = fj >= rows - 1 ? 0 : (rows - 1 - fj) / Math.max(1, rows - 1);
    return { x: fi * cell + depth * o.shear, y: topPad + fj * cell * o.foreshorten - h * o.zScale, fj };
  };

  // The running horizon, snapshot per row (ho-08 hidden-line, mark form): a
  // point at grid row j is occluded by any NEARER terrain (rows > j) that
  // projects higher in its screen column. Marks land at arbitrary rows, so we
  // snapshot the horizon BEFORE folding each row in and test a mark against
  // the snapshot for its own row.
  const spanW = Math.ceil(width) + 2;
  /** @type {Float64Array[]} horizonAt[j] = min screen-y over rows nearer than j */
  const horizonAt = new Array(rows);
  const running = new Float64Array(spanW).fill(Infinity);
  /**
   * Rasterize a projected profile segment into the running horizon — every
   * integer column the segment spans takes the interpolated screen-y (min),
   * so fractional-column marks can't slip between grid samples.
   * @param {{x: number, y: number}} a @param {{x: number, y: number}} b
   */
  const raster = (a, b) => {
    let x0 = a.x;
    let y0 = a.y;
    let x1 = b.x;
    let y1 = b.y;
    // Terrain rows always run left→right; the swap keeps raster general.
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

  /** Is a projected point clear of the horizon of everything nearer? @param {ProjPt} p */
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
   * @param {ProjPt[]} pts @param {string[]} bucket
   */
  const pushPoly = (pts, bucket) => {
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

  let svg = `<rect x="0" y="0" width="${width.toFixed(0)}" height="${height.toFixed(0)}" fill="${REGISTER.paper}"/>`;

  // ── The engraved sea: crest bands (iso-lines of shore distance) + combs ────
  {
    const dfield = shoreDist(hf);
    const dAt = (/** @type {number} */ x, /** @type {number} */ y) => {
      x = Math.max(0, Math.min(cols - 1, x));
      y = Math.max(0, Math.min(rows - 1, y));
      const i0 = Math.floor(x);
      const j0 = Math.floor(y);
      const tx = x - i0;
      const ty = y - j0;
      const i1 = Math.min(cols - 1, i0 + 1);
      const j1 = Math.min(rows - 1, j0 + 1);
      const a = dfield[j0 * cols + i0];
      const b = dfield[j0 * cols + i1];
      const c = dfield[j1 * cols + i0];
      const e = dfield[j1 * cols + i1];
      return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + e * tx) * ty;
    };
    /** Seaward unit normal of the shore-distance field. @param {number} x @param {number} y @returns {[number, number]} */
    const normal = (x, y) => {
      const gx = dAt(x + 0.6, y) - dAt(x - 0.6, y);
      const gy = dAt(x, y + 0.6) - dAt(x, y - 0.6);
      const m = Math.hypot(gx, gy) || 1;
      return [gx / m, gy / m];
    };
    const rng = mulberry32(hashSeed('sea', o.seed));
    const coastGap = SEA_COAST_GAP_PX / cell;
    const band = SEA_BAND_PX / cell;
    /** @type {string[]} */
    const crest = [];
    /** @type {string[]} */
    const feath = [];
    for (let k = 0; k < SEA_BANDS; k++) {
      const level = coastGap + k * band;
      // Per-band character (wavelength, amplitude) off its own stable stream.
      const r = mulberry32((Math.imul(o.seed, 2654435761) ^ (k * 40503)) >>> 0);
      const wl = SEA_WAVELENGTH_PX * (1 + (r() - 0.5) * 0.5 * SEA_WILD);
      const amp = SEA_AMP_PX * (1 + (r() - 0.5) * SEA_WILD);
      for (const [x0, y0, x1, y1] of isoSegments(dfield, cols, rows, level)) {
        /** Sine-displaced, hand-trembled crest point. @param {number} x @param {number} y */
        const disp = (x, y) => {
          const [nx, ny] = normal(x, y);
          const s = x * cell * -ny + y * cell * nx; // along-crest arc proxy (px)
          const u = amp * Math.sin((2 * Math.PI * s) / wl);
          const p = project(x + nx * (u / cell), y + ny * (u / cell), 0);
          p.y += (rng() - 0.5) * SEA_TREMBLE;
          return p;
        };
        const p0 = disp(x0, y0);
        const p1 = disp(x1, y1);
        if (visible(p0) && visible(p1))
          crest.push(`M${p0.x.toFixed(1)} ${p0.y.toFixed(1)}L${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`);
        if (rng() < SEA_FEATHER_PROB) {
          const mx = (x0 + x1) / 2;
          const my = (y0 + y1) / 2;
          const [nx, ny] = normal(mx, my);
          const flen = SEA_FEATHER_LEN_PX / cell;
          const a = project(mx, my, 0);
          const b = project(mx + nx * flen, my + ny * flen, 0);
          if (visible(a) && visible(b))
            feath.push(`M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`);
        }
      }
    }
    if (feath.length > 0)
      svg += `<path d="${feath.join('')}" fill="none" stroke="${REGISTER.waterInk}" stroke-width="0.3" opacity="0.42" stroke-linecap="round"/>`;
    if (crest.length > 0)
      svg += `<path d="${crest.join('')}" fill="none" stroke="${REGISTER.waterInk}" stroke-width="0.42" opacity="0.7" stroke-linecap="round"/>`;
  }

  // ── The pencil hachure: fall-line strokes; density and darkness ARE the tone
  {
    const shadeArr = computeShade(hf);
    const sh = bilinearAt(hf);
    const rng = mulberry32(hashSeed('pencil', o.seed));
    /** @type {string[][]} one path bucket per tone, dark → light */
    const buckets = PENCIL_TONES.map(() => []);
    const st = Math.max(1, Math.round(o.stride));
    for (let j = 1; j < rows - 1; j += st)
      for (let i = 1; i < cols - 1; i += st) {
        const h = hf.field[j * cols + i];
        if (h <= SEA_EPS) continue;
        // The cliff read: local slope in field units per px, saturating at the
        // reference — steep faces darken and walk shorter, denser strokes.
        const slope =
          Math.hypot(sh(i + 1, j) - sh(i - 1, j), sh(i, j + 1) - sh(i, j - 1)) / (2 * cell);
        const steep = Math.min(1, slope / CLIFF_SLOPE_REF) * o.cliff;
        let darkness = 1 - Math.pow(shadeArr[j * cols + i], PENCIL_GAMMA);
        darkness *= 1 - PENCIL_ELEV_BLEACH * Math.pow(h / max, PENCIL_BLEACH_EXP); // snow-bleach the summits
        darkness *= o.shade;
        darkness = Math.min(1, darkness * (1 + CLIFF_DARKEN * steep));
        if (darkness <= PENCIL_PAPER_FLOOR) continue; // lit faces & caps stay paper
        const stepLen = PENCIL_STEP * st * (1 - CLIFF_STEP_SHRINK * steep);
        const nMax = darkness > PENCIL_DENSE_CUT ? 4 : darkness > PENCIL_MID_CUT ? 2 : 1;
        for (let t = 0; t < nMax; t++) {
          if (t > 0 && rng() > darkness + PENCIL_EXTRA_KEEP) continue;
          let fi = i + (rng() - 0.5) * PENCIL_JITTER * st;
          let fj = j + (rng() - 0.5) * PENCIL_JITTER * st;
          const steps = PENCIL_STEPS_MIN + Math.round(darkness * PENCIL_STEPS_SPAN);
          /** @type {ProjPt[]} */
          const pts = [project(fi, fj, sh(fi, fj))];
          for (let s = 0; s < steps; s++) {
            const gx = sh(fi + 0.5, fj) - sh(fi - 0.5, fj);
            const gy = sh(fi, fj + 0.5) - sh(fi, fj - 0.5);
            let ux = -gx;
            let uy = -gy;
            const m = Math.hypot(ux, uy) || 1;
            ux /= m;
            uy /= m;
            const wob = (rng() - 0.5) * PENCIL_WOBBLE;
            fi += ux * stepLen - uy * wob;
            fj += uy * stepLen + ux * wob;
            const hh = sh(fi, fj);
            if (hh <= SEA_EPS || fi < 1 || fi > cols - 2 || fj < 1 || fj > rows - 2) break;
            pts.push(project(fi, fj, hh));
          }
          pushPoly(pts, buckets[darkness > PENCIL_TONES[0][0] ? 0 : darkness > PENCIL_TONES[1][0] ? 1 : 2]);
        }
      }
    for (let t = PENCIL_TONES.length - 1; t >= 0; t--) {
      // paint light → dark so the shadow mass sits on top
      if (buckets[t].length === 0) continue;
      svg += `<path d="${buckets[t].join('')}" fill="none" stroke="${REGISTER.ink}" stroke-width="${PENCIL_TONES[t][1]}" opacity="${PENCIL_TONES[t][2]}" stroke-linecap="round"/>`;
    }
  }

  // ── Drawn crest lines ride on top of the tone ──────────────────────────────
  {
    const at = clampAt(hf);
    const rng = mulberry32(hashSeed('crest', o.seed));
    /** @type {string[]} */
    const arr = [];
    for (const chain of crestChains(hf)) {
      const pts = chain.map(({ i, j }) => {
        const p = project(i, j, at(i, j));
        p.y += (rng() - 0.5) * PENCIL_CREST_WOBBLE;
        return p;
      });
      pushPoly(pts, arr);
    }
    if (arr.length > 0)
      svg += `<path d="${arr.join('')}" fill="none" stroke="${REGISTER.ink}" stroke-width="${o.crestWeight}" opacity="${PENCIL_CREST_OP}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }

  // ── Trails and roads: the recto's routes draped over the terrain ───────────
  // Trails first, roads paint over them (the recto's rule). Each polyline is
  // rotated with the world, subdivided to sub-cell steps, grounded on the DEM,
  // and split by the horizon; a road is a cream-cased ink line, a trail a fine
  // rail with perpendicular rungs — the recto's grammar at the sketch's scale.
  if (o.trails.length > 0 || o.roads.length > 0) {
    const sh = bilinearAt(hf);
    /** Drape a recto polyline into projected, grounded points. @param {{ x: number, y: number }[]} pts @returns {ProjPt[]} */
    const drape = (pts) => {
      /** @type {ProjPt[]} */
      const out = [];
      /** @type {{ fi: number, fj: number } | null} */
      let prev = null;
      for (const q of pts) {
        const r = rot(q.x, q.y);
        const fi = (r.x + markOff) / cell;
        const fj = (r.y + markOff) / cell;
        if (prev) {
          const d = Math.hypot(fi - prev.fi, fj - prev.fj);
          const n = Math.max(1, Math.ceil(d / DRAPE_STEP));
          for (let t = 1; t <= n; t++) {
            const ti = prev.fi + ((fi - prev.fi) * t) / n;
            const tj = prev.fj + ((fj - prev.fj) * t) / n;
            out.push(project(ti, tj, sh(ti, tj)));
          }
        } else out.push(project(fi, fj, sh(fi, fj)));
        prev = { fi, fj };
      }
      return out;
    };
    /** @type {string[]} */
    const rail = [];
    /** @type {string[]} */
    const rung = [];
    for (const t of o.trails) {
      const pts = drape(t.pts);
      pushPoly(pts, rail);
      let carry = TRAIL_RUNG_GAP;
      for (let n = 1; n < pts.length; n++) {
        const a = pts[n - 1];
        const b = pts[n];
        if (!visible(a) || !visible(b)) {
          carry = TRAIL_RUNG_GAP;
          continue;
        }
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const seg = Math.hypot(dx, dy);
        if (seg < 1e-6) continue;
        const ux = dx / seg;
        const uy = dy / seg;
        let along = carry;
        while (along < seg) {
          const bx = a.x + ux * along;
          const by = a.y + uy * along;
          rung.push(
            `M${(bx + uy * TRAIL_RUNG_HALF).toFixed(1)} ${(by - ux * TRAIL_RUNG_HALF).toFixed(1)}` +
              `L${(bx - uy * TRAIL_RUNG_HALF).toFixed(1)} ${(by + ux * TRAIL_RUNG_HALF).toFixed(1)}`,
          );
          along += TRAIL_RUNG_GAP;
        }
        carry = along - seg;
      }
    }
    if (rail.length > 0)
      svg += `<path d="${rail.join('')}" fill="none" stroke="${REGISTER.ink}" stroke-width="${TRAIL_W}" opacity="0.75" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (rung.length > 0)
      svg += `<path d="${rung.join('')}" fill="none" stroke="${REGISTER.ink}" stroke-width="${TRAIL_W}" opacity="0.75" stroke-linecap="round"/>`;
    /** @type {string[]} */
    const roadArr = [];
    for (const rte of o.roads) pushPoly(drape(rte.pts), roadArr);
    if (roadArr.length > 0) {
      const d = roadArr.join('');
      svg +=
        `<path d="${d}" fill="none" stroke="${REGISTER.paper}" stroke-width="${ROAD_CASE_W}" stroke-linecap="round" stroke-linejoin="round"/>` +
        `<path d="${d}" fill="none" stroke="${REGISTER.ink}" stroke-width="${ROAD_INK_W}" opacity="0.9" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
  }

  // ── Towns: the writing settled into the oblique world ──────────────────────
  // Each town is a small cluster of upright ink blocks anchored to the ground
  // at its recto seat, on a cream clearing (the paint-over mechanism) so it
  // reads against the hachure. Occlusion is per block; non-matching towns
  // recede, as on the recto.
  if (o.towns.length > 0) {
    const sh = bilinearAt(hf);
    for (const t of o.towns) {
      const r = rot(t.x, t.y);
      const fi = (r.x + markOff) / cell;
      const fj = (r.y + markOff) / cell;
      const ground = sh(fi, fj);
      if (ground <= SEA_EPS) continue; // drowned under the datum — nothing to build on
      const seat = project(fi, fj, ground);
      if (!visible(seat)) continue; // the whole town sits behind nearer terrain
      const rng = mulberry32(hashSeed(`rtown-${t.id}`, o.seed));
      const level = Math.max(0, Math.min(TOWN_COUNTS.length - 1, Math.round(t.level)));
      const spread = TOWN_SPREAD[level] * o.townScale;
      const op = t.match ? TOWN_MATCH_OP : TOWN_FADE_OP;
      const blockInk = townInkColor(o.townInk);
      const rx = (spread + TOWN_CLEAR_PAD).toFixed(1);
      const ry = ((spread + TOWN_CLEAR_PAD) * TOWN_CLEAR_SQUASH).toFixed(1);
      let g = `<ellipse cx="${seat.x.toFixed(1)}" cy="${seat.y.toFixed(1)}" rx="${rx}" ry="${ry}" fill="${REGISTER.paper}" opacity="0.9"/>`;
      for (let b = 0; b < TOWN_COUNTS[level]; b++) {
        const dx = (rng() - 0.5) * 2 * spread;
        const dy = (rng() - 0.5) * 2 * spread * TOWN_CLEAR_SQUASH; // foreshortened scatter
        const bfi = fi + dx / cell;
        const bfj = fj + dy / cell;
        const bp = project(bfi, bfj, sh(bfi, bfj));
        if (!visible(bp)) continue;
        const bw = (TOWN_BLOCK_W + TOWN_LEVEL_GROW * level + rng() * 0.5) * o.townScale;
        const bh = (TOWN_BLOCK_H + TOWN_LEVEL_GROW * level + rng() * 0.7) * o.townScale;
        g += `<rect x="${(bp.x - bw / 2).toFixed(1)}" y="${(bp.y - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="${blockInk}" opacity="${op}"/>`;
      }
      svg += g;
    }
  }

  // ── The coastline rides above the buildings — a chart's shore line is never
  // interrupted by them (the recto's law); cream-cased then inked ─────────────
  {
    const chains = chainSegments(isoSegments(hf.field, cols, rows, COAST_LEVEL));
    /** @type {string[]} */
    const arr = [];
    for (const chain of chains) {
      const pts = chain.map(([x, y]) => project(x, y, 0));
      const cov = pts.map((p) => !visible({ x: p.x, y: p.y - COAST_PROBE_LIFT, fj: p.fj }));
      // Gap-bridging occlusion: only a sustained covered run (a real peak in
      // front) hides the shore; brief flickers behind a foothill are bridged
      // so the near shore reads as one continuous line, not a bead of dashes.
      for (let i = 0; i < cov.length; ) {
        if (!cov[i]) {
          i += 1;
          continue;
        }
        let j = i;
        while (j < cov.length && cov[j]) j += 1;
        if (j - i < COAST_MIN_HIDE) for (let k = i; k < j; k++) cov[k] = false;
        i = j;
      }
      let run = '';
      let count = 0;
      for (let k = 0; k < pts.length; k++) {
        if (cov[k]) {
          if (count >= 2) arr.push(run);
          run = '';
          count = 0;
          continue;
        }
        run += `${count === 0 ? 'M' : 'L'}${pts[k].x.toFixed(1)} ${pts[k].y.toFixed(1)}`;
        count += 1;
      }
      if (count >= 2) arr.push(run);
    }
    if (arr.length > 0) {
      const d = arr.join('');
      svg +=
        `<path d="${d}" fill="none" stroke="${REGISTER.paper}" stroke-width="${(o.coastWeight + COAST_CASE_PX).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" opacity="1"/>` +
        `<path d="${d}" fill="none" stroke="${REGISTER.ink}" stroke-width="${o.coastWeight.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" opacity="0.95"/>`;
    }
  }

  // ── Beacons: the signal-fires burn at the summits of the oblique world ─────
  // The recto's mark (halo / glow / core in flame amber or the family hue),
  // drawn smaller for the sketch register; `glow` arrives page-resolved.
  if (o.beacons.length > 0) {
    const sh = bilinearAt(hf);
    for (const b of o.beacons) {
      if (b.glow <= 0.02) continue;
      const r = rot(b.x, b.y);
      const fi = (r.x + markOff) / cell;
      const fj = (r.y + markOff) / cell;
      const ground = sh(fi, fj);
      if (ground <= SEA_EPS) continue; // the summit is drowned — no fire on open water
      const p = project(fi, fj, ground);
      if (!visible(p)) continue;
      const sizeMul = b.glow > 1 ? Math.sqrt(b.glow) : 1;
      const cx = p.x.toFixed(1);
      const cy = p.y.toFixed(1);
      svg +=
        `<circle cx="${cx}" cy="${cy}" r="${(6 * sizeMul).toFixed(1)}" fill="${b.hue}" opacity="${Math.min(1, 0.15 * b.glow).toFixed(3)}"/>` +
        `<circle cx="${cx}" cy="${cy}" r="${(2.4 * sizeMul).toFixed(1)}" fill="${b.hue}" opacity="${Math.min(1, 0.5 * b.glow).toFixed(3)}"/>` +
        `<circle cx="${cx}" cy="${cy}" r="${(1 * sizeMul).toFixed(1)}" fill="${b.hue}" opacity="${Math.min(1, 0.95 * b.glow).toFixed(3)}"/>`;
    }
  }

  return { svg, width, height };
}
