/**
 * Opening water (ho-08.9) — which of the finished map's water stands at each
 * step of the opening, and how far each body's fill has to reach. Pure: no
 * DOM, no timers. The player in src/cartography-page.js draws what this
 * selects, always from the FINAL map's water (computed once per opening), so a
 * river is never re-routed on partly risen ground.
 *
 * The ruling (Andrew, December 10): when a source peak rises, its river begins
 * to appear; Lake Coherence fills before the first towns appear, so the
 * capital and the river towns are founded beside water already on the map.
 * A mountain lake (tarn) appears with the river that ends in it. The lake, the
 * ponds and the lake's outlet fill together on the opening's held beat.
 */

/** @typedef {import('./hydrology.js').Water} Water */
/** @typedef {import('./hydrology.js').River} River */
/** @typedef {import('./hydrology.js').WaterBody} WaterBody */
/** @typedef {import('./field.js').Heightfield} Heightfield */

/**
 * The water standing while the world rises: every `argues_for` river whose
 * source peak has risen (the outlet never — it belongs to the lake's fill),
 * and every mountain lake one of those rivers ends in.
 * @param {Water} water The finished map's water.
 * @param {Set<string>} risen Peak ids standing at this step (EmergenceStep.peakScale).
 * @returns {{ rivers: River[], tarns: WaterBody[] }}
 */
export function risingWater(water, risen) {
  const rivers = water.rivers.filter((r) => r.kind === 'river' && risen.has(r.peakId));
  const ends = rivers
    .filter((r) => r.mouth === 'tarn' && r.cells.length > 0)
    .map((r) => r.cells[r.cells.length - 1]);
  const tarns = water.bodies.filter((b) => b.kind === 'tarn' && ends.some((k) => b.mask[k] === 1));
  return { rivers, tarns };
}

/**
 * The water the held beat fills: the lake with its outlet, and the ponds.
 * Each fill is centred on the body's lowest point; the lake's fill also has to
 * reach the far end of its outlet. A body too small to draw (lakesSvg skips
 * it) is left out.
 * @param {Water} water
 * @param {Heightfield} hf The finished map's heightfield (the grid the masks are on).
 * @returns {Array<{ body: WaterBody, outlet: River | null, cx: number, cy: number, radius: number }>}
 */
export function fillPlan(water, hf) {
  const outlet = water.rivers.find((r) => r.kind === 'outlet') ?? null;
  return water.bodies
    .filter((b) => (b.kind === 'lake' || b.kind === 'pond') && b.cells >= 2 && b.outline.length > 0)
    .map((body) => {
      const own = body.kind === 'lake' ? outlet : null;
      return {
        body,
        outlet: own,
        cx: body.x,
        cy: body.y,
        radius: fillRadius(body, hf, own?.pts ?? []),
      };
    });
}

/**
 * The radius a fill circle centred on the body's lowest point must reach to
 * cover every wet cell of the body (each drawn as a cell-wide square, so the
 * far corner counts), its shoreline casing, and any extra points (the outlet).
 * @param {WaterBody} body
 * @param {Heightfield} hf
 * @param {Array<{ x: number, y: number }>} [extra]
 * @returns {number}
 */
export function fillRadius(body, hf, extra = []) {
  const { cols, rows, cell } = hf;
  let r2 = 0;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      if (body.mask[j * cols + i] !== 1) continue;
      const dx = i * cell - body.x;
      const dy = j * cell - body.y;
      r2 = Math.max(r2, dx * dx + dy * dy);
    }
  }
  for (const p of extra) r2 = Math.max(r2, (p.x - body.x) ** 2 + (p.y - body.y) ** 2);
  // half a cell's diagonal for the square's far corner, plus a cell for the
  // cased shore and the river casing that overhang the cells
  return Math.sqrt(r2) + cell * (Math.SQRT1_2 + 1);
}

/**
 * How far a fill has spread after `elapsed` ms of `duration`: 0 → 1, easing
 * out like water finding its level. A non-positive duration is already full.
 * @param {number} elapsed
 * @param {number} duration
 * @returns {number}
 */
export function fillProgress(elapsed, duration) {
  if (!(duration > 0)) return 1;
  const t = Math.max(0, Math.min(1, elapsed / duration));
  return 1 - (1 - t) ** 3;
}
