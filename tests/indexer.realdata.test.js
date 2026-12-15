/**
 * The ho-02 done-means, executable: the same queries the browser console
 * verifies on the served page, asserted against the real corpus.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createIndexer } from '../src/indexer.js';
import { sampled } from '../src/cartographer.js';

const data = JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8'));
const idx = createIndexer(data);

describe('the Indexer against the real corpus', () => {
  it('getWork("kanyo") returns the work', () => {
    const kanyo = idx.getWork('kanyo');
    expect(kanyo?.name).toBe('Kanyō');
    expect(kanyo?.native_script).toBe('観鷹');
  });

  it('getIncoming("ho-system") carries the overview minimum and the full set', () => {
    const sources = idx.getIncoming('ho-system').map((e) => e.source);
    for (const required of ['kanyo', 'hozo', 'kinhin']) {
      expect(sources).toContain(required);
    }
    expect(sources.sort()).toEqual(
      [
        'aspirational-intelligence',
        'bad-vibes',
        'dandori',
        'falcon-cameras',
        'ho-actually',
        'hozo',
        'kanyo',
        'kinhin',
        'm4bookmaker',
        'prompting-not-programming',
        'three-hours',
        'walking-without-google-maps',
      ].sort(),
    );
  });

  it('the satori⇄glassroom pair answers from both endpoints though declared once', () => {
    expect(idx.getOutgoing('satori', 'paired_with').map((e) => e.target)).toEqual(['glassroom']);
    expect(idx.getOutgoing('glassroom', 'paired_with').map((e) => e.target)).toEqual(['satori']);
    expect(idx.getOutgoing('glassroom', 'paired_with')[0].declaredOn).toBe('satori');
  });

  it('settlement weights: ln(1+5) for Three Hours, 0 for The Same Lever', () => {
    expect(idx.settlementWeight('three-hours')).toBeCloseTo(Math.log(1 + 5), 10);
    expect(idx.settlementWeight('the-same-lever')).toBe(0);
  });

  it('articulatesEdge resolves hozo —validates→ ho-system to "three-hours"', () => {
    expect(idx.articulatesEdge('hozo', 'ho-system', 'validates')).toBe('three-hours');
  });

  it('doors() returns the five doors in display order (ho-08.55)', () => {
    expect(idx.doors().map((d) => [d.number, d.id])).toEqual([
      [1, 'software'],
      [2, 'human-ai-collaboration'],
      [3, 'method'],
      [4, 'writing'],
      [5, 'endeavors'],
    ]);
  });

  it('worksByDoor("writing") leads with the feature, then Keisaku\'s ranks, then name A–Z', () => {
    const writing = idx.worksByDoor('writing');
    expect(writing).toHaveLength(31); // re-pinned at ho-08.66: the last unpublished essay left the catalog
    expect(writing.slice(0, 3).map((w) => w.id)).toEqual(['constructive-interference', 'medium-outlet', 'aspirational-intelligence']);
    const rest = writing.slice(3).map((w) => w.name);
    expect(rest).toEqual([...rest].sort((a, b) => a.localeCompare(b, 'en')));
  });

  it('every door is led by its feature (session 14 rulings)', () => {
    expect(idx.doors().map((d) => idx.worksByDoor(d.id)[0].id)).toEqual([
      'palana',
      'shodo',
      'ho-system',
      'constructive-interference',
      'blueprint-for-creativity',
    ]);
    for (const d of idx.doors()) expect(idx.worksByDoor(d.id)[0].featured, d.id).toBe(true);
  });

  it('the aspirational-intelligence succession answers through the alias too', () => {
    expect(idx.getOutgoing('aspirational-intelligence', 'succeeded_by').map((e) => e.target)).toEqual(
      ['ho-system'],
    );
    expect(idx.getOutgoing('ho-system', 'succeeds').map((e) => e.target)).toEqual([
      'aspirational-intelligence',
    ]);
  });

  it('every work answers settlementWeight without throwing', () => {
    for (const w of idx.works()) {
      expect(Number.isFinite(idx.settlementWeight(w.id))).toBe(true);
    }
  });

  // ho-07.1 — emergence data: conceived/named, the three new works, the edelmore split.
  it('getWork("sageframe") returns the genesis work with conceived present', () => {
    const sf = idx.getWork('sageframe');
    expect(sf?.importance).toBe(10);
    expect(sf?.conceived).toBe('2025-04-01');
  });

  it('shodo and sutra carry their same-day conception', () => {
    expect(idx.getWork('shodo')?.conceived).toBe('2026-03-04');
    expect(idx.getWork('sutra')?.conceived).toBe('2026-03-04');
  });

  it('the shodo⇄sutra pair answers from both endpoints though declared once', () => {
    expect(idx.getOutgoing('sutra', 'paired_with').map((e) => e.target)).toEqual(['shodo']);
    expect(idx.getOutgoing('shodo', 'paired_with').map((e) => e.target)).toEqual(['sutra']);
    expect(idx.getOutgoing('shodo', 'paired_with')[0].declaredOn).toBe('sutra');
  });

  it('forteller carries conceived and the later named pulse', () => {
    const f = idx.getWork('forteller');
    expect(f?.conceived).toBe('2025-08-01');
    expect(f?.named).toBe('2026-03-21');
  });

  it('the edelmore split: diary and reader present, edelmore id retired', () => {
    expect(idx.getWork('edelmore')).toBeUndefined();
    expect(idx.getWork('edelmore-diary')?.conceived).toBe('2026-05-14');
    expect(idx.getOutgoing('edelmore-reader', 'descends_from').map((e) => e.target)).toEqual([
      'edelmore-diary',
    ]);
  });

  it('every non-archived work carries an ISO conceived date', () => {
    for (const w of idx.works()) {
      if (w.status === 'archived') continue;
      expect(w.conceived).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('the venues: the Substack carries 16 essays, Medium 2 (re-pinned at ho-08.66: the Destructive Interference draft left the catalog)', () => {
    expect(idx.venueWorks('constructive-interference')).toHaveLength(16);
    expect(idx.venueWorks('medium-outlet').map((w) => w.id).sort()).toEqual([
      'everybody-is-lying',
      'i-just-want-to-own-my-audiobooks',
    ]);
    expect(idx.venue('the-wrong-rand')).toBeNull();
    expect(idx.venue('constructive-interference')).toBeNull();
  });
});

describe('the completion rule on the imported catalog (ho-08.55 Decision 3)', () => {
  it('holds the export\'s 79 public works less the one unpublished essay, and none of the retired fields (re-pinned at ho-08.66)', () => {
    expect(idx.works()).toHaveLength(78);
    expect(data).not.toHaveProperty('work_groups');
    for (const w of data.works) {
      expect(w, w.id).not.toHaveProperty('group');
      expect(w, w.id).not.toHaveProperty('sort_order_within_group');
    }
  });

  it('draws 67 works: Software 22, Human/AI Collaboration 7, Method 8, Writing 26, Endeavors 4', () => {
    const drawn = idx.works().filter(sampled);
    expect(drawn).toHaveLength(67);
    expect(Object.fromEntries(idx.doors().map((d) => [d.id, drawn.filter((w) => w.door === d.id).length]))).toEqual({
      software: 22,
      'human-ai-collaboration': 7,
      method: 8,
      writing: 26,
      endeavors: 4,
    });
  });

  it('keeps an undrawn work in the Indexer with its edges', () => {
    const kinhin = idx.getWork('kinhin');
    expect(kinhin && sampled(kinhin)).toBe(false); // a seed, ruled off the map
    expect(idx.getOutgoing('kinhin', 'operationalizes').map((e) => e.target)).toEqual(['ho-system']);
  });
});

describe('the column\'s queries on the real catalog (ho-08.57)', () => {
  const real = createIndexer(JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8')));

  it('each door leads with the feature Keisaku sends', () => {
    expect(real.doors().map((d) => real.leadFeature(d.id)?.id)).toEqual([
      'palana', 'shodo', 'ho-system', 'constructive-interference', 'blueprint-for-creativity',
    ]);
  });

  it('search finds by name without its accents, by tag and by tech stack', () => {
    expect(real.search('shodo').map((w) => w.id)).toContain('shodo');
    expect(real.search('sqlite vec').map((w) => w.id)).toContain('shodo');
    expect(real.search('palana').map((w) => w.id)).toContain('palana');
  });
});
