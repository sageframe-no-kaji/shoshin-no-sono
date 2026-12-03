import { describe, it, expect } from 'vitest';
import { waterSvg, seaMask, seaDistance, coastlineOverlaySvg, lakesSvg } from '../src/water-map.js';
import { computeWater } from '../src/hydrology.js';
import { REGISTER } from '../src/register.js';
import { applySeaDatum } from '../src/field.js';

/** Build a Heightfield from a per-point elevation function. */
/** @param {(x: number, y: number) => number} elevAt @param {number} [size] @param {number} [cell] @returns {import('../src/field.js').Heightfield} */
const hfFrom = (elevAt, size = 40, cell = 4) => {
  const cols = size + 1;
  const rows = size + 1;
  const field = new Float64Array(cols * rows);
  let max = 0;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const v = elevAt(i * cell, j * cell);
      field[j * cols + i] = v;
      if (v > max) max = v;
    }
  return { field, cols, rows, cell, width: size * cell, height: size * cell, max };
};

/** A datumed island: a central cone, sea level applied at 0.18 of the max. */
const island = () =>
  applySeaDatum(
    hfFrom((x, y) => {
      const d = Math.hypot(x - 80, y - 80);
      return Math.max(0, 10 * (1 - d / 70));
    }),
    0.18,
  );

/** A datumed crater: a high ring; the enclosed floor is flat zero like the sea. */
const crater = () =>
  applySeaDatum(
    hfFrom((x, y) => {
      const d = Math.hypot(x - 80, y - 80);
      return d > 30 && d < 55 ? 10 : 0;
    }),
    0.18,
  );

// ── applySeaDatum (the field-level datum the water layer relies on) ──────────

describe('applySeaDatum', () => {
  it('the shore is ZERO: nothing below the datum survives', () => {
    const hf = island();
    for (const v of hf.field) expect(v).toBeGreaterThanOrEqual(0);
  });

  it('lowers the max by sea level', () => {
    const raw = hfFrom(() => 10, 4);
    const datumed = applySeaDatum(raw, 0.2);
    expect(datumed.max).toBeCloseTo(8);
  });

  it('fraction 0 is a no-op', () => {
    const raw = hfFrom((x) => x * 0.1, 4);
    const before = Float64Array.from(raw.field);
    applySeaDatum(raw, 0);
    expect(Array.from(raw.field)).toEqual(Array.from(before));
  });

  it('a reserve denies elevation under the furniture, feathered to the surround', () => {
    const cone = () =>
      hfFrom((x, y) => Math.max(0, 10 * (1 - Math.hypot(x - 80, y - 80) / 70)));
    const reserve = { x: 60, y: 60, w: 40, h: 40 }; // over the summit, worst case
    const hf = applySeaDatum(cone(), 0.18, { reserve, feather: 30 });
    const at = (/** @type {import('../src/field.js').Heightfield} */ f, /** @type {number} */ x, /** @type {number} */ y) =>
      f.field[Math.round(y / f.cell) * f.cols + Math.round(x / f.cell)];
    const free = applySeaDatum(cone(), 0.18);
    // Dead flat inside the rect…
    expect(at(hf, 80, 80)).toBe(0); // the summit itself is denied
    expect(at(hf, 64, 64)).toBe(0);
    // …suppressed within the feather band, recovering with distance
    // (compare suppression RATIOS — the cone's own falloff would confound
    // absolute heights).
    expect(at(hf, 80, 110)).toBeGreaterThan(0);
    expect(at(hf, 80, 110)).toBeLessThan(at(free, 80, 110));
    const ratioNear = at(hf, 80, 110) / at(free, 80, 110);
    const ratioFar = at(hf, 80, 125) / at(free, 80, 125);
    expect(ratioNear).toBeLessThan(ratioFar);
    // Beyond the feather the field is untouched.
    expect(at(hf, 80, 140)).toBeCloseTo(at(free, 80, 140), 9);
  });

  it('coast ruggedness roughens the shore, reproducibly, without moving the summit', () => {
    const cone = () =>
      hfFrom((x, y) => Math.max(0, 10 * (1 - Math.hypot(x - 80, y - 80) / 70)));
    const smooth = applySeaDatum(cone(), 0.18);
    const ruggedA = applySeaDatum(cone(), 0.18, { ruggedness: 0.6, seed: 42 });
    const ruggedB = applySeaDatum(cone(), 0.18, { ruggedness: 0.6, seed: 42 });
    // Deterministic: same seed → the exact same archipelago.
    expect(Array.from(ruggedA.field)).toEqual(Array.from(ruggedB.field));
    // The coast band changed…
    let changed = 0;
    for (let k = 0; k < smooth.field.length; k++) {
      if (Math.abs(ruggedA.field[k] - smooth.field[k]) > 0.01) changed++;
    }
    expect(changed).toBeGreaterThan(20);
    // …and at least one islet rose from the former sea.
    let islets = 0;
    for (let k = 0; k < smooth.field.length; k++) {
      if (smooth.field[k] === 0 && ruggedA.field[k] > 0.05) islets++;
    }
    expect(islets).toBeGreaterThan(0);
    // The summit stays put — the envelope dies far above the waterline.
    const centre = Math.round(ruggedA.rows / 2) * ruggedA.cols + Math.round(ruggedA.cols / 2);
    expect(ruggedA.field[centre]).toBeCloseTo(smooth.field[centre], 6);
  });
});

// ── seaMask ───────────────────────────────────────────────────────────────────

describe('seaMask', () => {
  it('marks boundary-connected flat zero as sea', () => {
    const mask = seaMask(island());
    expect(mask[0]).toBe(1);
  });

  it('leaves the summit as land', () => {
    const hf = island();
    const mask = seaMask(hf);
    const centre = Math.round(hf.rows / 2) * hf.cols + Math.round(hf.cols / 2);
    expect(mask[centre]).toBe(0);
  });

  it('an enclosed flat basin is land, not a lake (session-2 rule)', () => {
    const hf = crater();
    const mask = seaMask(hf);
    const centre = Math.round(hf.rows / 2) * hf.cols + Math.round(hf.cols / 2);
    expect(hf.field[centre]).toBe(0); // the floor is at datum…
    expect(mask[centre]).toBe(0); // …but unreachable from the boundary — land
    expect(mask[0]).toBe(1);
  });
});

// ── seaDistance ───────────────────────────────────────────────────────────────

describe('seaDistance', () => {
  it('land is zero, and distance grows seaward', () => {
    const hf = island();
    const mask = seaMask(hf);
    const dist = seaDistance(hf, mask);
    const centre = Math.round(hf.rows / 2) * hf.cols + Math.round(hf.cols / 2);
    expect(dist[centre]).toBe(0); // land
    // The map corner is the farthest sea from the island shore.
    expect(dist[0]).toBeGreaterThan(dist[Math.round(hf.rows / 2) * hf.cols]); // corner > mid-edge
    expect(dist[0]).toBeGreaterThan(10);
  });
});

// ── waterSvg ──────────────────────────────────────────────────────────────────

describe('waterSvg', () => {
  it('returns empty string for an empty field', () => {
    expect(waterSvg(hfFrom(() => 0, 8))).toBe('');
  });

  it('returns empty string when there is no sea (an all-land field)', () => {
    expect(waterSvg(hfFrom(() => 5, 8))).toBe('');
  });

  it('paints the sea to paper: cream rects clip terrain overhang', () => {
    const svg = waterSvg(island());
    expect(svg).toContain('<rect');
    expect(svg).toContain('fill="#FDFCF9"');
  });

  it('draws a cream-cased ink coastline at the shore, weight dialable', () => {
    const svg = waterSvg(island());
    expect(svg).toContain('stroke="#2B2B2B" stroke-width="0.70"');
    const heavy = waterSvg(island(), { coastWeight: 1.6 });
    expect(heavy).toContain('stroke="#2B2B2B" stroke-width="1.60"');
    expect(heavy).toContain(`stroke="#FDFCF9" stroke-width="3.60"`); // casing = weight + 2
  });

  it('the coastline rings the WHOLE island, not fragments on one side', () => {
    // Regression: a one-sided sea-adjacency window shredded the coast into
    // dots wherever the sea lay left/above. The island shore radius ≈ 57 px
    // around (80, 80) — the ink ring must carry points on all four sides.
    const svg = waterSvg(island(), { waveInk: 0, waterlines: 0 });
    const coast = svg.split('stroke="#2B2B2B"')[0].split('<path d="').pop() ?? '';
    const xs = Array.from(coast.matchAll(/M([\d.]+) /g), (m) => parseFloat(m[1]));
    expect(Math.min(...xs)).toBeLessThan(40); // west shore present
    expect(Math.max(...xs)).toBeGreaterThan(120); // east shore present
    expect(xs.length).toBeGreaterThan(30); // a ring, not a handful of dots
  });

  it('the engraved sea (Session 7): crests with strong and faint feather combs', () => {
    const svg = waterSvg(island(), { seed: 7, waterlines: 0 });
    // Crest = weight × 1.05 at the locked 0.14 default; feathers at ink depth
    // 0.78 (strong) and × 0.55 (faint) — the artifact's ink formulas.
    expect(svg).toContain('stroke-width="0.15"'); // crest
    expect(svg).toContain('opacity="0.78"'); // strong feathers
    expect(svg).toContain('opacity="0.43"'); // faint under-comb
    expect(svg).toContain(' Q'); // comb strokes are quadratic hair-strokes
  });

  it('wave ink 0 silences the engraved sea', () => {
    const svg = waterSvg(island(), { seed: 7, waveInk: 0, waterlines: 0 });
    expect(svg).not.toContain('stroke-width="0.15"');
    expect(svg).not.toContain(' Q');
  });

  it('the sea reproduces exactly at a seed, and differs across seeds', () => {
    expect(waterSvg(island(), { seed: 42 })).toBe(waterSvg(island(), { seed: 42 }));
    expect(waterSvg(island(), { seed: 42 })).not.toBe(waterSvg(island(), { seed: 43 }));
  });

  it('waterlines march seaward in water ink, thinning and fading', () => {
    const svg = waterSvg(island(), { waterlines: 4, waveInk: 0 });
    const lines = Array.from(
      svg.matchAll(/stroke="#8A7B6A" stroke-width="([\d.]+)" opacity="([\d.]+)"/g),
      (m) => ({ w: parseFloat(m[1]), op: parseFloat(m[2]) }),
    );
    expect(lines.length).toBeGreaterThanOrEqual(3); // far offsets may leave the frame
    for (let i = 1; i < lines.length; i++) {
      expect(lines[i].w).toBeLessThan(lines[i - 1].w);
      expect(lines[i].op).toBeLessThan(lines[i - 1].op);
    }
  });

  it('waterline ink 0 leaves only the coastline', () => {
    const svg = waterSvg(island(), { opacity: 0, waveInk: 0 });
    expect(svg).toContain('stroke="#2B2B2B"'); // coast still there
    expect(svg).not.toContain('#8A7B6A'); // no waterlines
  });

  it('no water treatment rings the enclosed basin', () => {
    // The crater floor is flat zero but landlocked: waterlines derive from the
    // sea mask's distance field, so every waterline stays in the outer sea.
    const svg = waterSvg(crater(), { waterlines: 3 });
    const coords = Array.from(svg.matchAll(/M([\d.]+) ([\d.]+)/g), (m) => ({
      x: parseFloat(m[1]),
      y: parseFloat(m[2]),
    }));
    // No waterline/coast vertex inside the crater bowl (radius < 30 of centre).
    const inside = coords.filter((p) => Math.hypot(p.x - 80, p.y - 80) < 24);
    expect(inside).toEqual([]);
  });
});

describe('coastlineOverlaySvg — the shore reads above the settlements', () => {
  it('is the ink stroke alone, no casing, weight dialable', () => {
    const svg = coastlineOverlaySvg(island(), { coastWeight: 1.1 });
    expect(svg).toContain('stroke="#2B2B2B" stroke-width="1.10"');
    expect(svg).not.toContain('#FDFCF9'); // no cream — it overlays, never erases
    expect((svg.match(/<path /g) ?? []).length).toBe(1);
  });

  it('matches the base coastline geometry and is empty without a coast', () => {
    const overlay = coastlineOverlaySvg(island());
    const base = waterSvg(island(), { waveInk: 0, waterlines: 0 });
    const d = overlay.match(/d="([^"]+)"/)?.[1] ?? 'NO-MATCH';
    expect(d.length).toBeGreaterThan(100);
    expect(base).toContain(d); // the same ring the cased coast draws
    expect(coastlineOverlaySvg(hfFrom(() => 5, 8))).toBe('');
  });
});

describe('the sea tint', () => {
  it('lays the pale blue over the cream sea at the dialed strength, and nothing at zero', () => {
    const cols = 21;
    const rows = 21;
    const field = new Float64Array(cols * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) field[j * cols + i] = Math.max(0, 5 - Math.hypot(i - 10, j - 10));
    /** @type {import('../src/field.js').Heightfield} */
    const hf = { field, cols, rows, cell: 4, width: 80, height: 80, max: 5 };
    const plain = waterSvg(hf, { waveInk: 0 });
    expect(plain).not.toContain('sea-tint');
    const tinted = waterSvg(hf, { waveInk: 0, seaTint: 0.4 });
    expect(tinted).toContain(`<g class="sea-tint" fill="${REGISTER.seaWater}" opacity="0.40" filter="url(#sea-wash)">`);
    expect(tinted).toContain('<filter id="sea-wash"');
    // The wash reaches the drawn coastline, so it covers at least the cream paint-over.
    const cream = (tinted.match(new RegExp(`fill="${REGISTER.paper}"/>`, 'g')) ?? []).length;
    const wash = tinted.slice(tinted.indexOf('class="sea-tint"'));
    const boxes = wash.slice(0, wash.indexOf('</g>')).match(/<rect/g) ?? [];
    expect(boxes.length).toBeGreaterThanOrEqual(cream);
    expect(waterSvg(hf, { waveInk: 0, seaTint: 7 })).toContain('opacity="1.00"');
  });
});

// ── lakesSvg (ho-08.1) ───────────────────────────────────────────────────────

describe('lakesSvg', () => {
  /** A cone island with a lake carved on its flank. */
  const withLake = () => {
    const cols = 81;
    const rows = 81;
    const cell = 4;
    const field = new Float64Array(cols * rows);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        field[j * cols + i] = Math.max(0, 10 * (1 - Math.hypot(i * cell - 160, j * cell - 160) / 150));
      }
    }
    /** @type {import('../src/field.js').Heightfield} */
    const hf = { field, cols, rows, cell, width: 320, height: 320, max: 10 };
    const { water } = computeWater(
      hf,
      { anchor: { x: 160, y: 160 }, peaks: [{ x: 160, y: 160 }], springs: [], seed: 1, refMax: 10, site: { x: 220, y: 160 } },
      { rivers: 1, basinDepth: 0.3, basinRadius: 16 },
    );
    return { hf, water };
  };

  it('paints the lake pale blue, rings it quietly, and cases its shoreline in the fresh-water blue', () => {
    const { hf, water } = withLake();
    const svg = lakesSvg(hf, water.bodies);
    expect(svg).toContain(`<rect`);
    expect(svg).toContain(`fill="${REGISTER.freshWaterFill}"`);
    const casing = svg.lastIndexOf(`stroke="${REGISTER.paper}" stroke-width="2.70"`);
    const shore = svg.lastIndexOf(`stroke="${REGISTER.freshWater}" stroke-width="0.70"`);
    expect(casing).toBeGreaterThan(-1);
    expect(shore).toBeGreaterThan(casing);
    expect(svg).toContain('stroke-width="0.40"'); // the first ring
    // No rings on request; a heavier shore on request.
    const bare = lakesSvg(hf, water.bodies, { rings: 0, weight: 1.2 });
    expect(bare).not.toContain('stroke-width="0.40"');
    expect(bare).toContain('stroke-width="1.20"');
    // More rings than the lake has room for simply stop.
    expect(lakesSvg(hf, water.bodies, { rings: 40 }).length).toBeGreaterThanOrEqual(svg.length);
  });

  it('draws nothing at zero ink, for no bodies, or for a bare low point', () => {
    const { hf, water } = withLake();
    expect(lakesSvg(hf, water.bodies, { ink: 0 })).toBe('');
    expect(lakesSvg(hf, [])).toBe('');
    const lowPoint = { ...water.bodies[0], cells: 1, outline: [] };
    expect(lakesSvg(hf, [lowPoint])).toBe('');
  });
});
