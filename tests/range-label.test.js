import { describe, it, expect } from 'vitest';
import { rangeNameLayer, splitRangeName, archipelagoNameSvg } from '../src/label-map.js';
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

describe('archipelagoNameSvg — the archipelago named among its islands (ho-08.3)', () => {
  const nameOpts = { ...opts, rangeNameScale: 1, rangeNameInk: 0.8 };
  const region = { x: 0, y: 0, w: 360, h: 300 };

  it('draws nothing without an archipelago, or with the range names off', () => {
    const a = { name: 'the Endeavor Archipelago', region, islands: [] };
    expect(archipelagoNameSvg(null, nameOpts)).toBe('');
    expect(archipelagoNameSvg(a, { ...nameOpts, rangeNameScale: 0 })).toBe('');
    expect(archipelagoNameSvg(a, { ...nameOpts, rangeNameInk: 0 })).toBe('');
  });

  it('sets the name straight, in capitals, in the range register, on one line where one line clears the islands', () => {
    const svg = archipelagoNameSvg({ name: 'the Endeavor Archipelago', region, islands: [{ x: 60, y: 60, reach: 30 }] }, nameOpts);
    expect(svg.match(/<text/g)).toHaveLength(1);
    expect(svg).toContain('>THE ENDEAVOR ARCHIPELAGO</text>');
    expect(svg).toContain('letter-spacing:0.32em');
    expect(svg).toContain('text-anchor="middle"');
    expect(svg).not.toContain('textPath'); // straight, not arced
    expect(svg).toContain('opacity="0.80"');
  });

  it('breaks the name in two at its last space where one line cannot clear the islands and two sit freer', () => {
    // Two islands side by side leave a gap too narrow for the whole name.
    const islands = [{ x: 70, y: 150, reach: 68 }, { x: 290, y: 150, reach: 68 }];
    const svg = archipelagoNameSvg({ name: 'the Endeavor Archipelago', region: { x: 0, y: 80, w: 360, h: 140 }, islands }, nameOpts);
    expect(svg.match(/<text/g)).toHaveLength(2);
    expect(svg).toContain('>THE ENDEAVOR</text>');
    expect(svg).toContain('>ARCHIPELAGO</text>');
    const ys = [...svg.matchAll(/ y="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(ys[1]).toBeGreaterThan(ys[0]);
  });

  it('a name of one word stays on one line whatever the room', () => {
    const svg = archipelagoNameSvg({ name: 'Archipelago', region, islands: [{ x: 180, y: 150, reach: 400 }] }, nameOpts);
    expect(svg.match(/<text/g)).toHaveLength(1);
  });
});
