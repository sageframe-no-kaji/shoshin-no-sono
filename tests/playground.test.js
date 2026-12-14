import { expect, it } from 'vitest';
import { DIALS, clampDial, dialValues, plateOptions } from '../src/playground.js';
import { LANDED_TUNERS } from '../src/landed.js';
import { LANDED_LAYERS } from '../src/plate.js';

it('opens on the front page options and keeps all landed stops reachable', () => {
  expect(plateOptions({})).toEqual({ dials: LANDED_TUNERS, layers: LANDED_LAYERS, writing: true });
  for (const d of DIALS) {
    for (const v of [d.min, d.landed, d.max]) expect(dialValues({ [d.key]: String(v) })[d.key]).toBe(v);
    expect(clampDial(d, -10)).toBe(d.min);
    expect(clampDial(d, Infinity)).toBe(d.landed);
  }
});

it('moves only the requested controls and rejects invalid stops and unknown keys', () => {
  expect(dialValues({ seed: '1e6', gap: 0.333, sea: '99', foo: 1 })).toEqual(dialValues());
  const opts = plateOptions({ strokes: 0, towns: 0, size: 0.88 });
  expect(opts).toEqual({ dials: { ...LANDED_TUNERS, townBlockScale: 0.88 }, layers: { iso: true, hachure: false }, writing: false });
  expect(clampDial(DIALS[1], 1.13)).toBe(1.15);
});

it('maps each public tuner to precisely one landed dial without mutating the defaults', () => {
  for (const d of DIALS.filter(d => Object.hasOwn(LANDED_TUNERS, d.tuner))) {
    const v = d.landed === d.min ? d.max : d.min;
    expect(plateOptions({ [d.key]: v })).toEqual({
      dials: { ...LANDED_TUNERS, [d.tuner]: v }, layers: LANDED_LAYERS, writing: true,
    });
    expect(LANDED_TUNERS[d.tuner]).toBe(d.landed);
  }
});
