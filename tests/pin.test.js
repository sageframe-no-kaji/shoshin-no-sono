/** The pin on the selected work (ho-08.65 Decision 4): its point on the work, in the register's colours, with no highlight. */
import { describe, expect, it } from 'vitest';
import { PIN_ID, PIN_SIZE, pinSvg } from '../src/pin.js';
import { REGISTER } from '../src/register.js';

describe('the pin', () => {
  const svg = pinSvg({ x: 575.04, y: 157 });

  it('stands with its point on the work, at the size it was chosen at', () => {
    expect(PIN_SIZE).toBe(1);
    expect(svg).toContain(`<g id="${PIN_ID}" transform="translate(575.0,157.0) scale(1)">`);
    // The shaft starts at the group's origin, and the head stands above it.
    expect(svg.match(/d="M0 0L/g)).toHaveLength(2);
    expect(Number(svg.match(/cy="([^"]+)"/)?.[1])).toBeLessThan(0);
  });

  it('is a terracotta head on an ink shaft, each on an edge of paper, and nothing more', () => {
    expect(svg.match(/<(path|circle)/g)).toEqual(['<path', '<path', '<circle', '<circle']);
    expect([...svg.matchAll(/(?:fill|stroke)="(#[^"]+)"/g)].map((m) => m[1])).toEqual([REGISTER.paper, REGISTER.ink, REGISTER.paper, REGISTER.terra, REGISTER.ink]);
  });
});
