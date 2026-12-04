import { describe, it, expect } from 'vitest';
import { settlementSvg, settlementClearingSvg, townInkColor, mixColor } from '../src/settlement-map.js';

describe('settlementSvg', () => {
  it('renders nothing for an empty block list', () => {
    expect(settlementSvg([])).toBe('');
  });

  it('draws an ink block with a paper-stroke separator', () => {
    const svg = settlementSvg([{ x: 10, y: 20, w: 8, h: 6, a: 15 }]);
    expect(svg).toContain('<rect');
    expect(svg).toContain('fill="#2B2B2B"'); // ink
    expect(svg).toContain('stroke="#FDFCF9"'); // paper-stroke party wall
    expect(svg).toContain('stroke-width="0.4"');
    expect(svg).toContain('transform="translate(10,20) rotate(15)"');
    // origin-centered rect: x = -w/2, y = -h/2
    expect(svg).toContain('x="-4"');
    expect(svg).toContain('y="-3"');
  });

  it('spends terracotta on the landmark block', () => {
    const svg = settlementSvg([{ x: 0, y: 0, w: 30, h: 12, a: 0, terra: true }]);
    expect(svg).toContain('fill="#9A5B3C"');
    expect(svg).not.toContain('fill="#2B2B2B"');
  });

  it('draws an open block as an ink outline around a light shade, inset to keep its footprint (ho-08.2)', () => {
    const svg = settlementSvg([{ x: 0, y: 0, w: 8, h: 6, a: 0, open: true }]);
    expect(svg).toContain(`fill="${mixColor('#FDFCF9', '#2B2B2B', 0.25)}"`);
    expect(settlementSvg([{ x: 0, y: 0, w: 8, h: 6, a: 0, open: true }], { openShade: 0 })).toContain('fill="rgb(253,252,249)"');
    expect(svg).toContain('stroke="#2B2B2B"');
    expect(svg).toContain('stroke-width="0.9"');
    expect(svg).toContain('width="7.1"');
    expect(svg).toContain('height="5.1"');
  });

  it('an open landmark is a terracotta outline', () => {
    const svg = settlementSvg([{ x: 0, y: 0, w: 30, h: 12, a: 0, terra: true, open: true }]);
    expect(svg).toContain('stroke="#9A5B3C"');
    expect(svg).not.toContain('fill="#9A5B3C"');
  });

  it('mixColor lerps hex and rgb() colors and clamps', () => {
    expect(mixColor('#000000', '#ffffff', 0.5)).toBe('rgb(128,128,128)');
    expect(mixColor('rgb(10,20,30)', '#0A141E', 0.7)).toBe('rgb(10,20,30)');
    expect(mixColor('#000000', '#ffffff', 2)).toBe('rgb(255,255,255)');
    expect(mixColor('nonsense', '#000000', 0)).toBe('rgb(0,0,0)');
  });

  it('rounds coordinates to two decimals', () => {
    const svg = settlementSvg([{ x: 1.2345, y: 0, w: 8, h: 8, a: 0 }]);
    expect(svg).toContain('translate(1.23,0)');
  });

  it('honors opts overrides', () => {
    const svg = settlementSvg([{ x: 0, y: 0, w: 8, h: 8, a: 0 }], { ink: '#000', sep: 1 });
    expect(svg).toContain('fill="#000"');
    expect(svg).toContain('stroke-width="1"');
  });

  it('emits one rect per block', () => {
    const svg = settlementSvg([
      { x: 0, y: 0, w: 8, h: 8, a: 0 },
      { x: 10, y: 0, w: 8, h: 8, a: 0 },
      { x: 20, y: 0, w: 8, h: 8, a: 0 },
    ]);
    expect(svg.match(/<rect/g)).toHaveLength(3);
  });
});

describe('settlementClearingSvg', () => {
  it('returns empty string for an empty block list', () => {
    expect(settlementClearingSvg([])).toBe('');
  });

  it('emits one rect per block (cream fill, cream stroke)', () => {
    const svg = settlementClearingSvg([{ x: 10, y: 20, w: 8, h: 6, a: 0 }]);
    expect(svg).toContain('<rect');
    expect(svg).toContain('fill="#FDFCF9"');
    expect(svg).toContain('stroke="#FDFCF9"');
    expect(svg).toContain('stroke-linejoin="round"');
  });

  it('stroke-width is 2× the pad', () => {
    const svg = settlementClearingSvg([{ x: 0, y: 0, w: 8, h: 8, a: 0 }], 10);
    expect(svg).toContain('stroke-width="20"');
  });

  it('uses default pad 16 → stroke-width 32', () => {
    const svg = settlementClearingSvg([{ x: 0, y: 0, w: 8, h: 8, a: 0 }]);
    expect(svg).toContain('stroke-width="32"');
  });

  it('emits one rect per block', () => {
    const svg = settlementClearingSvg([
      { x: 0, y: 0, w: 8, h: 8, a: 0 },
      { x: 20, y: 0, w: 8, h: 8, a: 0 },
    ]);
    expect(svg.match(/<rect/g)).toHaveLength(2);
  });
});

describe('townInkColor', () => {
  it('is pure register ink at 0', () => {
    expect(townInkColor(0)).toBe('rgb(43,43,43)'); // #2B2B2B
  });

  it('is the light warm grey at 1', () => {
    expect(townInkColor(1)).toBe('rgb(168,162,151)'); // #A8A297
  });

  it('lerps each channel at the midpoint (rounded)', () => {
    expect(townInkColor(0.5)).toBe('rgb(106,103,97)');
  });

  it('clamps the dial to [0, 1]', () => {
    expect(townInkColor(-2)).toBe(townInkColor(0));
    expect(townInkColor(3.5)).toBe(townInkColor(1));
  });
});

describe('the building-size dial (range-pass, 2026-07-17)', () => {
  /** @type {import('../src/settlements.js').Block[]} */
  const blocks = [{ x: 10, y: -6, w: 8, h: 4, a: 15 }];

  it('scales each block about its own center, leaving the seat pattern alone', () => {
    const svg = settlementSvg(blocks, { scale: 0.5 });
    expect(svg).toContain('width="4"');
    expect(svg).toContain('height="2"');
    expect(svg).toContain('x="-2"');
    expect(svg).toContain('translate(10,-6)'); // position untouched
  });

  it('defaults to full size and drives the clearing outline too', () => {
    expect(settlementSvg(blocks)).toContain('width="8"');
    const clearing = settlementClearingSvg(blocks, 3, undefined, 0.5);
    expect(clearing).toContain('width="4"');
  });
});
