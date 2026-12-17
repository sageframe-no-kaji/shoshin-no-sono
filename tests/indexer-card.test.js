/**
 * What a work's card asks of the Indexer (ho-08.58 Decision 5): where the work
 * goes, with its main link first; the range it is part of, with the range's
 * summit; and its related works in both directions, in plain words.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { RELATION_WORDS, RULED_SUMMITS, createIndexer, isCodeLink, isPiece, publisherOf } from '../src/indexer.js';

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
    // The work's own site leads its repository (Andrew's ruling, 14 December).
    expect(idx.links('a').map((d) => d.label)).toEqual(['Site', 'Repo']);
    expect(idx.mainLink('a')).toEqual({ label: 'Site', url: 'https://a.example' });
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
    expect(idx.links('a')[0].label).toBe('Site');
  });

  it("a work's own site leads and its code follows (Andrew's ruling, 14 December), on the real catalog", () => {
    expect(real.mainLink('atmarcus-net')?.url).toBe('https://atmarcus.net');
    expect(real.mainLink('alone-together')?.url).toBe('https://alonetogethercommunity.org');
    expect(real.mainLink('shodo')?.url).toBe('https://shodo.sageframe.net');
    expect(real.links('shodo').map((d) => d.label)).toEqual(['Live demo']); // its repository is private (ho-08.66)
    expect(real.links('kanyo').map((d) => d.label)).toEqual(['Live viewer', 'GitHub repo']);
    expect(real.mainLink('edelmore-diary')?.url).toBe('https://edelmore.sageframe.net');
    expect(real.links('edelmore-diary').map((d) => d.url)).toEqual([
      'https://edelmore.sageframe.net',
      'https://github.com/sageframe-no-kaji/edelmore-diary',
      'https://ghcr.io/sageframe-no-kaji/edelmore-diary',
    ]);
    expect(real.mainLink('blueprint-for-creativity')?.url).toBe('https://blueprintforcreativity.com');
    expect(real.mainLink('maitri-massage')?.url).toBe('https://maitrimassage.com');
    expect(real.mainLink('keisaku')?.url).toBe('https://github.com/sageframe-no-kaji/keisaku');
  });

  it('no work leads with code while it has a site of its own', () => {
    for (const w of real.works()) {
      const links = real.links(w.id);
      if (links.some((d) => !isCodeLink(d))) expect(isCodeLink(links[0]), w.id).toBe(false);
    }
  });

  it('reads code links by host', () => {
    expect(isCodeLink({ url: 'https://github.com/a/b' })).toBe(true);
    expect(isCodeLink({ url: 'https://GHCR.io/a/b' })).toBe(true);
    expect(isCodeLink({ url: 'https://a.example' })).toBe(false);
    expect(isCodeLink({ url: null })).toBe(false);
    expect(isCodeLink({ url: 'not a url' })).toBe(false);
  });
});

describe('the range a work is part of', () => {
  it("names the family's peak_id as its summit when the family names one", () => {
    const r = idx.rangeOf('d');
    expect(r?.family.id).toBe('named');
    expect(r?.summit?.id).toBe('n2');
  });

  it('names no summit for a family of peers: no member is guessed to lead it', () => {
    expect(idx.rangeOf('p1')).toEqual({ family: small.families[1], summit: null, links: [] });
    expect(idx.rangeOf('p2')?.summit).toBeNull();
  });

  it("answers the family's own destinations, the ones with a link, as copies", () => {
    const withSite = createIndexer({
      ...small,
      families: [{ ...small.families[1], deployment: [{ label: 'none', url: null }, { label: 'Site', url: 'https://peers.example' }] }],
      works: small.works.filter((/** @type {any} */ w) => w.family === 'peers'),
    });
    const r = withSite.rangeOf('p1');
    expect(r?.links).toEqual([{ label: 'Site', url: 'https://peers.example' }]);
    if (r) r.links[0].label = 'changed';
    expect(withSite.rangeOf('p1')?.links[0].label).toBe('Site');
  });

  it('a rangeless work, or one the catalog does not hold, has none', () => {
    expect(idx.rangeOf('a')).toBeNull();
    expect(idx.rangeOf('no-such-work')).toBeNull();
  });

  it('names no summit for the real families of peers: Constructive Interference, Edelmore, Endeavors', () => {
    expect(real.rangeOf('impedance')?.summit).toBeNull();
    expect(real.rangeOf('constructive-interference')?.summit).toBeNull();
    expect(real.rangeOf('edelmore-reader')?.summit).toBeNull();
    expect(real.rangeOf('blueprint-for-creativity')?.summit).toBeNull();
    expect(RULED_SUMMITS).toEqual({ sageframe: 'sageframe' });
  });

  it("answers the Interference family's site for its members", () => {
    for (const w of real.familyMembers('constructive-interference')) {
      expect(real.rangeOf(w.id)?.links.map((d) => d.url)).toEqual(['https://interference.sageframe.net']);
    }
  });

  it("a Sageframe tool's range is Sageframe's, its summit Sageframe by the owner's ruling", () => {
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

describe('where a writing is published (ho-08.66)', () => {
  it('its link says so, from its own host; a publication and any other work keep the catalog’s words', () => {
    const label = (/** @type {string} */ id) => real.links(id).map((d) => d.label);
    expect(label('three-hours')).toEqual(['Read on Substack']);
    expect(label('everybody-is-lying')).toEqual(['Read on Medium']);
    expect(label('the-wrong-rand')).toEqual(['Read on LinkedIn']);
    expect(label('judgment-at-scale')).toEqual(['Read on atmarcus.net']);
    expect(label('pink-teaming-manifesto')).toEqual(['Read on pinkteaming.net', 'Read on Substack']);
    expect(label('constructive-interference')).toEqual(['Substack — Constructive Interference']);
    expect(label('medium-outlet')).toEqual(['Medium']);
    expect(label('kanyo')).toEqual(['Live viewer', 'GitHub repo']);
  });

  it('a publication typed writing is not a piece: the catalog holds it of itself', () => {
    for (const id of ['constructive-interference', 'medium-outlet']) {
      const w = /** @type {import('../src/indexer.js').Work} */ (real.getWork(id));
      expect(w.type, id).toContain('writing');
      expect(isPiece(w), id).toBe(false);
    }
    const piece = { type: ['writing'], source_kind: 'essay' };
    expect(isPiece(/** @type {any} a work's two fields that decide it */ (piece))).toBe(true);
    expect(isPiece(/** @type {any} */ ({ ...piece, source_kind: 'repo' }))).toBe(true);
    expect(isPiece(/** @type {any} */ ({ ...piece, source_kind: 'catalog' }))).toBe(false);
    expect(isPiece(/** @type {any} */ ({ ...piece, type: ['instrument'] }))).toBe(false);
  });

  it('every piece of writing with an address says "Read on"', () => {
    for (const w of real.works().filter(isPiece)) for (const d of real.links(w.id)) expect(d.label, w.id).toMatch(/^Read on \S/);
  });

  it('two links to one page are one, the first', () => {
    expect(real.links('the-empty-container').map((d) => d.url)).toEqual(['https://atmarcus.net/work/empty-container']);
    expect(real.links('kanyo')).toHaveLength(2);
  });

  it('knows a publisher by its host, and nothing by an address that is none', () => {
    expect(publisherOf('https://sageframe.substack.com/p/x')).toBe('Substack');
    expect(publisherOf('https://www.linkedin.com/pulse/x/')).toBe('LinkedIn');
    expect(publisherOf('https://notmedium.com/x')).toBe('notmedium.com');
    expect(publisherOf('nowhere')).toBeNull();
  });
});
