/**
 * The ho-07.2 "Done means", executable against the real corpus: the same beats
 * the practitioner watches on the served page, asserted here. Order is firm even
 * where dates are provisional (ho-07.1) — the emergence reads order, not spacing.
 * Since ho-08.9 the order is the catalog's `ordinal` where supplied (the July
 * ruling), with the dated fallback for the unranked essays.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createIndexer } from '../src/indexer.js';
import { buildEmergenceTimeline, emergencePlan, finalStep } from '../src/emergence.js';
import { sampled } from '../src/cartographer.js';

const data = JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8'));
const idx = createIndexer(data);
const timeline = buildEmergenceTimeline(idx);

describe('emergence over the real corpus', () => {
  it('holds the five archived works as the pre-history floor', () => {
    expect(timeline.floorIds).toEqual([
      'aspirational-intelligence',
      'a-talk-given-to-the-honors-program-students-of-eureka-college-2010',
      'harvard-gsd-walking-the-rhizome-2002',
      'personal-statement-for-fulbright-application-2003',
      'thresholds-journal-of-visual-culture-vol-26-2002',
    ]);
  });

  it('opens the world on sageframe and rises in the ruled ordinal order (ho-08.9)', () => {
    const rises = timeline.world.filter((b) => b.kind === 'rise');
    expect(rises[0].ids).toEqual(['sageframe']);
    // The July ordinals lead; the works the import brought, which carry none, follow by date
    // (re-pinned at ho-08.55: before the import every mapped peak was ranked).
    const ranked = rises.filter((b) => b.ordinal !== null);
    const unranked = rises.slice(ranked.length);
    expect(rises.slice(0, ranked.length)).toEqual(ranked);
    const ordinals = ranked.map((b) => Number(b.ordinal));
    expect([...ordinals]).toEqual([...ordinals].sort((a, b) => a - b));
    expect(new Set(ordinals).size).toBe(ordinals.length); // one beat per rank
    expect(unranked.map((b) => b.ids.join('+'))).toEqual([
      'sageframe-config', 'maitri-massage', 'atmarcus-net', 'blueprint-for-creativity', 'zfs-actually', 'hanko',
      'vine-search', 'jikido', 'hitoiki', 'sageframe-harness', 'alone-together', 'impedance',
    ]);
    const dates = unranked.map((b) => b.date);
    expect([...dates]).toEqual([...dates].sort());
    // the order overrides the dates: kanyo (2) before ho-system (4), a day's
    // conception apart no longer shares a beat; Pālana rises fifth
    expect(rises.slice(0, 5).map((b) => b.ids.slice().sort())).toEqual([
      ['sageframe'],
      ['kanyo'],
      ['kanyo-viewer'],
      ['ho-system'],
      ['palana', 'sharibako'],
    ]);
  });

  it('keeps the honest dates on the beats — ordinal reorders, never rewrites', () => {
    const kanyo = timeline.world.find((b) => b.ids.includes('kanyo'));
    const ho = timeline.world.find((b) => b.ids.includes('ho-system'));
    expect(kanyo?.date).toBe('2025-12-12');
    expect(ho?.date).toBe('2025-12-12');
    const palana = timeline.world.find((b) => b.kind === 'rise' && b.ids.includes('palana'));
    expect(palana?.date).toBe('2025-08-01');
  });

  it('shares a rise beat for each tied ordinal', () => {
    /** @param {string} id */
    const riseOf = (id) => timeline.world.find((b) => b.kind === 'rise' && b.ids.includes(id))?.ids.slice().sort();
    expect(riseOf('palana')).toEqual(['palana', 'sharibako']);
    // Forteller (a seed) and Interference (no longer public) are off the map since ho-08.55.
    expect(riseOf('sageframe-mcp')).toEqual(['sageframe-mcp']);
    expect(riseOf('sutra')).toEqual(['shodo', 'sutra']);
    expect(riseOf('voice-dna')).toEqual(['superposition', 'voice-dna']);
    expect(riseOf('ssh-actually')).toEqual(['ho-actually', 'ssh-actually']);
  });

  it('pulses palana once, at 2026-03-21, after it has risen (forteller, its fellow, is off the map since ho-08.55)', () => {
    const pulses = timeline.world.filter((b) => b.kind === 'pulse');
    expect(pulses).toHaveLength(1);
    expect(pulses[0].date).toBe('2026-03-21');
    expect(pulses[0].ids).toEqual(['palana']);
    const order = timeline.world.map((b) => `${b.kind}:${b.ids.join('+')}`);
    const pi = order.findIndex((s) => s.startsWith('pulse:'));
    const palana = order.findIndex((s) => s.startsWith('rise:') && s.includes('palana'));
    expect(palana).toBeLessThan(pi);
    // the first later rise dated after the naming is sageframe-mcp (2026-06-30)
    expect(order[pi + 1]).toBe('rise:sageframe-mcp');
  });

  it('ends the ranked world on keisaku, the last rank, and the whole world on the latest unranked work', () => {
    const ranked = timeline.world.filter((b) => b.kind === 'rise' && b.ordinal !== null);
    expect(ranked[ranked.length - 1].ids).toEqual(['keisaku']);
    // Impedance carries no date in the export; its dates fell back to the import date (ho-08.55's report).
    expect(timeline.world[timeline.world.length - 1].ids).toEqual(['impedance']);
  });

  it('founds the capital, then Medium, then the essays in date order', () => {
    expect(timeline.writing[0].ids).toEqual(['constructive-interference']);
    expect(timeline.writing[1].ids).toEqual(['medium-outlet']);
    const essays = timeline.writing.slice(2);
    expect(essays.every((b) => b.ordinal === null)).toBe(true);
    const dates = essays.map((b) => b.date);
    expect([...dates]).toEqual([...dates].sort());
  });

  it('fills the lake on the seam, before the capital is founded', () => {
    const steps = emergencePlan(timeline);
    const hold = steps.findIndex((s) => s.kind === 'hold');
    expect(steps.slice(0, hold).every((s) => !s.lake)).toBe(true);
    expect(steps[hold].lake).toBe(true);
    expect(steps[hold + 1].ids).toEqual(['constructive-interference']);
    expect(steps[hold + 1].lake).toBe(true);
  });

  it('arrives every drawn Writing-door work as a town after the world, the 2026-04-15 pair sharing a beat', () => {
    const townIds = timeline.writing.flatMap((b) => b.ids);
    const writingDoor = data.works
      .filter((/** @type {any} */ w) => w.door === 'writing' && sampled(w))
      .map((/** @type {any} */ w) => w.id);
    expect(writingDoor).toHaveLength(26);
    expect(townIds.sort()).toEqual(writingDoor.sort());
    expect(timeline.writing[0].index).toBe(timeline.world.length);
    const pair = timeline.writing.find((b) => b.date === '2026-04-15');
    expect(pair?.ids.sort()).toEqual(['judgment-at-scale', 'the-empty-container']);
  });

  it('ends fully emerged — every mapped work present', () => {
    const last = finalStep(emergencePlan(timeline));
    if (!last) throw new Error('expected a final step');
    // Peaks and towns apart (review F5): every drawn peak, and the archived floor the world stands on,
    // among the risen; every drawn town, and nothing else, among the towns.
    const drawnPeaks = data.works.filter((/** @type {any} */ w) => sampled(w) && w.door !== 'writing').map((/** @type {any} */ w) => w.id);
    const drawnTowns = data.works.filter((/** @type {any} */ w) => sampled(w) && w.door === 'writing').map((/** @type {any} */ w) => w.id);
    expect([...last.peakScale].sort()).toEqual([...drawnPeaks, ...timeline.floorIds].sort());
    expect([...last.towns].sort()).toEqual([...drawnTowns].sort());
    expect(drawnPeaks).toHaveLength(41);
    expect(drawnTowns).toHaveLength(26);
  });
});

describe('an archived writing Keisaku places on the map (review F5)', () => {
  it('arrives as a town in the emergence, not as floor', () => {
    const placed = structuredClone(data);
    const eureka = placed.works.find((/** @type {any} */ w) => w.id === 'a-talk-given-to-the-honors-program-students-of-eureka-college-2010');
    eureka.plot = true;
    const t = buildEmergenceTimeline(createIndexer(placed));
    expect(t.floorIds).not.toContain(eureka.id);
    expect(t.writing.flatMap((b) => b.ids)).toContain(eureka.id);
    const last = finalStep(emergencePlan(t));
    expect(last?.towns.has(eureka.id)).toBe(true);
    expect(last?.peakScale.has(eureka.id)).toBe(false);
  });

  it('carries its creation date on its beat, ranked or not (review F5)', () => {
    for (const ordinal of [undefined, 1]) {
      const placed = structuredClone(data);
      const eureka = placed.works.find((/** @type {any} */ w) => w.id === 'a-talk-given-to-the-honors-program-students-of-eureka-college-2010');
      Object.assign(eureka, { plot: true, ...(ordinal ? { ordinal } : {}) });
      const beat = buildEmergenceTimeline(createIndexer(placed)).writing.find((b) => b.ids.includes(eureka.id));
      expect(beat?.date, `ordinal ${ordinal}`).toBe('2010-11-01');
    }
  });
});
