import { describe, it, expect, vi, afterEach } from 'vitest';
import { createIndexer, loadWorks, doorOrder, foldForSearch } from '../src/indexer.js';

/**
 * Minimal synthetic catalog exercising every normalization rule: a symmetric
 * pair (declared once), a companion edge, a `succeeds` declaration (canonical
 * conversion), documents edges at mixed strengths, a writing work with no
 * documents edges, and an articulated edge.
 *
 * Cast to any: fixture works carry only the fields the Indexer reads — padding
 * all 29 schema fields here would bury what each case tests. The real-data
 * suite below exercises fully-shaped entries.
 * @type {any}
 */
const fixture = {
  doors: [
    { id: 'tools', number: 2, name: 'Tools', intro: '' },
    { id: 'method', number: 1, name: 'Method', intro: '' },
  ],
  works: [
    {
      id: 'alpha',
      door: 'method',
      media: ['methodology'],
      themes: ['craft'],
      status: 'shipped',
      sort_order_within_door: 10,
      relationships: [],
    },
    {
      id: 'beta',
      door: 'tools',
      media: ['software'],
      themes: ['craft'],
      status: 'shipped',
      sort_order_within_door: 20,
      relationships: [
        { target: 'alpha', type: 'validates', strength: null, articulated_in: 'delta', note: null },
        { target: 'gamma', type: 'paired_with', strength: null, articulated_in: null, note: null },
      ],
    },
    {
      id: 'gamma',
      door: 'tools',
      media: ['software'],
      themes: ['agency'],
      status: 'in-development',
      sort_order_within_door: 10,
      relationships: [
        // gamma succeeds alpha ≡ alpha succeeded_by gamma
        { target: 'alpha', type: 'succeeds', strength: null, articulated_in: null, note: null },
      ],
    },
    {
      id: 'delta',
      door: 'method',
      media: ['writing'],
      themes: ['craft', 'agency'],
      status: 'published',
      sort_order_within_door: 20,
      relationships: [
        { target: 'beta', type: 'documents', strength: 3, articulated_in: null, note: null },
        { target: 'alpha', type: 'documents', strength: 2, articulated_in: null, note: null },
      ],
    },
    {
      id: 'epsilon',
      door: 'method',
      media: ['writing'],
      themes: ['agency'],
      status: 'published',
      sort_order_within_door: 30,
      relationships: [
        // optional fields deliberately omitted — exercises the ?? null normalization
        { target: 'beta', type: 'argues_for' },
      ],
    },
  ],
};

describe('createIndexer on the fixture', () => {
  const idx = createIndexer(fixture);

  it('getWork returns the work, or undefined for unknown ids', () => {
    expect(idx.getWork('alpha')?.id).toBe('alpha');
    expect(idx.getWork('nope')).toBeUndefined();
  });

  it('symmetric edges answer from both endpoints, in both directions', () => {
    expect(idx.getOutgoing('beta', 'paired_with').map((e) => e.target)).toEqual(['gamma']);
    expect(idx.getOutgoing('gamma', 'paired_with').map((e) => e.target)).toEqual(['beta']);
    expect(idx.getIncoming('beta', 'paired_with')).toHaveLength(1);
    expect(idx.getIncoming('gamma', 'paired_with')).toHaveLength(1);
    expect(idx.getOutgoing('gamma', 'paired_with')[0].declaredOn).toBe('beta');
  });

  it('succeeds declarations normalize to canonical succeeded_by', () => {
    const out = idx.getOutgoing('alpha', 'succeeded_by');
    expect(out).toHaveLength(1);
    expect(out[0].target).toBe('gamma');
    expect(out[0].declaredOn).toBe('gamma');
  });

  it('the succeeds alias answers consistently from both ends', () => {
    expect(idx.getOutgoing('gamma', 'succeeds').map((e) => e.target)).toEqual(['alpha']);
    expect(idx.getIncoming('alpha', 'succeeds').map((e) => e.source)).toEqual(['gamma']);
    expect(idx.getOutgoing('alpha', 'succeeds')).toEqual([]);
  });

  it('settlementWeight is ln(1+sum of documents strengths), 0 with no documents edges', () => {
    expect(idx.settlementWeight('delta')).toBeCloseTo(Math.log(1 + 5), 10);
    expect(idx.settlementWeight('epsilon')).toBe(0);
    expect(idx.settlementWeight('alpha')).toBe(0);
    expect(idx.settlementWeight('unknown')).toBe(0);
  });

  it('membership queries answer, and unknown keys return empty arrays', () => {
    expect(idx.worksByTheme('craft').map((w) => w.id)).toEqual(['alpha', 'beta', 'delta']);
    expect(idx.worksByMedia('writing').map((w) => w.id)).toEqual(['delta', 'epsilon']);
    expect(idx.worksByStatus('in-development').map((w) => w.id)).toEqual(['gamma']);
    expect(idx.worksByTheme('continuity')).toEqual([]);
    expect(idx.worksByDoor('nope')).toEqual([]);
  });

  it('doors are ordered by number; door members by rank where there is no feature', () => {
    expect(idx.doors().map((d) => d.id)).toEqual(['method', 'tools']);
    expect(idx.worksByDoor('tools').map((w) => w.id)).toEqual(['gamma', 'beta']);
  });

  it('a catalog with no doors answers none', () => {
    expect(createIndexer(/** @type {any} */ ({ works: [] })).doors()).toEqual([]);
  });

  it('articulatesEdge resolves the articulating essay, null when absent', () => {
    expect(idx.articulatesEdge('beta', 'alpha', 'validates')).toBe('delta');
    expect(idx.articulatesEdge('delta', 'beta', 'documents')).toBeNull();
    expect(idx.articulatesEdge('alpha', 'beta', 'validates')).toBeNull();
  });

  it('getIncoming without a type filter returns everything pointing at a work', () => {
    // gamma's `succeeds alpha` normalizes to canonical alpha→gamma, so it is
    // OUTGOING from alpha — not in this list. Incoming: beta (validates), delta (documents).
    const sources = idx.getIncoming('alpha').map((e) => e.source);
    expect(sources.sort()).toEqual(['beta', 'delta']);
  });

  it('the API and its edges are frozen', () => {
    expect(Object.isFrozen(idx)).toBe(true);
    const edge = idx.getOutgoing('beta', 'validates')[0];
    expect(Object.isFrozen(edge)).toBe(true);
  });

  it('works() returns all entries', () => {
    expect(idx.works()).toHaveLength(5);
  });

  it('edge queries on unknown ids return empty arrays, through the alias too', () => {
    expect(idx.getIncoming('unknown')).toEqual([]);
    expect(idx.getOutgoing('unknown')).toEqual([]);
    expect(idx.getIncoming('unknown', 'succeeds')).toEqual([]);
    expect(idx.getOutgoing('unknown', 'succeeds')).toEqual([]);
  });

  it('omitted optional edge fields normalize to null', () => {
    const edge = idx.getOutgoing('epsilon', 'argues_for')[0];
    expect(edge.strength).toBeNull();
    expect(edge.articulated_in).toBeNull();
    expect(edge.note).toBeNull();
  });
});

describe('createIndexer integrity checks', () => {
  it('throws on a dangling relationship target, naming the edge', () => {
    /** @type {any} */
    const bad = {
      doors: [],
      works: [
        {
          id: 'a',
          door: 'g',
          media: ['software'],
          themes: ['craft'],
          status: 'shipped',
          sort_order_within_door: 10,
          relationships: [{ target: 'ghost', type: 'validates', strength: null }],
        },
      ],
    };
    expect(() => createIndexer(bad)).toThrowError(/dangling relationship target a -> ghost/);
  });

  it('throws on a dangling articulated_in', () => {
    /** @type {any} */
    const bad = {
      doors: [],
      works: [
        {
          id: 'a',
          door: 'g',
          media: ['software'],
          themes: ['craft'],
          status: 'shipped',
          sort_order_within_door: 10,
          relationships: [],
        },
        {
          id: 'b',
          door: 'g',
          media: ['software'],
          themes: ['craft'],
          status: 'shipped',
          sort_order_within_door: 20,
          relationships: [
            { target: 'a', type: 'validates', strength: null, articulated_in: 'ghost-essay' },
          ],
        },
      ],
    };
    expect(() => createIndexer(bad)).toThrowError(/dangling articulated_in b -> a: ghost-essay/);
  });
});

describe('loadWorks', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('fetches and parses the catalog', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => ({ works: [] }) })),
    );
    const data = await loadWorks('/works.json');
    expect(data).toEqual({ works: [] });
  });

  it('throws on a non-ok response', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404 })));
    await expect(loadWorks('/missing.json')).rejects.toThrowError(/HTTP 404/);
  });
});

describe('the family (range) API — schema v5/v5.1', () => {
  /** A small family fixture: a parent range with one child, a bonded pair, and
   * a rangeless work. Cast to any for the same reason as the main fixture.
   * @type {any} */
  const famFixture = {
    doors: [{ id: 'tools', number: 1, name: 'Tools', intro: '' }],
    works: [
      { id: 'kanyo', door: 'tools', media: [], themes: [], status: 'shipped', sort_order_within_door: 10, relationships: [], family: 'kanyo', peak: 'peak' },
      { id: 'viewer', door: 'tools', media: [], themes: [], status: 'shipped', sort_order_within_door: 20, relationships: [], family: 'kanyo', peak: 'sub-peak' },
      { id: 'palana', door: 'tools', media: [], themes: [], status: 'shipped', sort_order_within_door: 30, relationships: [], family: 'shojiki', peak: 'peak' },
      { id: 'forteller', door: 'tools', media: [], themes: [], status: 'shipped', sort_order_within_door: 40, relationships: [], family: 'shojiki', peak: 'sub-peak', peak_of: 'palana' },
      { id: 'lone', door: 'tools', media: [], themes: [], status: 'shipped', sort_order_within_door: 50, relationships: [] },
    ],
    families: [
      { id: 'kanyo', name: 'Kanyō', closeness: 'bonded', peak_id: 'kanyo', parent: null, description: null, color: '#8A6D3B' },
      { id: 'ops', name: 'Ops', closeness: 'suite', peak_id: null, parent: null, description: null, color: null },
      { id: 'shojiki', name: 'Shōjiki (正直)', closeness: 'suite', peak_id: 'palana', parent: 'ops', description: null, color: null },
    ],
  };
  const fam = createIndexer(famFixture);

  it('families() returns the block in catalog order; getFamily resolves', () => {
    expect(fam.families().map((f) => f.id)).toEqual(['kanyo', 'ops', 'shojiki']);
    expect(fam.getFamily('shojiki')?.parent).toBe('ops');
    expect(fam.getFamily('ghost')).toBeUndefined();
  });

  it('familyMembers gathers claiming works; rangeless works claim nothing', () => {
    expect(fam.familyMembers('kanyo').map((w) => w.id)).toEqual(['kanyo', 'viewer']);
    expect(fam.familyMembers('ops')).toEqual([]);
    expect(fam.familyMembers('ghost')).toEqual([]);
  });

  it('familyChildren resolves one level of nesting', () => {
    expect(fam.familyChildren('ops').map((f) => f.id)).toEqual(['shojiki']);
    expect(fam.familyChildren('kanyo')).toEqual([]);
  });

  it('a pre-v5 catalog (no families block) answers empty everywhere', () => {
    const plain = createIndexer(fixture);
    expect(plain.families()).toEqual([]);
    expect(plain.familyMembers('anything')).toEqual([]);
    expect(plain.familyChildren('anything')).toEqual([]);
  });

  it('throws on a work claiming a dangling family', () => {
    const bad = { ...famFixture, works: [...famFixture.works, { id: 'x', door: 'tools', media: [], themes: [], status: 'shipped', sort_order_within_door: 60, relationships: [], family: 'ghost' }] };
    expect(() => createIndexer(bad)).toThrowError(/x claims a dangling family ghost/);
  });

  it('throws on peak_of naming a non-sibling', () => {
    const works = famFixture.works.map((/** @type {any} */ w) =>
      w.id === 'forteller' ? { ...w, peak_of: 'kanyo' } : w,
    );
    expect(() => createIndexer({ ...famFixture, works })).toThrowError(/peak_of kanyo is not a sibling/);
  });

  it('throws on a dangling family peak_id, a dangling parent, and two-level nesting', () => {
    const withFams = (/** @type {any[]} */ families) => ({ ...famFixture, works: famFixture.works.filter((/** @type {any} */ w) => w.family == null), families });
    expect(() => createIndexer(withFams([{ id: 'f', name: 'F', closeness: 'suite', peak_id: 'ghost', parent: null }]))).toThrowError(/dangling peak_id ghost/);
    expect(() => createIndexer(withFams([{ id: 'f', name: 'F', closeness: 'suite', peak_id: null, parent: 'ghost' }]))).toThrowError(/dangling parent ghost/);
    expect(() =>
      createIndexer(
        withFams([
          { id: 'a', name: 'A', closeness: 'suite', peak_id: null, parent: null },
          { id: 'b', name: 'B', closeness: 'suite', peak_id: null, parent: 'a' },
          { id: 'c', name: 'C', closeness: 'suite', peak_id: null, parent: 'b' },
        ]),
      ),
    ).toThrowError(/nesting is one level — c → b → a/);
  });
});

describe('the order within a door (ho-08.55 Decision 2)', () => {
  /** @param {string} id @param {object} fields @returns {any} */
  const w = (id, fields) => ({ id, name: id, door: 'd', importance: 5, featured: false, media: [], themes: [], status: 'shipped', relationships: [], ...fields });
  const idx = createIndexer(/** @type {any} */ ({
    doors: [{ id: 'd', number: 1, name: 'D', intro: null }],
    works: [
      w('zeta', {}),
      w('alpha', {}),
      w('ranked-late', { sort_order_within_door: 30 }),
      w('ranked-early', { sort_order_within_door: 10 }),
      w('ranked-tie-b', { sort_order_within_door: 20 }),
      w('ranked-tie-a', { sort_order_within_door: 20 }),
      w('feature-low', { featured: true, importance: 4, sort_order_within_door: 1 }),
      w('feature-high', { featured: true, importance: 9 }),
      w('feature-tie-b', { featured: true, importance: 4, sort_order_within_door: 5 }),
    ],
  }));

  it('leads with the features, the highest importance first; then the ranked works; then name, A–Z', () => {
    expect(idx.worksByDoor('d').map((x) => x.id)).toEqual([
      'feature-high',
      'feature-low',
      'feature-tie-b',
      'ranked-early',
      'ranked-tie-a',
      'ranked-tie-b',
      'ranked-late',
      'alpha',
      'zeta',
    ]);
  });

  it('orders by id where a fixture gives no name', () => {
    expect(doorOrder(/** @type {any} */ ({ id: 'b', featured: false }), /** @type {any} */ ({ id: 'a', featured: false }))).toBeGreaterThan(0);
  });
});

describe('the venue queries (ho-08.2)', () => {
  /** @param {string} id @param {string | null} outlet @returns {any} */
  const w = (id, outlet) => ({ id, door: 'writing', media: ['writing'], themes: [], status: 'published', sort_order_within_door: 1, relationships: [], outlet });
  /** @type {any} */
  const venues = {
    doors: [{ id: 'writing', number: 1, name: 'Writing', intro: '' }],
    works: [
      w('constructive-interference', 'Substack — Constructive Interference'),
      w('essay-a', 'Substack — Constructive Interference'),
      w('essay-b', 'Substack — Constructive Interference'),
      w('essay-m', 'Medium'),
      w('essay-l', 'LinkedIn'),
      w('essay-none', null),
    ],
  };
  const idx = createIndexer(venues);

  it('venue answers the venue work id for a listed outlet', () => {
    expect(idx.venue('essay-a')).toBe('constructive-interference');
  });

  it('a venue is not published through itself', () => {
    expect(idx.venue('constructive-interference')).toBeNull();
    expect(idx.venueWorks('constructive-interference').map((x) => x.id)).toEqual(['essay-a', 'essay-b']);
  });

  it('an unlisted outlet, a null outlet and an unknown id answer null', () => {
    expect(idx.venue('essay-l')).toBeNull();
    expect(idx.venue('essay-none')).toBeNull();
    expect(idx.venue('nope')).toBeNull();
  });

  it('a listed outlet whose venue work is absent answers null', () => {
    expect(idx.venue('essay-m')).toBeNull();
    expect(idx.venueWorks('medium-outlet')).toEqual([]);
  });

  it('venueWorks is empty for a work that is not a venue', () => {
    expect(idx.venueWorks('essay-a')).toEqual([]);
  });
});

describe('the column\'s queries (ho-08.57)', () => {
  /** @type {any} */
  const catalog = {
    doors: [{ id: 'd', number: 1, name: 'D', intro: null }, { id: 'e', number: 2, name: 'E', intro: null }],
    theme_labels: { 'human-ai-collaboration': 'human/AI collaboration' },
    works: [
      { id: 'low', name: 'Low', door: 'd', featured: true, importance: 3, media: ['software'], themes: [], tags: [], tech_stack: null, status: 'shipped', relationships: [] },
      { id: 'high', name: 'Hōzō', door: 'd', featured: true, importance: 8, media: ['software'], themes: ['human-ai-collaboration'], tags: ['zfs-snapshots'], tech_stack: 'Python (fastapi)', status: 'shipped', relationships: [] },
      { id: 'plain', name: 'Pālana', door: 'e', featured: false, importance: 9, media: ['writing'], themes: [], status: 'shipped', relationships: [] },
    ],
  };
  const idx = createIndexer(catalog);
  const ids = (/** @type {string} */ q) => idx.search(q).map((w) => w.id);

  it('leadFeature is the door\'s featured work with the highest importance, or null', () => {
    expect(idx.leadFeature('d')?.id).toBe('high');
    expect(idx.leadFeature('e')).toBeNull();
    expect(idx.leadFeature('nowhere')).toBeNull();
  });

  it('search folds accents and case, and reads joiners as spaces', () => {
    expect(foldForSearch('  Hōzō/ZFS-snap_shot  ')).toBe('hozo zfs snap shot');
    expect(ids('PALANA')).toEqual(['plain']);
    expect(ids('hozo')).toEqual(['high']);
  });

  it('search reads the name, tags, tech stack and themes by id and label', () => {
    expect(ids('zfs snapshots')).toEqual(['high']);
    expect(ids('fastapi')).toEqual(['high']);
    expect(ids('human/AI')).toEqual(['high']);
    expect(ids('human-ai-collaboration')).toEqual(['high']);
  });

  it('search needs every word, takes a word\'s start, and does not read media', () => {
    expect(ids('hoz pyth')).toEqual(['high']);
    expect(ids('hozo palana')).toEqual([]);
    expect(ids('writing')).toEqual([]);
  });

  it('a blank search matches every work, in catalog order', () => {
    expect(ids('')).toEqual(['low', 'high', 'plain']);
    expect(ids('   ')).toEqual(['low', 'high', 'plain']);
  });
});
