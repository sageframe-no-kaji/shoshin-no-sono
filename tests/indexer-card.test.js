/**
 * What a work's card asks of the Indexer (ho-08.58 Decision 5): where the work
 * goes, with its main link first; the range it is part of, with the range's
 * summit; and its related works in both directions, in plain words.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createIndexer, RELATION_WORDS } from '../src/indexer.js';

const real = createIndexer(JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8')));

/**
 * A work for the small catalog.
 * @param {string} id @param {Record<string, unknown>} [more] @returns {any}
 */
const work = (id, more = {}) => ({
  id,
  name: id.toUpperCase(),
  door: 'd',
  featured: false,
  importance: 1,
  media: ['software'],
  type: ['application'],
  themes: [],
  tags: [],
  status: 'shipped',
  deployment: [],
  relationships: [],
  ...more,
});

/** @type {any} */
const small = {
  doors: [{ id: 'd', number: 1, name: 'D', intro: null }],
  families: [
    { id: 'named', name: 'Named', closeness: 'suite', peak_id: 'n2', parent: null, description: null, color: null },
    { id: 'peers', name: 'Peers (仲間)', closeness: 'kindred', peak_id: null, parent: null, description: null, color: null },
    { id: 'empty', name: 'Empty', closeness: 'kindred', peak_id: null, parent: null, description: null, color: null },
  ],
  works: [
    work('a', {
      deployment: [{ label: 'none', url: null }, { label: 'Repo', url: 'https://github.com/x/a' }, { label: 'Site', url: 'https://a.example' }],
      relationships: [
        { target: 'b', type: 'paired_with' },
        { target: 'c', type: 'succeeded_by' },
        { target: 'b', type: 'validates' },
        { target: 'a', type: 'companion_to' },
        { target: 'e', type: 'invented_type' },
      ],
    }),
    work('b'),
    work('c', { relationships: [{ target: 'd', type: 'succeeds' }] }),
    work('d', { family: 'named', importance: 9 }),
    work('e', { type: ['writing'], relationships: [{ target: 'b', type: 'argues_for' }] }),
    work('n1', { family: 'named', importance: 3 }),
    work('n2', { family: 'named', importance: 2 }),
    work('p1', { family: 'peers', importance: 4 }),
    work('p2', { family: 'peers', importance: 7 }),
    work('p3', { family: 'peers', importance: 7 }),
    work('f', { media: ['writing'], type: undefined, relationships: [{ target: 'b', type: 'documents' }] }),
  ],
};
const idx = createIndexer(small);

describe('links and the main link', () => {
  it('lists the deployments that carry a link, in order, the first the main', () => {
    expect(idx.links('a').map((d) => d.label)).toEqual(['Repo', 'Site']);
    expect(idx.mainLink('a')).toEqual({ label: 'Repo', url: 'https://github.com/x/a' });
  });

  it('a work with no link, or none the catalog holds, has none', () => {
    expect(idx.links('b')).toEqual([]);
    expect(idx.mainLink('b')).toBeNull();
    expect(idx.links('no-such-work')).toEqual([]);
    expect(idx.mainLink('no-such-work')).toBeNull();
  });

  it('answers copies', () => {
    const first = idx.links('a')[0];
    first.label = 'changed';
    expect(idx.links('a')[0].label).toBe('Repo');
  });

  it("Shodō's main link is its first deployment with one", () => {
    expect(real.mainLink('shodo')?.url).toBe('https://github.com/sageframe-no-kaji/shodo');
    expect(real.links('shodo').map((d) => d.label)).toEqual(['GitHub repo', 'Live demo']);
  });
});

describe('the range a work is part of', () => {
  it("names the family's peak_id as its summit when the family names one", () => {
    const r = idx.rangeOf('d');
    expect(r?.family.id).toBe('named');
    expect(r?.summit?.id).toBe('n2');
  });

  it('else the member of highest importance, the first on a tie', () => {
    expect(idx.rangeOf('p1')?.summit?.id).toBe('p2');
  });

  it('a rangeless work, or one the catalog does not hold, has none', () => {
    expect(idx.rangeOf('a')).toBeNull();
    expect(idx.rangeOf('no-such-work')).toBeNull();
  });

  it("a Sageframe tool's range is Sageframe's, its summit Sageframe", () => {
    const r = real.rangeOf('keisaku');
    expect(r?.family.name).toBe('Sageframe');
    expect(r?.summit?.id).toBe('sageframe');
    expect(real.rangeOf('sageframe')?.summit?.id).toBe('sageframe');
  });

  it('a range that names a summit keeps it', () => {
    expect(real.rangeOf('ssh-actually')?.summit?.id).toBe('star-actually');
  });
});

describe('related works, both ways, in plain words', () => {
  it('reads the edges from it first, then the edges to it; each work once; never itself', () => {
    expect(idx.related('a').map((r) => [r.work.id, r.relation])).toEqual([
      ['b', 'paired with'],
      ['c', 'its successor'],
      ['e', 'invented type'],
    ]);
  });

  it('reads an edge declared on the other from its side', () => {
    // a succeeded_by c, and c succeeds d: both came before c.
    expect(idx.related('c').map((r) => [r.work.id, r.relation])).toEqual([
      ['a', 'its predecessor'],
      ['d', 'its predecessor'],
    ]);
    expect(idx.related('d').map((r) => [r.work.id, r.relation])).toEqual([['c', 'its successor']]);
  });

  it('says "the essay" of a writing that argues for the work, and "an essay" of one that writes about it', () => {
    const b = idx.related('b');
    expect(b.find((r) => r.work.id === 'e')?.relation).toBe('the essay that argues for it');
    expect(b.find((r) => r.work.id === 'f')?.relation).toBe('an essay about it');
    expect(b.find((r) => r.work.id === 'a')?.relation).toBe('paired with');
    // An edge type with no words reads as its name, either way.
    expect(idx.related('e').map((r) => r.relation)).toEqual(['what it argues for', 'invented type']);
  });

  it('a work with no relations, or none the catalog holds, has none', () => {
    expect(idx.related('n1')).toEqual([]);
    expect(idx.related('no-such-work')).toEqual([]);
  });

  it("Shodō's are the board's: Sutra paired with it, the essay that argues for it", () => {
    expect(real.related('shodo').map((r) => [r.work.name, r.relation])).toEqual([
      ['Sutra', 'paired with'],
      ['Thinking Outside the Skull', 'the essay that argues for it'],
    ]);
  });

  it('every edge type in the catalog has its plain words', () => {
    const types = new Set(real.works().flatMap((w) => w.relationships.map((r) => (r.type === 'succeeds' ? 'succeeded_by' : r.type))));
    for (const t of types) expect(RELATION_WORDS[t], t).toBeTruthy();
  });
});
