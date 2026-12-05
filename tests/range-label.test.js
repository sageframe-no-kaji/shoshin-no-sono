import { describe, it, expect } from 'vitest';
import { rangeNameLayer, splitRangeName, archipelagoNameSvg, archipelagoNameBox } from '../src/label-map.js';
import { beaconSvg, BEACON_AMBER } from '../src/beacon-map.js';

/** @type {import('../src/label-map.js').RangeNameOpts} */
const opts = { labelRed: 0, labelGlow: 1, hachure: false, rangeNameScale: 1, rangeNameInk: 0.7 };

const pts = [
  { x: 300, y: 200 },
  { x: 420, y: 240 },
];

describe('splitRangeName', () => {
  it('splits a parenthesized native script off the roman name', () => {
    expect(splitRangeName('Shōjiki (正直)')).toEqual({ roman: 'Shōjiki', native: '正直' });
    expect(splitRangeName('The Ho Range')).toEqual({ roman: 'The Ho Range', native: null });
    expect(splitRangeName('')).toEqual({ roman: '', native: null });
  });
});

describe('rangeNameLayer', () => {
  it('arcs a top-level range name along its spine — letterspaced caps in the second-read ink', () => {
    const svg = rangeNameLayer([{ id: 'kekkai', name: 'Kekkai (結界)', parent: null, pts, childPts: [] }], opts);
    expect(svg).toContain('id="rgn-kekkai"');
    expect(svg).toContain('<textPath href="#rgn-kekkai"');
    expect(svg).toContain('KEKKAI');
    expect(svg).toContain('結界');
    expect(svg).toContain('#8A857C'); // the faint second-read ink, never the label primary
    expect(svg).toContain('letter-spacing:0.32em');
  });

  it('sets a child range name straight beneath its group, and one span name for a parent', () => {
    const layer = rangeNameLayer(
      [
        { id: 'ops', name: 'Kṣetra-Ops', parent: null, pts: [], childPts: pts },
        { id: 'shojiki', name: 'Shōjiki (正直)', parent: 'ops', pts, childPts: [] },
      ],
      opts,
    );
    expect(layer).toContain('KṢETRA-OPS');
    expect(layer).toContain('letter-spacing:0.5em'); // parent: widest-tracked, quietest
    expect(layer).toContain('SHŌJIKI');
    expect(layer).not.toContain('rgn-ops'); // a parent is named once — no arc
    // The child sits beneath the group (y > lowest member), the parent above it.
    const ys = [...layer.matchAll(/y="([\d.]+)"/g)].map((m) => parseFloat(m[1]));
    expect(Math.max(...ys)).toBeGreaterThan(240);
    expect(Math.min(...ys)).toBeLessThan(200);
  });

  it('honors the hide dials and skips ranges with nothing placed', () => {
    expect(rangeNameLayer([{ id: 'x', name: 'X', parent: null, pts, childPts: [] }], { ...opts, rangeNameScale: 0 })).toBe('');
    expect(rangeNameLayer([{ id: 'x', name: 'X', parent: null, pts, childPts: [] }], { ...opts, rangeNameInk: 0 })).toBe('');
    expect(rangeNameLayer([{ id: 'x', name: 'X', parent: null, pts: [], childPts: [] }], opts)).toBe('');
  });

  it('uses the textured glow filter when the hachure layer is on', () => {
    const svg = rangeNameLayer([{ id: 'k', name: 'Kanyō', parent: null, pts, childPts: [] }], { ...opts, hachure: true });
    expect(svg).toContain('filter="url(#lblglow)"');
    expect(svg).not.toContain('paint-order');
  });
});

describe('beaconSvg — range colors (session 10)', () => {
  const base = { beaconOpacity: 1, beaconImportance: 0 };
  /** @type {import('../src/field.js').PositionedPeak} */
  const peak = { id: 'kanyo', importance: 7, amplitude: 7, x: 100, y: 200 };

  it('burns a member beacon in its family color when one is licensed', () => {
    const svg = beaconSvg([peak], { ...base, colors: { kanyo: '#8A6D3B' } });
    expect(svg).toContain('#8A6D3B');
    expect(svg).not.toContain(BEACON_AMBER);
  });

  it('falls back to the default amber for uncolored ranges and rangeless peaks', () => {
    expect(beaconSvg([peak], { ...base, colors: {} })).toContain(BEACON_AMBER);
    expect(beaconSvg([peak], base)).toContain(BEACON_AMBER);
  });
});

describe('rangeNameLayer — eponymous suppression', () => {
  it('says nothing when a member work already carries the range name (Sageframe names both)', () => {
    const svg = rangeNameLayer(
      [{ id: 'sageframe', name: 'Sageframe', parent: null, pts, childPts: [], memberNames: ['Sageframe', 'Keisaku'] }],
      opts,
    );
    expect(svg).toBe('');
  });

  it('still names a range whose members carry different names, case-insensitively matched', () => {
    const named = rangeNameLayer(
      [{ id: 'kekkai', name: 'Kekkai (結界)', parent: null, pts, childPts: [], memberNames: ['Sutra', 'Shodō'] }],
      opts,
    );
    expect(named).toContain('KEKKAI');
    const suppressed = rangeNameLayer(
      [{ id: 'kanyo', name: 'Kanyō', parent: null, pts, childPts: [], memberNames: ['KANYŌ'] }],
      opts,
    );
    expect(suppressed).toBe('');
  });
});

describe('archipelagoNameSvg — the archipelago named on an arc beside its chain (ho-08.3)', () => {
  const nameOpts = { ...opts, rangeNameScale: 1, rangeNameInk: 0.8 };
  const chain = [{ x: 400, y: 580, reach: 24 }, { x: 460, y: 584, reach: 18 }, { x: 510, y: 588, reach: 12 }];
  const bottom = { name: 'the Endeavor Archipelago', region: { x: 300, y: 524, w: 300, h: 96 }, islands: chain };
  /** The arc's start, control and end. @param {string} svg */
  const arc = (svg) => (/d="M([\d.]+) ([\d.]+) Q([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg) ?? []).slice(1).map(Number);

  it('draws nothing without an archipelago, without islands, or with the range names off', () => {
    expect(archipelagoNameSvg(null, nameOpts)).toBe('');
    expect(archipelagoNameSvg({ ...bottom, islands: [] }, nameOpts)).toBe('');
    expect(archipelagoNameSvg(bottom, { ...nameOpts, rangeNameScale: 0 })).toBe('');
    expect(archipelagoNameSvg(bottom, { ...nameOpts, rangeNameInk: 0 })).toBe('');
  });

  it('sets the name in capitals, in the range register, on an arc landward of a chain at the bottom edge, bowing away from it', () => {
    const svg = archipelagoNameSvg(bottom, nameOpts);
    expect(svg).toContain('>THE ENDEAVOR ARCHIPELAGO</textPath>');
    expect(svg).toContain('letter-spacing:0.32em');
    expect(svg).toContain('opacity="0.80"');
    const [x0, y0, cx, cy, x3, y3] = arc(svg);
    expect(y0).toBe(y3);
    expect(y0).toBeLessThan(580 - 24); // above every island's disc: landward of a bottom chain
    expect(cy).toBeLessThan(y0); // the middle bows farther from the islands
    expect(cx).toBeCloseTo((x0 + x3) / 2, 5);
    expect(x3 - x0).toBeGreaterThan(200); // wide enough for the name
  });

  it('beside a chain at the top edge the arc lies below the islands and bows downward', () => {
    const top = { name: 'the Endeavor Archipelago', region: { x: 100, y: 0, w: 300, h: 96 }, islands: chain.map((i) => ({ ...i, y: 620 - i.y })) };
    const [, y0, , cy] = arc(archipelagoNameSvg(top, nameOpts));
    expect(y0).toBeGreaterThan(40 + 24);
    expect(cy).toBeGreaterThan(y0);
  });

  it('keeps the arc on the plate when the chain stands near its side', () => {
    const edge = { ...bottom, islands: chain.map((i) => ({ ...i, x: i.x - 380 })) };
    const [x0] = arc(archipelagoNameSvg(edge, nameOpts));
    expect(x0).toBeGreaterThanOrEqual(8);
    const right = { ...bottom, islands: chain.map((i) => ({ ...i, x: i.x + 470 })) };
    const [, , , , x3] = arc(archipelagoNameSvg(right, nameOpts));
    expect(x3).toBeLessThanOrEqual(992);
  });

  it('reports the box the name occupies, for the place-name layer to keep clear of; none where it is not drawn', () => {
    const box = archipelagoNameBox(bottom, nameOpts);
    const [x0, y0, , cy, x3] = arc(archipelagoNameSvg(bottom, nameOpts));
    expect(box?.x1).toBeCloseTo(x0, 0);
    expect(box?.x2).toBeCloseTo(x3, 0);
    expect(box?.y1).toBeLessThan(cy);
    expect(box?.y2).toBeGreaterThan(y0);
    expect(archipelagoNameBox(null, nameOpts)).toBeNull();
  });
});
