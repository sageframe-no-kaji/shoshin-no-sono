import { describe, it, expect } from 'vitest';
import {
  growSettlement,
  blocksExtent,
  revealedBlocks,
  townSeat,
  sampleField,
  gradient,
  seatDownhill,
  sizeBand,
  deform,
  clusterSeats,
  partitionBoroughs,
  boroughSeat,
  boroughSeatWhere,
  addOpenLandmarks,
  bodyRadius,
  spreadSeats,
  footprintPoints,
  footprintGap,
  blocksOverlap,
  mountainTops,
  heightOnMountain,
  drawnGap,
  drawnCorners,
  SETTLEMENT_GRAMMAR,
} from '../src/settlements.js';

/**
 * Build a Heightfield from a value function over grid indices.
 * @param {number} cols @param {number} rows @param {number} cell
 * @param {(i: number, j: number) => number} fn
 * @returns {import('../src/field.js').Heightfield}
 */
const grid = (cols, rows, cell, fn) => {
  const field = new Float64Array(cols * rows);
  let max = 0;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const v = fn(i, j);
      field[j * cols + i] = v;
      if (v > max) max = v;
    }
  return { field, cols, rows, cell, width: (cols - 1) * cell, height: (rows - 1) * cell, max };
};

const flat = grid(11, 11, 10, () => 1); // constant — zero gradient everywhere
const rampX = grid(11, 11, 10, (i) => i); // rises with x → gradient.x = 1/cell, gradient.y = 0
// A cone peaking at the centre (i=j=5): height falls off radially.
const cone = grid(11, 11, 10, (i, j) => 10 - Math.hypot(i - 5, j - 5));

describe('growSettlement — the four sizes', () => {
  it('grows a hamlet (loose scatter) deterministically', () => {
    const a = growSettlement(0, 42);
    expect(a.blocks.length).toBeGreaterThanOrEqual(2);
    expect(growSettlement(0, 42)).toEqual(a);
  });

  it('grows each band and the extent is positive', () => {
    for (let level = 0; level <= 3; level++) {
      const s = growSettlement(level, 7);
      expect(s.blocks.length).toBeGreaterThan(0);
      expect(s.extent).toBeGreaterThan(0);
    }
  });

  it('a city carries exactly one terracotta landmark; smaller settlements carry none', () => {
    const city = growSettlement(3, 2826);
    expect(city.blocks.filter((b) => b.terra)).toHaveLength(1);
    [0, 1, 2].forEach((level) => {
      expect(growSettlement(level, 2826).blocks.some((b) => b.terra)).toBe(false);
    });
  });

  it('density scales the building count up', () => {
    const sparse = growSettlement(2, 99, { density: 1 });
    const dense = growSettlement(2, 99, { density: 3 });
    expect(dense.blocks.length).toBeGreaterThanOrEqual(sparse.blocks.length);
  });

  it('different seeds give different towns', () => {
    expect(growSettlement(2, 1)).not.toEqual(growSettlement(2, 2));
  });
});

describe('blocksExtent', () => {
  it('is the max corner radius', () => {
    // one 10×10 block at the origin → corner at (5,5), radius √50 ≈ 7.07
    expect(blocksExtent([{ x: 0, y: 0, w: 10, h: 10, a: 0 }])).toBeCloseTo(Math.hypot(5, 5));
  });

  it('is zero for no blocks', () => {
    expect(blocksExtent([])).toBe(0);
  });
});

describe('townSeat — blended barycenter', () => {
  const centroid = { x: 100, y: 100 };

  it('seats an unanchored town at the centroid', () => {
    expect(townSeat([], centroid)).toEqual(centroid);
  });

  it('seats a fully-anchored town at its barycenter', () => {
    const seat = townSeat([{ pos: { x: 300, y: 100 }, strength: 5 }], centroid, { strengthFull: 4 });
    expect(seat.x).toBeCloseTo(300); // anchorWeight clamps to 1 → barycenter
    expect(seat.y).toBeCloseTo(100);
  });

  it('blends toward the centroid for a partially-anchored town', () => {
    // strength 2 of strengthFull 4 → anchorWeight 0.5 → halfway centroid↔anchor
    const seat = townSeat([{ pos: { x: 300, y: 100 }, strength: 2 }], centroid, { strengthFull: 4 });
    expect(seat.x).toBeCloseTo(200);
  });

  it('biases the direction toward the strength-3 anchor (p > 1)', () => {
    const anchors = [
      { pos: { x: 0, y: 0 }, strength: 3 },
      { pos: { x: 100, y: 0 }, strength: 2 },
    ];
    const linear = townSeat(anchors, centroid, { anchorBias: 1, strengthFull: 5 });
    const biased = townSeat(anchors, centroid, { anchorBias: 2, strengthFull: 5 });
    // both fully anchored (Σ=5); the biased seat sits closer to the strength-3 anchor at x=0
    expect(biased.x).toBeLessThan(linear.x);
  });
});

describe('sampleField / gradient', () => {
  it('bilinearly samples the field', () => {
    expect(sampleField(rampX, 0, 0)).toBeCloseTo(0);
    expect(sampleField(rampX, 50, 0)).toBeCloseTo(5); // x/cell = 5
    expect(sampleField(rampX, 25, 0)).toBeCloseTo(2.5); // between i=2 and i=3
  });

  it('reports the gradient direction and slope', () => {
    const g = gradient(rampX, 50, 50);
    expect(g.x).toBeCloseTo(0.1); // rises 1 per cell of 10px
    expect(g.y).toBeCloseTo(0);
  });

  it('reports a near-zero gradient on a flat field', () => {
    const g = gradient(flat, 50, 50);
    expect(Math.hypot(g.x, g.y)).toBeCloseTo(0);
  });
});

describe('seatDownhill', () => {
  it('steps off the summit toward lower ground', () => {
    // on the cone, the summit is the centre (50,50); a seat just east of it...
    const seat = { x: 60, y: 50 };
    const moved = seatDownhill(seat, cone, 20);
    expect(moved.x).toBeGreaterThan(seat.x); // pushed further east (downhill, away from centre)
  });

  it('leaves a seat on flat ground unchanged', () => {
    expect(seatDownhill({ x: 50, y: 50 }, flat, 20)).toEqual({ x: 50, y: 50 });
  });

  it('a floor stops the descent at the waterline (ho-08 datum)', () => {
    // rampX rises 0.1/px along +x; downhill runs toward -x.
    const unfloored = seatDownhill({ x: 50, y: 50 }, rampX, 30);
    const floored = seatDownhill({ x: 50, y: 50 }, rampX, 30, 4);
    expect(unfloored.x).toBeLessThan(30); // free descent runs the full budget
    expect(floored.x).toBeGreaterThan(40); // stops where the next step would sink below elev 4
  });
});

describe('sizeBand', () => {
  it('counts the thresholds the weight clears', () => {
    expect(sizeBand(0)).toBe(0); // hamlet
    expect(sizeBand(0.8)).toBe(1); // village (≥0.7)
    expect(sizeBand(1.6)).toBe(2); // town (≥1.5)
    expect(sizeBand(1.8)).toBe(3); // city (≥1.7)
  });

  it('honors custom thresholds', () => {
    expect(sizeBand(1.0, [2, 3, 4])).toBe(0);
    expect(sizeBand(3.5, [2, 3, 4])).toBe(2);
  });
});

describe('deform — place-then-deform', () => {
  const blocks = [
    { x: 0, y: 0, w: 8, h: 8, a: 0 },
    { x: 20, y: 0, w: 8, h: 8, a: 0 },
  ];

  it('leaves a town on flat ground unchanged', () => {
    expect(deform(blocks, flat, { x: 50, y: 50 })).toEqual(blocks);
  });

  it('rotates the growth axis onto the contour on a slope', () => {
    // rampX gradient points along +x; the contour is perpendicular (±y), so the
    // axis rotates ~90° and a block grown along +x lands along ±y.
    const out = deform(blocks, rampX, { x: 50, y: 50 }, { contourFollow: 0 });
    expect(out[1].a).not.toBeCloseTo(0); // angle picked up the contour orientation
    expect(Math.abs(out[1].x)).toBeLessThan(Math.abs(out[1].y)); // axis now runs in y
  });

  it('is deterministic', () => {
    expect(deform(blocks, cone, { x: 60, y: 50 })).toEqual(deform(blocks, cone, { x: 60, y: 50 }));
  });

  it('relaxes overlapping blocks apart', () => {
    // two 8×8 blocks centred 3px apart overlap heavily; on a flat field the
    // affine is identity, so the relaxation pass is what must separate them
    const clashing = [
      { x: 0, y: 0, w: 8, h: 8, a: 0 },
      { x: 3, y: 0, w: 8, h: 8, a: 0 },
    ];
    const out = deform(clashing, flat, { x: 50, y: 50 });
    const sep = Math.hypot(out[0].x - out[1].x, out[0].y - out[1].y);
    expect(sep).toBeGreaterThan(3); // pushed further apart than they started
  });

  it('holds the terracotta landmark fixed while fabric relaxes around it', () => {
    // landmark first, then landmark second — the terra block must not move either way
    const terraFirst = deform(
      [
        { x: 0, y: 0, w: 12, h: 8, a: 0, terra: true },
        { x: 2, y: 0, w: 8, h: 8, a: 0 },
      ],
      flat,
      { x: 50, y: 50 },
    );
    expect([terraFirst[0].x, terraFirst[0].y]).toEqual([0, 0]);
    expect(Math.abs(terraFirst[1].x)).toBeGreaterThan(2);

    const terraSecond = deform(
      [
        { x: 2, y: 0, w: 8, h: 8, a: 0 },
        { x: 0, y: 0, w: 12, h: 8, a: 0, terra: true },
      ],
      flat,
      { x: 50, y: 50 },
    );
    expect([terraSecond[1].x, terraSecond[1].y]).toEqual([0, 0]);
    expect(Math.abs(terraSecond[0].x)).toBeGreaterThan(2);
  });
});

describe('revealedBlocks — house-by-house construction (ho-07.6)', () => {
  /** @type {import('../src/settlements.js').Block[]} */
  const city = [
    { x: 0, y: 0, w: 12, h: 8, a: 0, terra: true }, // cathedral, declared first
    { x: 10, y: 0, w: 6, h: 6, a: 0 },
    { x: 20, y: 0, w: 6, h: 6, a: 0 },
    { x: 30, y: 0, w: 6, h: 6, a: 0 },
  ];

  it('reveals nothing at 0 and everything at 1', () => {
    expect(revealedBlocks(city, 0)).toEqual([]);
    expect(revealedBlocks(city, 1)).toHaveLength(4);
  });

  it('builds houses first and the cathedral strictly last', () => {
    // three houses, then the cathedral — never the reverse
    const order = [0.25, 0.5, 0.75, 1].map((f) => revealedBlocks(city, f).map((b) => !!b.terra));
    expect(order).toEqual([[false], [false, false], [false, false, false], [false, false, false, true]]);
  });

  it('the cathedral only appears once every house stands', () => {
    const justBeforeFull = revealedBlocks(city, 0.74); // round(0.74*4)=3 → houses only
    expect(justBeforeFull.some((b) => b.terra)).toBe(false);
    expect(justBeforeFull).toHaveLength(3);
  });

  it('clamps out-of-range fractions', () => {
    expect(revealedBlocks(city, -1)).toEqual([]);
    expect(revealedBlocks(city, 2)).toHaveLength(4);
  });

  it('handles a cathedral-less hamlet (no terra block)', () => {
    const hamlet = [
      { x: 0, y: 0, w: 6, h: 6, a: 0 },
      { x: 8, y: 0, w: 6, h: 6, a: 0 },
    ];
    expect(revealedBlocks(hamlet, 0.5)).toHaveLength(1);
    expect(revealedBlocks(hamlet, 1)).toHaveLength(2);
  });
});

describe('merging and boroughs (ho-08.2)', () => {
  /** @param {number} x @param {number} y @param {object} [extra] */
  const blk = (x, y, extra = {}) => ({ x, y, w: 4, h: 4, a: 0, ...extra });

  it('clusterSeats groups seats closer than the gap, and chains', () => {
    const seats = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 20, y: 0 }, { x: 40, y: 0 }, { x: 100, y: 10 }];
    expect(clusterSeats(seats, 25)).toEqual([0, 1, 0, 0, 1]);
  });

  it('clusterSeats with a zero gap merges nothing, even identical seats', () => {
    expect(clusterSeats([{ x: 5, y: 5 }, { x: 5, y: 5 }], 0)).toEqual([0, 1]);
  });

  it('clusterSeats joins linked seats whatever their distance', () => {
    const seats = [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 900, y: 0 }];
    expect(clusterSeats(seats, 25, [[2, 0]])).toEqual([0, 1, 0]);
  });

  it('partitionBoroughs gives each building to the nearest member', () => {
    const blocks = [blk(-10, 0), blk(-8, 2), blk(10, 0), blk(9, -3)];
    const parts = partitionBoroughs(blocks, [{ x: -10, y: 0 }, { x: 10, y: 0 }]);
    expect(parts.map((p) => p.length)).toEqual([2, 2]);
    expect(parts[0].every((b) => b.x < 0)).toBe(true);
  });

  it('landmarks stay with the lead wherever they stand', () => {
    const blocks = [blk(10, 0, { terra: true }), blk(-10, 0), blk(11, 0), blk(12, 1, { terra: true, open: true })];
    const parts = partitionBoroughs(blocks, [{ x: -10, y: 0 }, { x: 10, y: 0 }]);
    expect(parts[0].filter((b) => b.terra)).toHaveLength(2);
    expect(parts[1].some((b) => b.terra)).toBe(false);
  });

  it('a member with no building takes the nearest spare one', () => {
    const blocks = [blk(0, 0), blk(1, 0), blk(2, 0)];
    const parts = partitionBoroughs(blocks, [{ x: 0, y: 0 }, { x: 0.4, y: 0 }, { x: 50, y: 0 }]);
    expect(parts.every((p) => p.length >= 1)).toBe(true);
    expect(parts[2][0].x).toBe(2);
  });

  it('with fewer buildings than members someone goes without, and nothing throws', () => {
    const parts = partitionBoroughs([blk(0, 0)], [{ x: 0, y: 0 }, { x: 9, y: 0 }]);
    expect(parts.map((p) => p.length)).toEqual([1, 0]);
    expect(partitionBoroughs([blk(0, 0)], [])).toEqual([]);
  });

  it('the lane clears buildings on a boundary but never a last building or the landmark', () => {
    const blocks = [blk(-10, 0), blk(-0.5, 0), blk(0.5, 5, { terra: true }), blk(10, 0)];
    const parts = partitionBoroughs(blocks, [{ x: -10, y: 0 }, { x: 10, y: 0 }], 4);
    expect(parts[0].map((b) => b.x)).toEqual([-10, 0.5]); // the boundary house went; the landmark stayed
    const only = partitionBoroughs([blk(-0.5, 0), blk(10, 0)], [{ x: -10, y: 0 }, { x: 10, y: 0 }], 4);
    expect(only[0]).toHaveLength(1); // its last building is kept
  });

  it('boroughSeat seats a borough on its most central building and re-bases', () => {
    const { seat, blocks } = boroughSeat([blk(10, 0), blk(12, 0), blk(20, 0)], { x: 100, y: 50 });
    expect(seat).toEqual({ x: 112, y: 50 });
    expect(blocks.map((b) => b.x)).toEqual([-2, 0, 8]);
    expect(boroughSeat([], { x: 3, y: 4 })).toEqual({ seat: { x: 3, y: 4 }, blocks: [] });
  });

  it('boroughSeatWhere seats a borough only on a building standing where it is allowed (review F9)', () => {
    const blocks = [blk(10, 0), blk(12, 0), blk(20, 0)];
    const origin = { x: 100, y: 50 };
    // Asked nothing, it is boroughSeat.
    expect(boroughSeatWhere(blocks, origin)).toEqual(boroughSeat(blocks, origin));
    // The central building (112) is not allowed: the most central of the rest.
    expect(boroughSeatWhere(blocks, origin, [], 0, (p) => p.x !== 112)?.seat).toEqual({ x: 110, y: 50 });
    // Clear of other seats among the allowed ones only; or as clear as they go.
    expect(boroughSeatWhere(blocks, origin, [{ x: 108, y: 50 }], 3, (p) => p.x < 115)?.seat).toEqual({ x: 112, y: 50 });
    expect(boroughSeatWhere(blocks, origin, [{ x: 111, y: 50 }], 50, (p) => p.x > 115)?.seat).toEqual({ x: 120, y: 50 });
    // No building where a seat may stand: no seat.
    expect(boroughSeatWhere(blocks, origin, [], 0, () => false)).toBeNull();
    expect(boroughSeatWhere([], { x: 3, y: 4 }, [], 0, () => false)).toEqual({ seat: { x: 3, y: 4 }, blocks: [] });
  });

  it('boroughSeat keeps clear of other seats, or as clear as its buildings allow', () => {
    const blocks = [blk(10, 0), blk(12, 0), blk(20, 0)];
    const origin = { x: 100, y: 50 };
    // the central building (112) is 2 px from a neighbour's seat — the next most central clear one is taken
    expect(boroughSeat(blocks, origin, [{ x: 114, y: 50 }], 5).seat).toEqual({ x: 120, y: 50 });
    // nothing is 50 px clear — the farthest building is taken
    expect(boroughSeat(blocks, origin, [{ x: 121, y: 50 }], 50).seat).toEqual({ x: 110, y: 50 });
  });

  it('addOpenLandmarks raises spaced, outlined landmarks and clears the houses crowding them', () => {
    const u = SETTLEMENT_GRAMMAR.unit;
    const blocks = [blk(0, 0, { terra: true }), blk(3 * u, 0), blk(3 * u + 2, 2), blk(-3 * u, 0), blk(0, 3 * u), blk(40 * u, 0)];
    const out = addOpenLandmarks(blocks, 2);
    const raised = out.filter((b) => b.terra && b.open);
    expect(raised).toHaveLength(2);
    expect(Math.hypot(raised[0].x - raised[1].x, raised[0].y - raised[1].y)).toBeGreaterThanOrEqual(3 * u);
    expect(out.some((b) => b.x === 3 * u + 2)).toBe(false); // the crowding neighbour went
    expect(out.filter((b) => b.terra && !b.open)).toHaveLength(1); // the capital's own stands
    expect(out.some((b) => b.x === 40 * u)).toBe(true);
  });

  it('addOpenLandmarks raises none for a count of 0, and only as many as there are houses', () => {
    const blocks = [blk(0, 0, { terra: true }), blk(20, 0)];
    expect(addOpenLandmarks(blocks, 0)).toBe(blocks);
    expect(addOpenLandmarks(blocks, 3).filter((b) => b.open)).toHaveLength(1);
  });

  it('partitionBoroughs gives a larger member more of the town', () => {
    const blocks = [-9, -6, -3, 0, 3, 6, 9].map((x) => blk(x, 0));
    const pts = [{ x: -10, y: 0 }, { x: 10, y: 0 }];
    expect(partitionBoroughs(blocks, pts).map((p) => p.length)).toEqual([4, 3]);
    expect(partitionBoroughs(blocks, pts, 0, [3, 1]).map((p) => p.length)).toEqual([5, 2]);
  });

  it('footprintPoints samples the drawn rectangle: corners, edge midpoints, centre — scaled and turned', () => {
    const pts = footprintPoints({ x: 10, y: 20, w: 8, h: 4, a: 0 }, 0.5);
    expect(pts).toHaveLength(9);
    expect(pts).toContainEqual({ x: 8, y: 19 }); // a corner of the 4 × 2 drawn block
    expect(pts).toContainEqual({ x: 12, y: 21 });
    expect(pts).toContainEqual({ x: 10, y: 19 }); // an edge midpoint
    expect(pts).toContainEqual({ x: 10, y: 20 }); // the centre
    // Turned a quarter: the long side runs down the page.
    const turned = footprintPoints({ x: 0, y: 0, w: 8, h: 4, a: 90 });
    expect(Math.max(...turned.map((p) => Math.abs(p.y)))).toBeCloseTo(4);
    expect(Math.max(...turned.map((p) => Math.abs(p.x)))).toBeCloseTo(2);
    // A finer step adds samples and keeps the corners.
    const fine = footprintPoints({ x: 0, y: 0, w: 8, h: 4, a: 0 }, 1, 1);
    expect(fine).toHaveLength(9 * 5);
    expect(fine).toContainEqual({ x: -4, y: -2 });
    expect(fine).toContainEqual({ x: 4, y: 2 });
  });

  it('footprintGap measures from the drawn rectangle to a line, and is 0 where the line crosses it', () => {
    const b = { x: 0, y: 0, w: 8, h: 4, a: 0 };
    // A line passing 3 px beyond the right-hand side.
    expect(footprintGap(b, 1, [{ x: 7, y: -50 }, { x: 7, y: 50 }])).toBeCloseTo(3);
    // The same line against the block drawn at half size: 5 px away.
    expect(footprintGap(b, 0.5, [{ x: 7, y: -50 }, { x: 7, y: 50 }])).toBeCloseTo(5);
    // A line through the block between its sample points — no corner, midpoint or centre is near it.
    expect(footprintGap(b, 1, [{ x: 2, y: -50 }, { x: 2.2, y: 50 }])).toBe(0);
    // A line that ends inside the block, and one that lies along its axis.
    expect(footprintGap(b, 1, [{ x: 1, y: 1 }, { x: 30, y: 1 }])).toBe(0);
    expect(footprintGap(b, 1, [{ x: -30, y: 0 }, { x: 30, y: 0 }])).toBe(0);
    // Parallel and outside: the slab test must not call it a crossing.
    expect(footprintGap(b, 1, [{ x: -30, y: 5 }, { x: 30, y: 5 }])).toBeCloseTo(3);
    // A slanted line off a corner: the corner is the nearest point.
    expect(footprintGap(b, 1, [{ x: 4, y: 6 }, { x: 8, y: 2 }])).toBeCloseTo(Math.SQRT2 * 2);
    // Turned 90°, the block is 4 wide: the line at x = 7 is 5 px off.
    expect(footprintGap({ ...b, a: 90 }, 1, [{ x: 7, y: -50 }, { x: 7, y: 50 }])).toBeCloseTo(5);
    // A single point, and no line at all.
    expect(footprintGap(b, 1, [{ x: 4, y: 12 }])).toBeCloseTo(10);
    expect(footprintGap(b, 1, [])).toBe(Infinity);
  });

  it('blocksOverlap tells touching buildings from clear ones', () => {
    expect(blocksOverlap(blk(0, 0), blk(1, 0))).toBe(true);
    expect(blocksOverlap(blk(0, 0), blk(40, 0))).toBe(false);
  });

  it('bodyRadius is the body of the town, not its farthest stray', () => {
    expect(bodyRadius([])).toBe(0);
    const town = [blk(3, 0), blk(-3, 0), blk(0, 3), blk(0, -3)];
    expect(bodyRadius(town)).toBeCloseTo(5);
    expect(bodyRadius([...town, ...town, ...town, blk(60, 0)])).toBeLessThan(25);
  });

  it('spreadSeats moves two crowded towns apart, the lighter one farther', () => {
    const out = spreadSeats([{ x: 0, y: 0 }, { x: 10, y: 0 }], () => 40, [3, 1], [false, false], 100);
    expect(out[1].x - out[0].x).toBeCloseTo(40);
    expect(Math.abs(out[0].x)).toBeLessThan(Math.abs(out[1].x - 10));
  });

  // Review F3 — the river wins: a town with a rail keeps to it.
  it('spreadSeats: a free town gives all the way to a railed one, which does not move', () => {
    /** @param {{x:number,y:number}} p */
    const rail = (p) => ({ x: p.x, y: 0 });
    const out = spreadSeats([{ x: 0, y: 0 }, { x: 10, y: 0 }], () => 40, [1, 9], [false, false], 100, undefined, [rail, null]);
    expect(out[0]).toEqual({ x: 0, y: 0 }); // lighter, and still it stays: it is on its river
    expect(out[1].x).toBeCloseTo(40);
  });

  it('spreadSeats: two railed towns slide apart along the rail and end on it', () => {
    /** @param {{x:number,y:number}} p */
    const rail = (p) => ({ x: p.x, y: 0 });
    const out = spreadSeats([{ x: 0, y: 0 }, { x: 6, y: 0 }], () => 40, [1, 1], [false, false], 100, undefined, [rail, rail]);
    expect(out[0].y).toBe(0);
    expect(out[1].y).toBe(0);
    expect(out[1].x - out[0].x).toBeGreaterThanOrEqual(40 - 0.02);
  });

  it('spreadSeats: a railed town pushed off its rail by a fixed one is set back on it, and slides', () => {
    // The fixed town stands just off the rail, so the push is mostly across it.
    /** @param {{x:number,y:number}} p */
    const rail = (p) => ({ x: p.x, y: 0 });
    const out = spreadSeats([{ x: 0, y: 12 }, { x: 5, y: 0 }], () => 40, [1, 1], [true, false], 200, undefined, [null, rail]);
    expect(out[0]).toEqual({ x: 0, y: 12 });
    expect(out[1].y).toBe(0);
    expect(Math.hypot(out[1].x, out[1].y - 12)).toBeGreaterThanOrEqual(40 - 0.02);
  });

  it('spreadSeats: a railed town with nowhere on its rail to go stays put, crowded', () => {
    const seats = [{ x: 0, y: 0 }, { x: 10, y: 0 }];
    // No bank there at all.
    expect(spreadSeats(seats, () => 40, [1, 1], [true, false], 100, undefined, [null, () => null])[1]).toEqual({ x: 10, y: 0 });
    // A rail that would carry it past the cap on how far a town moves.
    expect(spreadSeats(seats, () => 40, [1, 1], [true, false], 100, undefined, [null, (p) => ({ x: p.x + 500, y: 0 })])[1]).toEqual({ x: 10, y: 0 });
  });

  it('a fixed town never moves; towns already clear are left alone', () => {
    const seats = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 500, y: 0 }];
    const out = spreadSeats(seats, () => 40, [1, 1, 1], [true, false, false], 100);
    expect(out[0]).toEqual({ x: 0, y: 0 });
    expect(out[1].x).toBeCloseTo(40);
    expect(out[2]).toEqual({ x: 500, y: 0 });
    expect(spreadSeats(seats.slice(0, 2), () => 40, [1, 1], [true, true], 100)[1]).toEqual({ x: 10, y: 0 });
  });

  it('no town is moved farther than the limit, and towns on one spot are parted', () => {
    const out = spreadSeats([{ x: 0, y: 0 }, { x: 0, y: 0 }], () => 100, [1, 1], [true, false], 30);
    expect(Math.hypot(out[1].x, out[1].y)).toBeCloseTo(30);
  });

  it('each move goes through settle', () => {
    const out = spreadSeats([{ x: 0, y: 0 }, { x: 10, y: 0 }], () => 40, [1, 1], [true, false], 100, (p) => ({ x: p.x, y: 7 }));
    expect(out[1].y).toBe(7);
  });

  it('the limit holds for where settle puts a town, not only for where it was pushed (review F9)', () => {
    const seats = [{ x: 0, y: 0 }, { x: 10, y: 0 }];
    // The push is capped at 30 from (10, 0); settling then steps 12 px farther out. That is past the limit: the town stays.
    const out = spreadSeats(seats, () => 100, [1, 1], [true, false], 30, (p) => ({ x: p.x + 12, y: p.y }));
    expect(out[1]).toEqual({ x: 10, y: 0 });
    // A settle that keeps inside the limit is taken, and is told which town it is settling.
    /** @type {number[]} */
    const asked = [];
    const kept = spreadSeats(seats, () => 100, [1, 1], [true, false], 30, (p, i) => {
      asked.push(i);
      return { x: Math.min(p.x, 35), y: 3 };
    });
    expect(kept[1]).toEqual({ x: 35, y: 3 });
    expect(Math.hypot(kept[1].x - 10, kept[1].y)).toBeLessThanOrEqual(30);
    expect(new Set(asked)).toEqual(new Set([1]));
  });

  it('two towns left on top of one another are parted by drawing one back toward where it started', () => {
    // A fixed town at the origin pushes the middle town east, to the end of
    // its reach (50) — onto a third town, also fixed, that it started 50 px
    // clear of. Crowded is accepted there; standing 0 px apart is not.
    const seats = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 60, y: 0 }];
    const need = (/** @type {number} */ i, /** @type {number} */ j) => (i === 0 || j === 0 ? 200 : 1);
    const crowded = spreadSeats(seats, need, [1, 1, 1], [true, false, true], 50);
    expect(crowded[1]).toEqual({ x: 60, y: 0 });
    const parted = spreadSeats(seats, need, [1, 1, 1], [true, false, true], 50, undefined, [], 12);
    expect(parted[1]).toEqual({ x: 45, y: 0 }); // back by tenths of its move until 12 clear
    expect(parted[0]).toEqual(seats[0]);
    expect(parted[2]).toEqual(seats[2]);
    // With nowhere to stand clear — every step back is still within the floor of a fixed neighbour — they stay.
    const stuck = spreadSeats(seats, need, [1, 1, 1], [true, false, true], 50, undefined, [], 55);
    expect(stuck[1]).toEqual({ x: 60, y: 0 });
    // A railed town is drawn back along its rail; one whose rail has no place for it stays.
    const rail = (/** @type {{x:number,y:number}} */ p) => ({ x: p.x, y: 0 });
    expect(spreadSeats(seats, need, [1, 1, 1], [true, false, true], 50, undefined, [null, rail, null], 12)[1]).toEqual({ x: 45, y: 0 });
    let calls = 0;
    const once = (/** @type {{x:number,y:number}} */ p) => (calls++ === 0 || p.x >= 60 ? { x: 60, y: 0 } : null);
    expect(spreadSeats(seats, need, [1, 1, 1], [true, false, true], 50, undefined, [null, once, null], 12)[1]).toEqual({ x: 60, y: 0 });
  });
});

describe('a city\'s flanking rows (ho-08.45)', () => {
  it('the spike\'s two a side by default: the grammar, and the row count asked for, grow the same city', () => {
    expect(SETTLEMENT_GRAMMAR.rows).toBe(2);
    for (const seed of [1, 42, 777]) expect(growSettlement(3, seed, { grammar: { rows: 2 } })).toEqual(growSettlement(3, seed));
  });

  it('fewer rows, fewer houses — and the cathedral stands at every count', () => {
    for (const seed of [1, 42, 777]) {
      const counts = [2, 1, 0].map((rows) => growSettlement(3, seed, { grammar: { rows } }).blocks);
      expect(counts[1].length).toBeLessThan(counts[0].length);
      expect(counts[2].length).toBeLessThan(counts[1].length);
      for (const blocks of counts) expect(blocks.filter((b) => b.terra)).toHaveLength(1);
    }
  });

  it('touch only the city: a hamlet, a village and a town grow the same at any row count', () => {
    for (const level of [0, 1, 2]) {
      for (const seed of [1, 42, 777]) expect(growSettlement(level, seed, { grammar: { rows: 0 } })).toEqual(growSettlement(level, seed));
    }
  });

  it('at one row a side a city is still larger than a town', () => {
    let city = 0;
    let town = 0;
    for (let seed = 1; seed <= 60; seed++) {
      city += growSettlement(3, seed * 7919, { grammar: { rows: 1 }, density: 2.1 }).blocks.length;
      town += growSettlement(2, seed * 7919, { density: 1.9 }).blocks.length;
    }
    expect(city).toBeGreaterThan(1.5 * town);
  });
});

describe('how high up its mountain (ho-08.45)', () => {
  // Two cones on a sea-level plain: a tall one (10) at x 40 and a low one (4) at x 140, with a bump on the tall one's flank.
  const cone = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ cx, /** @type {number} */ h) => Math.max(0, h - Math.hypot(x - cx, y - 40) / 4);
  const bump = (/** @type {number} */ x, /** @type {number} */ y) => 3 * Math.exp(-((x - 60) ** 2 + (y - 40) ** 2) / 8);
  const hf = grid(46, 21, 4, (i, j) => Math.max(cone(i * 4, j * 4, 40, 10) + bump(i * 4, j * 4), cone(i * 4, j * 4, 140, 4)));
  const summits = [{ x: 40, y: 40 }, { x: 140, y: 40 }];
  const tops = mountainTops(hf, summits);

  it('every cell reads the summit of the mountain it stands on', () => {
    expect(tops[10 * 46 + 10]).toBeCloseTo(10, 6); // the tall one's summit cell
    expect(tops[10 * 46 + 35]).toBeCloseTo(4, 6); // the low one's
    expect(tops[10 * 46 + 5]).toBeCloseTo(10, 6); // its west flank
  });

  it('a bump on a flank is not a mountain: the cell climbs to it and reads the summit beside it', () => {
    const k = 10 * 46 + 15;
    for (const n of [k - 1, k + 1, k - 46, k + 46]) expect(hf.field[k]).toBeGreaterThan(hf.field[n]); // a top of its own
    expect(tops[k]).toBeCloseTo(10, 6);
    expect(tops[k + 1]).toBeCloseTo(10, 6);
  });

  it('a fraction of the mountain above the base: 1 on top, half-way half-way, 0 at the shore', () => {
    expect(heightOnMountain(hf, tops, { x: 40, y: 40 }, 0)).toBeCloseTo(1, 6);
    expect(heightOnMountain(hf, tops, { x: 20, y: 40 }, 0)).toBeCloseTo(0.5, 6);
    expect(heightOnMountain(hf, tops, { x: 140, y: 40 }, 0)).toBeCloseTo(1, 6);
    expect(heightOnMountain(hf, tops, { x: 0, y: 40 }, 0)).toBeCloseTo(0, 6);
    // Measured from the coast line, not from zero.
    expect(heightOnMountain(hf, tops, { x: 20, y: 40 }, 2)).toBeCloseTo(3 / 8, 6);
  });

  it('flat ground with nothing above its base reads 0', () => {
    const flat = grid(5, 5, 4, () => 0);
    expect(heightOnMountain(flat, mountainTops(flat, []), { x: 8, y: 8 }, 0)).toBe(0);
  });
});

describe('drawnGap — the paper between two buildings as drawn (ho-08.45)', () => {
  const a = { x: 0, y: 0, w: 10, h: 4, a: 0 };
  it('measures the gap between two drawn rectangles at the page\'s size', () => {
    expect(drawnGap(a, { x: 12, y: 0, w: 10, h: 4, a: 0 }, 1)).toBeCloseTo(2, 12);
    expect(drawnGap(a, { x: 0, y: 5, w: 10, h: 4, a: 0 }, 0.5)).toBeCloseTo(3, 12);
    // Turned a quarter: 4 px long upright, so its foot is at y 8; the first's top is at y 2.
    expect(drawnGap(a, { x: 0, y: 10, w: 4, h: 2, a: 90 }, 1)).toBeCloseTo(6, 12);
  });
  it('is 0 where they overlap, and where one lies inside the other, either way round', () => {
    expect(drawnGap(a, { x: 5, y: 0, w: 10, h: 4, a: 0 }, 1)).toBe(0);
    expect(drawnGap(a, { x: 0, y: 0, w: 2, h: 2, a: 30 }, 1)).toBe(0);
    expect(drawnGap({ x: 0, y: 0, w: 2, h: 2, a: 30 }, a, 1)).toBe(0);
  });
  it('its corners are the drawn rectangle, scaled about its centre and turned', () => {
    const c = drawnCorners({ x: 3, y: 4, w: 4, h: 2, a: 90 }, 0.5);
    expect(c.map((p) => [Math.round(p.x * 1e9) / 1e9, Math.round(p.y * 1e9) / 1e9])).toEqual([[3.5, 3], [3.5, 5], [2.5, 5], [2.5, 3]]);
  });
});
