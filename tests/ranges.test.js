import { describe, it, expect } from 'vitest';
import {
  layoutUnit,
  layoutRanges,
  saddleFraction,
  saddlePeaks,
  CLOSENESS_SPREAD,
  SADDLE_DEFAULTS,
} from '../src/ranges.js';
import { buildHeightfield } from '../src/field.js';

/** @param {string} id @param {number} importance @param {'peak'|'sub-peak'} role @param {string|null} [anchorId] @returns {import('../src/ranges.js').RangeMember} */
const member = (id, importance, role, anchorId = null) => ({ id, importance, role, anchorId });

/** The Kanyō shape: a bonded pair — summit + one sub-peak. @returns {import('../src/ranges.js').RangeUnit} */
const bondedPair = () => ({
  id: 'kanyo',
  closeness: 'bonded',
  summitId: 'kanyo',
  members: [member('kanyo', 7, 'peak'), member('kanyo-viewer', 4, 'sub-peak', 'kanyo')],
  children: [],
});

/** The Kekkai shape: a peer family (no summit) with a peak_of cluster. @returns {import('../src/ranges.js').RangeUnit} */
const peerSuite = () => ({
  id: 'kekkai',
  closeness: 'suite',
  summitId: null,
  members: [
    member('sutra', 9, 'peak'),
    member('shodo', 9, 'peak'),
    member('interference', 9, 'peak'),
    member('kiku', 4, 'sub-peak', 'interference'),
    member('voice-dna', 6, 'sub-peak', 'interference'),
  ],
  children: [],
});

/** The Kṣetra-Ops shape: a parent with no direct members holding two children. @returns {import('../src/ranges.js').RangeUnit} */
const parentRange = () => ({
  id: 'kshetra-ops',
  closeness: 'suite',
  summitId: 'palana',
  members: [],
  children: [
    {
      id: 'shojiki',
      closeness: 'suite',
      summitId: 'palana',
      members: [member('palana', 3, 'peak'), member('forteller', 3, 'sub-peak', 'palana')],
      children: [],
    },
    {
      id: 'nen',
      closeness: 'suite',
      summitId: 'hozo',
      members: [member('hozo', 7, 'peak'), member('sage-zfs', 4, 'peak')],
      children: [],
    },
  ],
});

describe('layoutUnit', () => {
  it('is deterministic from (unit, seed) and varies with the seed', () => {
    const a = layoutUnit(bondedPair(), 42);
    const b = layoutUnit(bondedPair(), 42);
    expect([...a.offsets.entries()]).toEqual([...b.offsets.entries()]);
    const c = layoutUnit(bondedPair(), 43);
    expect([...a.offsets.entries()]).not.toEqual([...c.offsets.entries()]);
  });

  it('places the summit at the origin and the sub-peak nested against it', () => {
    const { offsets, connectors } = layoutUnit(bondedPair(), 42);
    expect(offsets.get('kanyo')).toEqual({ x: 0, y: 0 });
    const sub = /** @type {{x:number,y:number}} */ (offsets.get('kanyo-viewer'));
    // Nested: within ~its anchor's radius (12 + 7×8 = 68), never at arm's length.
    expect(Math.hypot(sub.x, sub.y)).toBeLessThan(68);
    expect(connectors).toEqual([{ a: 'kanyo', b: 'kanyo-viewer', grade: 'sub' }]);
  });

  it('a peer family without a summit anchors on the tallest and chains peers along the spine', () => {
    const { offsets, connectors } = layoutUnit(peerSuite(), 7);
    // Tallest by (importance, id): interference (9) ties sutra/shodō, wins on id order.
    expect(offsets.get('interference')).toEqual({ x: 0, y: 0 });
    const peerConns = connectors.filter((c) => c.grade === 'suite');
    expect(peerConns).toHaveLength(2); // sutra and shodō each chain inward
    for (const c of peerConns) expect(c.a === 'interference' || offsets.has(c.a)).toBe(true);
  });

  it('peak_of sub-peaks cluster against their named sibling, not the layout summit', () => {
    const { offsets, connectors } = layoutUnit(peerSuite(), 7);
    const subs = connectors.filter((c) => c.grade === 'sub');
    expect(subs.map((c) => c.a)).toEqual(['interference', 'interference']);
    const anchor = /** @type {{x:number,y:number}} */ (offsets.get('interference'));
    for (const c of subs) {
      const s = /** @type {{x:number,y:number}} */ (offsets.get(c.b));
      expect(Math.hypot(s.x - anchor.x, s.y - anchor.y)).toBeLessThan(84); // within the anchor's footprint
    }
  });

  it('closeness drives the peer gap — bonded binds tighter than suite', () => {
    /** @param {'bonded'|'suite'} closeness */
    const gapAt = (closeness) => {
      const { offsets } = layoutUnit(
        {
          id: 'pair',
          closeness,
          summitId: 'a',
          members: [member('a', 6, 'peak'), member('b', 5, 'peak')],
          children: [],
        },
        11,
      );
      const b = /** @type {{x:number,y:number}} */ (offsets.get('b'));
      return Math.hypot(b.x, b.y);
    };
    expect(gapAt('bonded')).toBeLessThan(gapAt('suite'));
    expect(CLOSENESS_SPREAD.bonded).toBeLessThan(CLOSENESS_SPREAD.kindred);
  });

  it('lays out child ranges as offset groups with no connector crossing the parent boundary', () => {
    const { offsets, connectors, extent } = layoutUnit(parentRange(), 5);
    // All four child members placed; the two groups sit apart.
    for (const id of ['palana', 'forteller', 'hozo', 'sage-zfs']) expect(offsets.has(id)).toBe(true);
    const palana = /** @type {{x:number,y:number}} */ (offsets.get('palana'));
    const hozo = /** @type {{x:number,y:number}} */ (offsets.get('hozo'));
    expect(Math.hypot(palana.x - hozo.x, palana.y - hozo.y)).toBeGreaterThan(40);
    // Connectors stay within each child: shōjiki's sub tie and nen's peer tie.
    expect(connectors).toHaveLength(2);
    const pairs = connectors.map((c) => [c.a, c.b].sort().join('|')).sort();
    expect(pairs).toEqual(['forteller|palana', 'hozo|sage-zfs']);
    expect(extent).toBeGreaterThan(0);
  });
});

describe('layoutRanges', () => {
  const singles = [
    { id: 'satori', importance: 5 },
    { id: 'pink-teaming', importance: 8 },
  ];

  it('places every member and single, deterministically from the seed', () => {
    const a = layoutRanges([bondedPair(), peerSuite()], singles, 42, {});
    const b = layoutRanges([bondedPair(), peerSuite()], singles, 42, {});
    expect([...a.pos.entries()]).toEqual([...b.pos.entries()]);
    for (const id of ['kanyo', 'kanyo-viewer', 'sutra', 'shodo', 'interference', 'kiku', 'voice-dna', 'satori', 'pink-teaming']) {
      expect(a.pos.has(id)).toBe(true);
    }
    expect(a.connectors.length).toBe(5); // 1 kanyo sub + 2 kekkai peers + 2 kekkai subs
  });

  it('keeps a range together: members sit nearer their own centroid than the field diagonal', () => {
    const { pos } = layoutRanges([peerSuite()], singles, 42, {});
    const ids = ['sutra', 'shodo', 'interference', 'kiku', 'voice-dna'];
    const pts = ids.map((id) => /** @type {{x:number,y:number}} */ (pos.get(id)));
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    for (const p of pts) expect(Math.hypot(p.x - cx, p.y - cy)).toBeLessThan(220);
  });

  it('keeps cluster centers clear of furniture reserves', () => {
    const reserves = [{ x: 700, y: 0, w: 300, h: 220 }];
    const { pos } = layoutRanges([bondedPair()], [], 1234, { reserves });
    const summit = /** @type {{x:number,y:number}} */ (pos.get('kanyo'));
    // The center standoff includes the cluster extent; the summit itself never
    // seats inside the reserve.
    const inside =
      summit.x >= reserves[0].x &&
      summit.x <= reserves[0].x + reserves[0].w &&
      summit.y >= reserves[0].y &&
      summit.y <= reserves[0].y + reserves[0].h;
    expect(inside).toBe(false);
  });
});

describe('saddleFraction — the closeness ladder', () => {
  it('orders sub > bonded > shared-code > suite > kindred (0)', () => {
    const sub = saddleFraction('sub');
    const bonded = saddleFraction('bonded');
    const shared = saddleFraction('shared-code');
    const suite = saddleFraction('suite');
    expect(sub).toBeGreaterThan(bonded);
    expect(bonded).toBeGreaterThan(shared);
    expect(shared).toBeGreaterThan(suite);
    expect(suite).toBeGreaterThan(0);
    expect(saddleFraction('kindred')).toBe(0);
  });

  it('reads the dials over the defaults', () => {
    expect(saddleFraction('suite', { saddleSuite: 0.5 })).toBe(0.5);
    expect(saddleFraction('bonded', {})).toBe(SADDLE_DEFAULTS.saddleBonded);
  });
});

describe('saddlePeaks', () => {
  const standing = new Map([
    ['a', { x: 100, y: 100, amplitude: 8 }],
    ['b', { x: 200, y: 100, amplitude: 5 }],
    ['sunk', { x: 300, y: 100, amplitude: 0 }],
  ]);

  it('bridges a standing pair at the midpoint, height from the lower summit', () => {
    const [s] = saddlePeaks([{ a: 'a', b: 'b', grade: 'bonded' }], standing);
    expect(s.x).toBe(150);
    expect(s.y).toBe(100);
    expect(s.amplitude).toBeCloseTo(SADDLE_DEFAULTS.saddleBonded * 5);
    expect(s.radius).toBeCloseTo(100 * SADDLE_DEFAULTS.saddleWidth);
    expect(s.id).toBe('saddle:a|b');
    expect(s.importance).toBe(0);
  });

  it('skips pairs with a missing or not-yet-risen endpoint (mid-emergence, filtered)', () => {
    expect(saddlePeaks([{ a: 'a', b: 'ghost', grade: 'bonded' }], standing)).toEqual([]);
    expect(saddlePeaks([{ a: 'a', b: 'sunk', grade: 'bonded' }], standing)).toEqual([]);
  });

  it('skips kindred entirely — scattered hills never join', () => {
    expect(saddlePeaks([{ a: 'a', b: 'b', grade: 'kindred' }], standing)).toEqual([]);
  });

  it('raises the col in the heightfield — the shared contours pinch instead of parting', () => {
    const pair = [
      { id: 'a', importance: 7, amplitude: 7, x: 420, y: 300 },
      { id: 'b', importance: 6, amplitude: 6, x: 560, y: 300 },
    ];
    const opts = { width: 1000, height: 620, cell: 4, noiseWeight: 0 };
    const sample = (/** @type {import('../src/field.js').Heightfield} */ hf) => {
      const i = Math.round(490 / hf.cell);
      const j = Math.round(300 / hf.cell);
      return hf.field[j * hf.cols + i];
    };
    const apart = sample(buildHeightfield(pair, 9, opts));
    const bridged = sample(
      buildHeightfield(
        [
          ...pair,
          ...saddlePeaks(
            [{ a: 'a', b: 'b', grade: 'bonded' }],
            new Map(pair.map((p) => [p.id, p])),
          ),
        ],
        9,
        opts,
      ),
    );
    expect(bridged).toBeGreaterThan(apart);
    // The col holds meaningfully high — a massif, not a taller gap.
    expect(bridged - apart).toBeGreaterThan(0.5);
  });
});

describe('layoutRanges — the strict keep-out (ho-08.3)', () => {
  const units = [bondedPair(), peerSuite()];
  const singles = [
    { id: 's1', importance: 6 },
    { id: 's2', importance: 4 },
    { id: 's3', importance: 2 },
  ];
  const keepOut = [{ x: 300, y: 0, w: 360, h: 300 }];
  const pad = 70;

  it('without one the scatter is what it was, and reports itself clear', () => {
    const plain = layoutRanges(units, singles, 12345);
    expect(plain.clear).toBe(true);
    expect(layoutRanges(units, singles, 12345, { keepOut: [] }).pos).toEqual(plain.pos);
  });

  it('keeps every member\'s summit, not only a cluster\'s center, clear of the keep-out by the pad', () => {
    for (const seed of [12345, 7, 2026, 1, 42]) {
      const layout = layoutRanges(units, singles, seed, { keepOut, keepOutPad: pad });
      expect(layout.clear).toBe(true);
      expect(layout.pos.size).toBe(units[0].members.length + units[1].members.length + singles.length);
      const r = keepOut[0];
      for (const [id, p] of layout.pos) {
        const out = p.x < r.x - pad || p.x > r.x + r.w + pad || p.y < r.y - pad || p.y > r.y + r.h + pad;
        expect(out, `${id} at (${p.x.toFixed(0)}, ${p.y.toFixed(0)}) is inside the keep-out (seed ${seed})`).toBe(true);
      }
    }
  });

  it('reports the scatter not clear when an item has no legal seat anywhere', () => {
    const layout = layoutRanges(units, singles, 5, { keepOut: [{ x: 0, y: 0, w: 1000, h: 620 }], keepOutPad: 0 });
    expect(layout.clear).toBe(false);
    expect(layout.pos.size).toBe(units[0].members.length + units[1].members.length + singles.length); // still seated, somewhere
  });
});
