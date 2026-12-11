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
    // every mapped peak is ranked, so the whole world follows the July ordinals
    const ordinals = rises.map((b) => b.ordinal);
    expect(ordinals.every((o) => typeof o === 'number')).toBe(true);
    expect([...ordinals]).toEqual([...ordinals].sort((a, b) => Number(a) - Number(b)));
    expect(new Set(ordinals).size).toBe(ordinals.length); // one beat per rank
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
    expect(riseOf('forteller')).toEqual(['forteller', 'sageframe-mcp']);
    expect(riseOf('sutra')).toEqual(['interference', 'shodo', 'sutra']);
    expect(riseOf('voice-dna')).toEqual(['superposition', 'voice-dna']);
    expect(riseOf('ssh-actually')).toEqual(['ho-actually', 'ssh-actually']);
  });

  it('pulses forteller + palana once, at 2026-03-21, after both have risen', () => {
    const pulses = timeline.world.filter((b) => b.kind === 'pulse');
    expect(pulses).toHaveLength(1);
    expect(pulses[0].date).toBe('2026-03-21');
    expect(pulses[0].ids.slice().sort()).toEqual(['forteller', 'palana']);
    const order = timeline.world.map((b) => `${b.kind}:${b.ids.join('+')}`);
    const pi = order.findIndex((s) => s.startsWith('pulse:'));
    const forteller = order.findIndex((s) => s.startsWith('rise:') && s.includes('forteller'));
    expect(forteller).toBeLessThan(pi);
    // the first later rise dated after the naming is resonance-field (2026-04-21)
    expect(order[pi + 1]).toBe('rise:resonance-field');
  });

  it('ends the world on keisaku, the last rank', () => {
    expect(timeline.world[timeline.world.length - 1].ids).toEqual(['keisaku']);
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

  it('arrives every writing-group work as a town after the world, the 2026-04-15 pair sharing a beat', () => {
    const townIds = timeline.writing.flatMap((b) => b.ids);
    const writingGroup = data.works
      .filter((/** @type {any} */ w) => w.group === 'writing')
      .map((/** @type {any} */ w) => w.id);
    expect(townIds.sort()).toEqual(writingGroup.sort());
    expect(timeline.writing[0].index).toBe(timeline.world.length);
    const pair = timeline.writing.find((b) => b.date === '2026-04-15');
    expect(pair?.ids.sort()).toEqual(['judgment-at-scale', 'the-empty-container']);
  });

  it('ends fully emerged — every mapped work present', () => {
    const last = finalStep(emergencePlan(timeline));
    if (!last) throw new Error('expected a final step');
    const revealed = new Set([...last.peakScale, ...last.towns]);
    for (const w of data.works) expect(revealed.has(w.id), w.id).toBe(w.id !== 'reading-instrument');
  });
});
