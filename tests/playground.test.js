import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { DIALS, clampDial, createPlaygroundIndexer, dialValues, plateOptions } from '../src/playground.js';
import { createIndexer } from '../src/indexer.js';
import { peakWorks, townWorks } from '../src/cartographer.js';
import { LANDED_TUNERS } from '../src/landed.js';
import { LANDED_LAYERS } from '../src/plate.js';

const PLAYGROUND_DEFAULTS = { ...LANDED_TUNERS, width: 500, height: 310, cartoucheScale: 0, keyScale: 0, roseScale: 0,
  lakeRingMin: 28, lakeRingMax: 105, basinRadius: 19 };

it('opens with the landed controls and omits the cartouche and key', () => {
  expect(plateOptions({})).toEqual({ dials: PLAYGROUND_DEFAULTS, layers: LANDED_LAYERS, writing: true });
  for (const d of DIALS) {
    for (const v of [d.min, d.landed, d.max]) expect(dialValues({ [d.key]: String(v) })[d.key]).toBe(v);
    expect(clampDial(d, -10)).toBe(d.min);
    expect(clampDial(d, Infinity)).toBe(d.landed);
  }
});

it('moves only the requested controls and rejects invalid stops and unknown keys', () => {
  expect(dialValues({ seed: '1e6', gap: 0.333, sea: '99', foo: 1 })).toEqual(dialValues());
  const opts = plateOptions({ strokes: 0, towns: 0, size: 0.88 });
  expect(opts).toEqual({ dials: { ...PLAYGROUND_DEFAULTS, townBlockScale: 0.88 }, layers: { iso: true, hachure: false }, writing: false });
  expect(clampDial(DIALS[1], 1.13)).toBe(1.15);
});

it('maps each public tuner to precisely one landed dial without mutating the defaults', () => {
  for (const d of DIALS.filter(d => Object.hasOwn(LANDED_TUNERS, d.tuner))) {
    const v = d.landed === d.min ? d.max : d.min;
    expect(plateOptions({ [d.key]: v })).toEqual({
      dials: { ...PLAYGROUND_DEFAULTS, [d.tuner]: v }, layers: LANDED_LAYERS, writing: true,
    });
    expect(LANDED_TUNERS[d.tuner]).toBe(d.landed);
  }
});

it('keeps the contour and river stroke proportions as their widths change', () => {
  const { dials } = plateOptions({ ink: 0.5, 'river-width': 2 });
  expect(dials).toEqual({
    ...PLAYGROUND_DEFAULTS,
    weightRegular: LANDED_TUNERS.weightRegular / 2,
    weightIndex: LANDED_TUNERS.weightIndex / 2,
    riverSpring: LANDED_TUNERS.riverSpring * 2,
    riverMouth: LANDED_TUNERS.riverMouth * 2,
  });
});

it('draws a small selection while preserving weights and relationships between retained works', () => {
  const data = JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8'));
  const full = createIndexer(data);
  const sample = createPlaygroundIndexer(data);
  const count = peakWorks(sample).length + townWorks(sample).length;
  expect(count).toBe(14);
  expect(count / (peakWorks(full).length + townWorks(full).length)).toBeLessThan(0.25);
  for (const id of ['sageframe', 'ho-system', 'keisaku']) {
    expect(sample.getWork(id)?.importance).toBe(full.getWork(id)?.importance);
    expect(sample.getWork(id)).toBeDefined();
  }
  expect(sample.getOutgoing('the-same-lever', 'argues_for')).toEqual(full.getOutgoing('the-same-lever', 'argues_for'));
  expect(sample.getOutgoing('the-empty-container', 'companion_to')).toEqual(full.getOutgoing('the-empty-container', 'companion_to'));
  expect(sample.getOutgoing('falcon-cameras', 'documents')).toEqual(full.getOutgoing('falcon-cameras', 'documents'));
  expect(sample.getWork('pptx-builder')).toBeUndefined();
});

it('the hachures’ dial goes by their name and keeps its key, so a shared address still holds', () => {
  const dial = DIALS.find((d) => d.label === 'Hachure');
  expect(dial?.key).toBe('strokes');
  expect(dial?.sentence).toMatch(/^Short strokes follow the fall of the land/);
});
