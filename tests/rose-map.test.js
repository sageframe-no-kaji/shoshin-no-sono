import { describe, it, expect } from 'vitest';
import { roseParts, roseSvg, ROSE_RESERVE_R } from '../src/rose-map.js';
import { REGISTER } from '../src/register.js';

describe('roseSvg — the session-13c wind rose (B2b, deep cut)', () => {
  it('is deterministic from the seed; a different seed redraws the hand', () => {
    expect(roseSvg({ seed: 7 })).toBe(roseSvg({ seed: 7 }));
    expect(roseSvg({ seed: 7 })).not.toBe(roseSvg({ seed: 8 }));
  });

  it('draws the full anatomy: disc reserve, terra minors, ink lays, edges, hub, chop', () => {
    const s = roseSvg({ seed: 3 });
    // the cream disc reserve and the cream hub
    const paperCircles = [...s.matchAll(new RegExp(`<circle [^>]*fill="${REGISTER.paper}"`, 'g'))];
    expect(paperCircles.length).toBe(2);
    expect(s).toContain(`r="${ROSE_RESERVE_R}"`);
    // terracotta minor facets, two ink hachure lays (main + cross), the edge pass
    expect(s).toContain(`stroke="${REGISTER.terra}"`);
    const inkHach = [...s.matchAll(new RegExp(`stroke="${REGISTER.ink}" stroke-width="0.5"`, 'g'))];
    expect(inkHach.length).toBe(2);
    expect(s).toContain('stroke-width="1"');
    // the chop where the fleur would go
    expect(s).toContain('sf-chop-terra.png');
  });

  it('sixteen points: the edge pass traces two flanks each — 32 subpaths', () => {
    const s = roseSvg({ seed: 3 });
    const edge = s.match(new RegExp(`<path d="([^"]*)" fill="none" stroke="${REGISTER.ink}" stroke-width="1"`));
    expect(edge).not.toBeNull();
    expect((/** @type {RegExpMatchArray} */ (edge)[1].match(/M/g) ?? []).length).toBe(32);
  });

  it('no bearing is asserted: no letters, no fleur — text-free furniture', () => {
    expect(roseSvg({ seed: 3 })).not.toContain('<text');
  });

  it('border draws the furniture hairline on the disc; 0 omits it', () => {
    expect(roseSvg({ seed: 3, border: 0.45 })).toContain('stroke-width="0.45"');
    const bare = roseSvg({ seed: 3, border: 0 });
    expect(bare).not.toContain('stroke-width="0.45"');
  });

  it('chopHref "" omits the image', () => {
    expect(roseSvg({ seed: 3, chopHref: '' })).not.toContain('<image');
  });

  it('draws at final size with screen-constant ink: a half-size rose keeps its stroke widths', () => {
    const small = roseSvg({ seed: 3, radius: ROSE_RESERVE_R / 2, cx: 100, cy: 100 });
    expect(small).toContain('r="71"'); // the disc at the asked radius
    expect(small).toContain('stroke-width="0.5"'); // the hachure burin, unscaled
    expect(small).toContain('stroke-width="1"'); // the edge pen, unscaled
    // and the geometry really is smaller: the hub ring shrinks with it
    expect(small).toContain(`r="${(34 / 2).toFixed(0)}"`);
  });
});

it('comes in two parts, the points and the hub with its seal, which together are the rose (ho-08.67)', () => {
  const opts = { seed: 3, cx: 50, cy: 60, radius: 40, border: 0.6 };
  const { points, hub } = roseParts(opts);
  expect(points + hub).toBe(roseSvg(opts));
  expect(points).not.toContain('<image');
  expect(hub).toContain('<image');
});
