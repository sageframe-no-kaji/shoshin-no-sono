import { describe, it, expect } from 'vitest';
import { rangeCrestSvg, familyBeaconColors, RANGE_HUES, CREST_GRADES } from '../src/range-map.js';
import { BEACON_AMBER } from '../src/beacon-map.js';

/** @param {import('../src/ranges.js').RangeConnector['grade']} grade @returns {import('../src/cartographer.js').CartographyCrest} */
const crest = (grade) => ({ aId: 'a', bId: 'b', grade, ax: 100, ay: 100, bx: 220, by: 140 });

const opts = { weight: 1, ticks: 2, seed: 42 };

describe('rangeCrestSvg — the drawn ridge', () => {
  it('hides the layer at weight 0', () => {
    expect(rangeCrestSvg([crest('bonded')], { ...opts, weight: 0 })).toBe('');
  });

  it('is deterministic from the seed and varies with it', () => {
    const a = rangeCrestSvg([crest('bonded')], opts);
    expect(rangeCrestSvg([crest('bonded')], opts)).toBe(a);
    expect(rangeCrestSvg([crest('bonded')], { ...opts, seed: 43 })).not.toBe(a);
  });

  it('draws the closeness ladder as line grammar — bold ticked massif to dashed suite tie', () => {
    const bonded = rangeCrestSvg([crest('bonded')], opts);
    const suite = rangeCrestSvg([crest('suite')], opts);
    expect(bonded).toContain(`stroke-width="${(CREST_GRADES.bonded.w * 1).toFixed(2)}"`);
    expect(bonded).toContain('<line'); // ticks on the ticked grade
    expect(bonded).not.toContain('stroke-dasharray');
    expect(suite).toContain('stroke-dasharray="3.5 3"');
    expect(suite).not.toContain('<line'); // no ticks on the light tie
  });

  it('drops ticks at ticks=0 and draws nothing for kindred or degenerate segments', () => {
    expect(rangeCrestSvg([crest('bonded')], { ...opts, ticks: 0 })).not.toContain('<line');
    expect(rangeCrestSvg([crest('kindred')], opts)).toBe('');
    expect(rangeCrestSvg([{ ...crest('bonded'), bx: 100, by: 100 }], opts)).toBe('');
  });

  it('draws in register ink only — the crest is structure, never the range hue', () => {
    const svg = rangeCrestSvg([crest('sub')], opts);
    expect(svg).toContain('#2B2B2B');
    for (const hue of RANGE_HUES) expect(svg).not.toContain(hue);
  });
});

describe('familyBeaconColors — the range color channel', () => {
  /** @type {import('../src/cartographer.js').CartographyRange[]} */
  const ranges = [
    { id: 'kanyo', name: 'Kanyō', closeness: 'bonded', parent: null, color: null, memberIds: ['kanyo', 'viewer'] },
    { id: 'ops', name: 'Ops', closeness: 'suite', parent: null, color: null, memberIds: [] },
    { id: 'nen', name: 'Nen', closeness: 'suite', parent: 'ops', color: '#566A70', memberIds: ['hozo'] },
  ];

  it('mix 0 turns the channel off — every beacon falls back to amber', () => {
    expect(familyBeaconColors(ranges, 0)).toEqual({});
  });

  it('mix 1 assigns the catalog color when present, else a stable palette hue by catalog position', () => {
    const colors = familyBeaconColors(ranges, 1);
    expect(colors.kanyo).toBe(RANGE_HUES[0]);
    expect(colors.viewer).toBe(RANGE_HUES[0]); // one hue per family
    expect(colors.hozo).toBe('#566A70'); // catalog color wins over the palette
    expect(Object.keys(colors)).toHaveLength(3); // memberless ranges color nothing
  });

  it('keeps the first ten swatches and gives eleven ranges eleven distinct colours (ho-08.7)', () => {
    expect(RANGE_HUES.slice(0, 10)).toEqual([
      '#8A6D3B', '#5F6E52', '#6B6470', '#9A6B4B', '#566A70', '#7A5A6E', '#77704F', '#5E7266', '#8A5F55', '#6E6A58',
    ]);
    expect(RANGE_HUES[10]).toBe('#5A607A');
    expect(new Set(RANGE_HUES).size).toBe(RANGE_HUES.length);
    /** @type {import('../src/cartographer.js').CartographyRange[]} */
    const eleven = Array.from({ length: 11 }, (_, i) => ({
      id: `r${i}`, name: `R${i}`, closeness: /** @type {const} */ ('suite'), parent: null, color: null, memberIds: [`w${i}`],
    }));
    const colors = familyBeaconColors(eleven, 1);
    expect(new Set(Object.values(colors)).size).toBe(11);
    expect(colors.w10).toBe('#5A607A');
    // A catalog colour still wins over the palette, the eleventh range included.
    eleven[10].color = '#706050';
    expect(familyBeaconColors(eleven, 1).w10).toBe('#706050');
  });

  it('mid-mix lerps between amber and the hue', () => {
    const half = familyBeaconColors(ranges, 0.5).kanyo;
    expect(half).not.toBe(RANGE_HUES[0]);
    expect(half.toLowerCase()).not.toBe(BEACON_AMBER.toLowerCase());
    expect(half).toMatch(/^#[0-9a-f]{6}$/);
  });
});
