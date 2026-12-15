import { expect, it } from 'vitest';
import { buildGround, controls, defaults, renderGround, tidalMarks } from '../src/recursive-landscape.js';

it('draws the three works, their island chains and two recursive impressions from seed 30', () => {
  expect(defaults.seed).toBe(30);
  const ground = buildGround(defaults);
  const svg = renderGround(defaults, ground);
  expect(ground.routes.map(({ id }) => id)).toEqual(['ho-keisaku', 'keisaku-garden', 'ho-garden']);
  expect(ground.peaks.map(({ subtitle }) => subtitle)).toEqual(['Making', 'Knowing', 'Encountering']);
  expect(svg.match(/href="#recursive-impression"/g)).toHaveLength(2);
  expect(svg).toContain('class="place-subtitles"');
});

it('changes the waterline without changing the seeded heights and reveals the low-tide lake', () => {
  const ground = buildGround(defaults);
  const heights = ground.field.field.slice();
  const low = tidalMarks(ground, { ...defaults, tide: controls.tide[2] });
  const high = tidalMarks(ground, { ...defaults, tide: controls.tide[3] });

  expect(controls.tide[2]).toBe(0.100);
  expect(low.sea).not.toBe(high.sea);
  expect(low.inset).not.toBe(high.inset);
  expect(low.lake).not.toBe('');
  expect(high.lake).toBe('');
  expect(ground.field.field).toEqual(heights);
  expect(tidalMarks(ground, { ...defaults, tide: 0.100, lakeLevel: 0 }).lake).toBe('');
});

it('draws optional crossings only when bridges are switched on', () => {
  const ground = buildGround(defaults);
  const settings = { ...defaults, tide: 0.100 };

  expect(defaults.bridges).toBe(false);
  expect(tidalMarks(ground, settings).crossings).toBe('');
  const crossingMarks = tidalMarks(ground, { ...settings, bridges: true });
  expect(crossingMarks.crossings.match(/data-crossing=/g)).toHaveLength(3);
  expect(crossingMarks.inset).not.toBe(tidalMarks(ground, settings).inset);
});
