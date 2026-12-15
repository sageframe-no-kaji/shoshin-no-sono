import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  normalizeRepo,
  mergeDeployments,
  mergeRelationships,
  mergeSharedWork,
  scaffoldWork,
  buildWorksNext,
  catalogId,
  chicago,
  CLASSIFICATION,
  isClosedLink,
  isUnpublishedWriting,
  withoutClosedLinks,
  withoutEndeavorCode,
} from '../scripts/build-works-next.mjs';

/** @returns {any} a fresh parse of the real corpus — mutations stay test-local */
const real = () => JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8'));

describe('normalizeRepo', () => {
  it('rewrites ssh remotes to public https URLs', () => {
    expect(normalizeRepo('git@github-no-kaji:sageframe-no-kaji/kiku.git')).toBe(
      'https://github.com/sageframe-no-kaji/kiku',
    );
  });

  it('strips .git from https URLs and passes clean URLs through', () => {
    expect(normalizeRepo('https://github.com/sageframe-no-kaji/keisaku.git')).toBe(
      'https://github.com/sageframe-no-kaji/keisaku',
    );
    expect(normalizeRepo('https://github.com/sageframe-no-kaji/hozo')).toBe(
      'https://github.com/sageframe-no-kaji/hozo',
    );
  });

  it('passes null through', () => {
    expect(normalizeRepo(null)).toBeNull();
    expect(normalizeRepo(undefined)).toBeNull();
  });
});

describe('mergeDeployments', () => {
  it('appends new URLs, dedupes existing ones, and drops URL-less entries', () => {
    const base = [{ label: 'Live', url: 'https://a.example' }];
    const incoming = [
      { label: 'Live again', url: 'https://a.example' },
      { label: 'PyPI package' }, // no url — a CTA needs somewhere to go
      { label: 'Repo', url: 'https://b.example' },
    ];
    expect(mergeDeployments(base, incoming)).toEqual([
      { label: 'Live', url: 'https://a.example' },
      { label: 'Repo', url: 'https://b.example' },
    ]);
  });

  it('tolerates missing lists and label-less entries', () => {
    expect(mergeDeployments(/** @type {any} */ (undefined), [{ url: 'https://c.example' }])).toEqual([
      { label: 'Link', url: 'https://c.example' },
    ]);
  });
});

describe('mergeRelationships', () => {
  const base = [
    { target: 'ho-system', type: 'validates', strength: null, articulated_in: null, note: 'old note' },
  ];

  it('refreshes note, articulated_in, and strength on an existing edge', () => {
    const merged = mergeRelationships(base, [
      { target: 'ho-system', type: 'validates', articulated_in: 'three-hours', note: 'new note' },
    ]);
    expect(merged).toEqual([
      {
        target: 'ho-system',
        type: 'validates',
        strength: null,
        articulated_in: 'three-hours',
        note: 'new note',
      },
    ]);
  });

  it('keeps existing values when the incoming edge is silent, and appends new edges normalized', () => {
    const merged = mergeRelationships(base, [
      { target: 'ho-system', type: 'validates' },
      { target: 'kanyo', type: 'documents', strength: 2 },
    ]);
    expect(merged[0].note).toBe('old note');
    expect(merged[1]).toEqual({
      target: 'kanyo',
      type: 'documents',
      strength: 2,
      articulated_in: null,
      note: null,
    });
  });

  it('tolerates missing lists on both sides', () => {
    expect(mergeRelationships(/** @type {any} */ (undefined), /** @type {any} */ (undefined))).toEqual([]);
  });
});

describe('mergeSharedWork', () => {
  /** @returns {any} a work-shaped fixture — tests mutate freely, so untyped by design */
  const local = () => ({
    id: 'w',
    media: ['software'],
    status: 'in-development',
    tags: ['local-tag'],
    repo: 'https://github.com/x/w',
    license: null,
    deployment: [{ label: 'Live', url: 'https://w.example' }],
    tech_stack: 'Python',
    last_updated: '2026-05-01',
    short_description: 'local short',
    substantive_description: ['local para'],
    relationships: [],
  });

  it('same view: derived freshness wins, editorial identity stays', () => {
    const merged = mergeSharedWork(local(), {
      id: 'w',
      media: ['software'],
      status: 'shipped',
      tags: ['pub-tag'],
      repo: 'git@github-no-kaji:x/w.git',
      license: 'MIT',
      deployment: [{ label: 'Repo', url: 'https://github.com/x/w' }],
      tech_stack: 'Python (typer)',
      last_updated: '2026-07-01',
      short_description: 'pub short',
      substantive_description: ['pub para'],
      relationships: [{ target: 'other', type: 'companion_to' }],
    });
    expect(merged.status).toBe('shipped');
    expect(merged.license).toBe('MIT');
    expect(merged.tech_stack).toBe('Python (typer)');
    expect(merged.last_updated).toBe('2026-07-01');
    expect(merged.tags).toEqual(['pub-tag']);
    expect(merged.short_description).toBe('pub short');
    expect(merged.substantive_description).toEqual(['pub para']);
    expect(merged.repo).toBe('https://github.com/x/w'); // local kept
    expect(merged.deployment).toHaveLength(2);
    expect(merged.relationships).toHaveLength(1);
  });

  it('same view: keeps local descriptions when the public record has no substantive form', () => {
    const merged = mergeSharedWork(local(), {
      id: 'w',
      media: ['software'],
      short_description: 'thin derived short',
      substantive_description: [],
    });
    expect(merged.short_description).toBe('local short');
    expect(merged.substantive_description).toEqual(['local para']);
  });

  it('same view: empty public tags do not clobber local tags, missing repo falls back normalized', () => {
    const l = local();
    l.repo = null;
    const merged = mergeSharedWork(l, {
      id: 'w',
      media: ['software'],
      tags: [],
      repo: 'git@github-no-kaji:x/w.git',
    });
    expect(merged.tags).toEqual(['local-tag']);
    expect(merged.repo).toBe('https://github.com/x/w');
  });

  it('same view: strips tech_stack from non-software media whatever the source says', () => {
    const l = local();
    l.media = ['methodology'];
    const merged = mergeSharedWork(l, { id: 'w', media: ['methodology'], tech_stack: 'Markdown' });
    expect(merged.tech_stack).toBeNull();
  });

  it('different view: only deployments and last_updated merge in', () => {
    const merged = mergeSharedWork(local(), {
      id: 'w',
      media: ['writing'],
      status: 'published',
      last_updated: '2026-07-09',
      deployment: [{ label: 'Essay', url: 'https://essay.example' }],
      short_description: 'the essay view',
    });
    expect(merged.status).toBe('in-development');
    expect(merged.short_description).toBe('local short');
    expect(merged.last_updated).toBe('2026-07-09');
    expect(merged.deployment.map((/** @type {any} */ d) => d.url)).toContain('https://essay.example');
  });

  it('takes the later last_updated regardless of side', () => {
    const merged = mergeSharedWork(local(), { id: 'w', media: ['software'], last_updated: '2026-04-01' });
    expect(merged.last_updated).toBe('2026-05-01');
    const l = local();
    /** @type {any} */ (l).last_updated = null; // exercise the missing-side branch
    expect(mergeSharedWork(l, { id: 'w', media: ['software'], last_updated: '2026-04-01' }).last_updated).toBe(
      '2026-04-01',
    );
  });
});

describe('scaffoldWork', () => {
  it('fills every schema field and synthesizes a repo CTA when public has no deployment', () => {
    const w = scaffoldWork({
      id: 'new-tool',
      name: 'New Tool',
      media: ['software'],
      door: 'software',
      status: 'in-development',
      repo: 'git@github-no-kaji:x/new-tool.git',
      created: '2026-06-01',
      outlet: 'Substack',
    });
    expect(w.deployment).toEqual([{ label: 'GitHub repo', url: 'https://github.com/x/new-tool' }]);
    expect(w.outlet).toBe('Substack — Constructive Interference'); // house style
    expect(w.last_updated).toBe('2026-06-01'); // falls back to created
    expect(w.images).toEqual({ preview: null, gallery: [] });
    expect(w.featured).toBe(false);
    expect(w.door).toBe('software');
    expect(w.importance).toBeNull(); // the import defaults it, and says so
    expect(w.relationships).toEqual([]);
    expect(w).not.toHaveProperty('group');
    expect(w).not.toHaveProperty('sort_order_within_group');
  });

  it('leaves deployment empty and dates unset when the record has neither', () => {
    const w = scaffoldWork({ id: 'essay', name: 'Essay', media: ['writing'] });
    expect(w.deployment).toEqual([]);
    expect(w.repo).toBeNull();
    expect(w.outlet).toBeNull();
    expect(w.door).toBeNull();
    expect(w.created).toBeNull();
    expect(w.last_updated).toBeNull();
  });

  it('normalizes relationship shapes from the public record', () => {
    const w = scaffoldWork({
      id: 'a',
      name: 'A',
      media: ['software'],
      created: '2026-06-01',
      relationships: [{ target: 'b', type: 'companion_to' }],
    });
    expect(w.relationships).toEqual([
      { target: 'b', type: 'companion_to', strength: null, articulated_in: null, note: null },
    ]);
  });
});

describe('catalogId', () => {
  it('takes a kind-qualified alias first, then a plain one, then the record id', () => {
    const map = { 'essay/shared': 'shared-essay', old: 'new' };
    expect(catalogId({ source_kind: 'essay', id: 'shared' }, map)).toBe('shared-essay');
    expect(catalogId({ source_kind: 'repo', id: 'shared' }, map)).toBe('shared');
    expect(catalogId({ source_kind: 'repo', id: 'old' }, map)).toBe('new');
  });
});

describe('chicago em-dash style', () => {
  it('closes up spaced em dashes and leaves closed ones alone', () => {
    expect(chicago('the map — the territory')).toBe('the map—the territory');
    expect(chicago('already—closed')).toBe('already—closed');
    expect(chicago(null)).toBeNull();
  });

  it('applies to every prose surface of the built catalog, and not to labels', () => {
    const local = real();
    // Every local work held by the export as it is, so the whole real corpus passes through.
    const pub = {
      ...envelope(),
      families: [{ id: 'kanyo', name: 'Kanyō', closeness: 'bonded', peak_id: 'kanyo' }],
      works: local.works.map((/** @type {any} */ w) => ({
        id: w.source_id ?? w.id, name: w.name, source_kind: w.source_kind ?? 'repo', door: 'software', media: w.media, status: w.status,
        hero: 'a hero — spaced',
      })),
    };
    const { data, counts } = buildWorksNext(local, pub, {
      id_map: { 'essay/destructive-interference': 'destructive-interference-essay' },
      families: [{ id: 'kanyo', name: 'Kanyō', closeness: 'bonded', peak_id: 'kanyo', parent: null, description: 'the pipeline — and its viewer', color: null }],
    });
    expect(counts.kept).toBe(local.works.length);
    expect(data.families[0].description).toBe('the pipeline—and its viewer');
    expect(data.doors[0].intro).toBe('Tools that run—and the systems under them.');
    const prose = data.works.flatMap((/** @type {any} */ w) => [
      w.hero ?? '',
      w.short_description ?? '',
      w.personal_stake ?? '',
      ...(w.substantive_description ?? []),
      ...(w.relationships ?? []).map((/** @type {any} */ r) => r.note ?? ''),
    ]);
    expect(prose.some((/** @type {string} */ s) => s.includes(' — '))).toBe(false);
    // outlet strings are vocabulary, not prose — untouched.
    const fc = data.works.find((/** @type {any} */ w) => w.id === 'falcon-cameras');
    expect(fc.outlet).toBe('Substack — Constructive Interference');
    // group is retired from every work and from the envelope.
    expect(data.works.some((/** @type {any} */ w) => 'group' in w || 'sort_order_within_group' in w)).toBe(false);
    expect(data).not.toHaveProperty('work_groups');
  });
});

/** The envelope of a door-classified export, without works. @returns {any} */
const envelope = () => ({
  type_vocabulary: { writing: 'writing', utility: 'utility' },
  theme_vocabulary: { craft: 'Practice.' },
  theme_labels: { craft: 'craft' },
  status_bucket_vocabulary: { 'production-published': 'Production / Published', 'in-development': 'In development', seed: 'Seed' },
  doors: [
    { id: 'software', number: 1, name: 'Software', intro: 'Tools that run — and the systems under them.' },
    { id: 'writing', number: 2, name: 'Writing', intro: null },
  ],
});

/** A miniature local catalog, still carrying the retired group fields. @returns {any} */
const miniLocal = () => ({
  document: { title: 'Mini', purpose: 'A test — catalog', last_updated: '2026-01-01' },
  theme_vocabulary: { craft: 'old' },
  work_groups: [{ id: 'tools', number: 1, name: 'Tools', intro: '' }],
  families: [
    { id: 'range', name: 'Range', closeness: 'suite', peak_id: 'kept', parent: null, description: 'local prose', color: null },
  ],
  works: [
    {
      id: 'kept', name: 'Kept', media: ['software'], group: 'tools', sort_order_within_group: 10, status: 'shipped',
      importance: 4, color: '#123456', featured: true, family: 'range', peak: 'peak', themes: ['craft'],
      created: '2026-01-01', conceived: '2025-12-01', last_updated: '2026-01-02', deployment: [{ label: 'Live', url: 'https://kept.example' }],
      relationships: [], short_description: 'kept', substantive_description: [], ordinal: 3,
    },
    {
      id: 'sub', name: 'Sub', media: ['software'], group: 'tools', sort_order_within_group: 20, status: 'shipped',
      importance: 2, featured: false, family: 'range', peak: 'sub-peak', peak_of: 'kept', themes: ['craft'],
      created: '2026-01-01', conceived: '2026-01-01', last_updated: '2026-01-01', deployment: [], relationships: [],
    },
    {
      id: 'gone', name: 'Gone', media: ['software'], group: 'tools', sort_order_within_group: 30, status: 'shipped',
      importance: 2, featured: false, themes: ['craft'], created: '2026-01-01', conceived: '2026-01-01', last_updated: '2026-01-01',
      deployment: [], relationships: [],
    },
    {
      id: 'shared', name: 'Shared tool', media: ['software'], group: 'tools', sort_order_within_group: 40, status: 'shipped',
      importance: 5, featured: false, source_kind: 'repo', themes: ['craft'], created: '2026-01-01', conceived: '2026-01-01',
      last_updated: '2026-01-01', deployment: [], relationships: [],
    },
    {
      id: 'essay-local', name: 'An essay', media: ['writing'], group: 'tools', sort_order_within_group: 50, status: 'published',
      importance: 3, featured: false, themes: ['craft'], created: '2026-01-01', conceived: '2026-01-01', last_updated: '2026-01-01',
      publication_date: '2026-01-01', deployment: [], relationships: [],
    },
  ],
});

/** The miniature export the local catalog is imported against. @returns {any} */
const miniPublic = () => ({
  ...envelope(),
  families: [
    { id: 'range', name: 'Range', closeness: 'suite', peak_id: 'kept', deployment: [{ label: 'Site', url: 'https://range.example', role: 'informational' }] },
    { id: 'fresh-range', name: 'Fresh', closeness: 'kindred', peak_id: null },
  ],
  works: [
    {
      id: 'kept', name: 'Kept', source_kind: 'repo', media: ['software'], status: 'shipped', door: 'software', featured: false,
      type: ['utility'], themes: ['craft'], status_bucket: 'production-published', family: 'range', peak: 'peak', importance: 9,
      sort_order_within_door: 10, plot: true, last_updated: '2026-07-01',
      deployment: [{ label: 'Guide', url: 'https://guide.example', role: 'informational' }],
    },
    {
      id: 'sub', name: 'Sub', source_kind: 'repo', media: ['software'], status: 'shipped', door: 'software', featured: true,
      type: ['utility'], themes: ['craft'], status_bucket: 'in-development', family: 'range', peak: 'peak',
    },
    { id: 'shared', name: 'Shared essay', source_kind: 'essay', media: ['writing'], status: 'in-development', door: 'writing' },
    { id: 'shared', name: 'Shared tool', source_kind: 'repo', media: ['software'], status: 'shipped', door: 'software' },
    {
      id: 'essay-local', name: 'An essay', source_kind: 'essay', media: ['writing'], status: 'archived', door: 'writing',
      type: ['writing'], themes: ['craft'], status_bucket: null,
    },
    {
      id: 'brand-new', name: 'Brand new', source_kind: 'repo', media: ['software'], status: 'in-development', door: 'software',
      type: ['utility'], themes: ['craft'], status_bucket: 'seed', created: '2026-11-01', importance: 2,
    },
    { id: 'no-dates', name: 'No dates', source_kind: 'repo', media: ['software'], status: 'scaffolded', door: 'software', plot: true },
    { id: 'conceived-only', name: 'Conceived only', source_kind: 'repo', media: ['software'], status: 'scaffolded', door: 'software', conceived: '2026-02-02' },
    { id: 'archived-essay', name: 'Old', source_kind: 'essay', media: ['writing'], status: 'archived', door: 'writing', created: '2002-01-01' },
    { id: 'from-overlay', name: 'From overlay', source_kind: 'catalog', media: ['writing'], status: 'live', door: 'writing', featured: true, importance: 7 },
  ],
});

/** @returns {any} */
const miniOverlay = () => ({
  id_map: { 'essay/shared': 'shared-essay' },
  source_kinds: { kept: 'repo', sub: 'repo', gone: 'repo', 'essay-local': 'essay', 'from-overlay': 'catalog' },
  patch: {
    kept: { name: 'Kept, renamed', importance: 3, group: 'stale' },
    'no-such-work': { importance: 1 },
  },
  new_works: [{
    id: 'from-overlay', name: 'From overlay', media: ['writing'], status: 'live', group: 'tools', sort_order_within_group: 5,
    publication_date: '2026-03-01', created: '2026-03-01', conceived: '2026-01-15', last_updated: '2026-03-01',
    deployment: [{ label: 'Read', url: 'https://read.example' }], relationships: [], substantive_description: [],
  }],
  families: [
    { id: 'range', name: 'Range', closeness: 'suite', peak_id: 'kept', parent: 'gone-range', description: 'overlay — prose', color: '#abcdef' },
    { id: 'gone-range', name: 'Gone', closeness: 'suite', peak_id: null, parent: null, description: 'retired', color: null },
  ],
});

const DATE = '2026-12-13';
const built = () => buildWorksNext(miniLocal(), miniPublic(), miniOverlay(), { checksum: 'abc123', date: DATE });
/** @param {any} data @param {string} id @returns {any} */
const work = (data, id) => data.works.find((/** @type {any} */ w) => w.id === id);

describe('buildWorksNext — membership', () => {
  it('refuses an export with no doors', () => {
    expect(() => buildWorksNext(miniLocal(), { works: [] }, {})).toThrow(/no doors/);
    expect(() => buildWorksNext(miniLocal(), { doors: [] }, {})).toThrow(/no doors/);
  });

  it('opens the report with the export checksum and closes it with the counts', () => {
    const { report, counts } = built();
    expect(report[0]).toBe('export sha256: abc123');
    expect(counts).toEqual({ in: 10, kept: 4, dropped: 1, scaffolded: 5, authored: 1, defaulted: 4 });
    expect(report.at(-1)).toBe('counts: in 10 · kept 4 · dropped 1 · scaffolded 5 · authored 1 · importance defaulted 4 · out 10');
    expect(buildWorksNext(miniLocal(), miniPublic(), miniOverlay()).report[0]).not.toMatch(/sha256/);
  });

  it('keeps a local work the export holds, matched by kind and id, and drops one it does not', () => {
    const { data, report } = built();
    // Local order first, then the records Shoshin has never seen, in export order.
    expect(data.works.map((/** @type {any} */ w) => w.id)).toEqual([
      'kept', 'sub', 'shared', 'essay-local', 'shared-essay', 'brand-new', 'no-dates', 'conceived-only', 'archived-essay', 'from-overlay',
    ]);
    expect(report).toContain('dropped (not in the export): repo/gone');
    expect(work(data, 'shared').source_kind).toBe('repo'); // matched by kind: the repo record, not the essay
  });

  it('stops when another producer\'s record resolves to a published catalog id, naming both (review F1)', () => {
    const local = miniLocal();
    local.works[0].source_kind = 'essay';
    expect(() => buildWorksNext(local, miniPublic(), miniOverlay(), { date: DATE }))
      .toThrow(/catalog id kept belongs to essay\/kept in works\.json, but the export's repo\/kept resolves to it/);
  });

  it('stops on a work of unknown kind rather than matching it by id alone (review F1)', () => {
    const overlay = miniOverlay();
    delete overlay.source_kinds;
    expect(() => buildWorksNext(miniLocal(), miniPublic(), overlay, { date: DATE })).toThrow(/belongs to \?\/kept/);
  });

  it('on a repeat import, keeps a work only for its own producer id: an alias cannot hand it to a newcomer (review F1)', () => {
    const local = miniLocal();
    local.works[0].source_id = 'kept';
    const pub = miniPublic();
    pub.works[0] = { ...pub.works[0], id: 'kept-renamed-upstream', name: 'A different essay' };
    const overlay = { ...miniOverlay(), id_map: { ...miniOverlay().id_map, 'kept-renamed-upstream': 'kept' } };
    expect(() => buildWorksNext(local, pub, overlay, { date: DATE }))
      .toThrow(/catalog id kept belongs to repo\/kept in works\.json, but the export's repo\/kept-renamed-upstream resolves to it/);
  });

  it('on a first import, accepts the legacy producer id a plain alias records', () => {
    const pub = miniPublic();
    pub.works[0] = { ...pub.works[0], id: 'kept-legacy-id' };
    const overlay = { ...miniOverlay(), id_map: { ...miniOverlay().id_map, 'kept-legacy-id': 'kept' } };
    const { data } = buildWorksNext(miniLocal(), pub, overlay, { date: DATE });
    expect(work(data, 'kept')).toMatchObject({ name: 'Kept, renamed', source_id: 'kept-legacy-id', color: '#123456' });
  });

  it('stops when an alias moves a published work to a new catalog id', () => {
    const local = miniLocal();
    local.works[0].source_id = 'kept';
    const overlay = { ...miniOverlay(), id_map: { ...miniOverlay().id_map, 'repo/kept': 'kept-moved' } };
    expect(() => buildWorksNext(local, miniPublic(), overlay, { date: DATE }))
      .toThrow(/repo\/kept is in the export, but an alias now gives it the catalog id kept-moved in place of kept/);
  });

  it('does not take an overlay-authored work as the base for a different producer', () => {
    const overlay = miniOverlay();
    overlay.new_works[0].source_kind = 'essay';
    const { data, report } = buildWorksNext(miniLocal(), miniPublic(), overlay, { date: DATE });
    expect(report).toContain('overlay-authored from-overlay is not catalog/from-overlay: not used');
    expect(report).toContain('scaffolded: catalog/from-overlay');
    expect(work(data, 'from-overlay').conceived).not.toBe('2026-01-15');
  });

  it('scaffolds a record Shoshin has never seen, under its kind-qualified alias where it has one', () => {
    const { data, report } = built();
    expect(report).toContain('scaffolded: essay/shared as shared-essay');
    expect(report).toContain('scaffolded: repo/brand-new');
    expect(work(data, 'shared-essay')).toMatchObject({ source_kind: 'essay', source_id: 'shared', door: 'writing' });
  });

  it('refuses two records on one catalog id, naming the fix', () => {
    const overlay = miniOverlay();
    overlay.id_map = {};
    expect(() => buildWorksNext(miniLocal(), miniPublic(), overlay)).toThrow(/share the catalog id shared.*kind-qualified id_map/);
  });

  it('takes an overlay-authored work as the base for a record it holds', () => {
    const { data, report } = built();
    expect(report).toContain('authored from the overlay: catalog/from-overlay');
    expect(work(data, 'from-overlay')).toMatchObject({ conceived: '2026-01-15', importance: 7, featured: true, door: 'writing' });
    expect(work(data, 'from-overlay')).not.toHaveProperty('group');
  });

  it('reports an overlay patch whose work is not in the catalog', () => {
    expect(built().report).toContain('overlay patch has no work in the catalog: no-such-work');
  });
});

describe('buildWorksNext — classification is Keisaku\'s', () => {
  it('names every field it owns', () => {
    expect(CLASSIFICATION).toEqual([
      'door', 'featured', 'type', 'themes', 'status_bucket', 'plot', 'family', 'peak', 'importance', 'sort_order_within_door',
    ]);
  });

  it('lays the export\'s classification over the local and the overlay values', () => {
    const { data, report } = built();
    const kept = work(data, 'kept');
    expect(kept).toMatchObject({
      name: 'Kept, renamed', // an editorial patch stands
      door: 'software',
      featured: false,
      type: ['utility'],
      themes: ['craft'],
      status_bucket: 'production-published',
      plot: true,
      family: 'range',
      peak: 'peak',
      importance: 9,
      sort_order_within_door: 10,
      color: '#123456', // editorial fields the export does not carry stay
      ordinal: 3,
      conceived: '2025-12-01',
    });
    expect(report).toContain('overrode stale overlay importance: kept');
    expect(kept).not.toHaveProperty('group');
    expect(kept).not.toHaveProperty('sort_order_within_group');
  });

  it('clears what the export leaves unset, except importance', () => {
    const { data } = built();
    const shared = work(data, 'shared');
    expect(shared).toMatchObject({ featured: false, type: [], themes: [], status_bucket: null, family: null, peak: null, importance: 5 });
    expect(shared).not.toHaveProperty('plot');
    expect(shared).not.toHaveProperty('sort_order_within_door');
  });

  it('defaults an importance neither side carries to 1, and names it', () => {
    const { data, report } = built();
    expect(work(data, 'no-dates').importance).toBe(1);
    expect(report).toContain('defaulted importance to 1: repo/no-dates');
    expect(report).toContain('defaulted importance to 1: essay/shared');
    expect(work(data, 'brand-new').importance).toBe(2);
  });

  it('records the producer status of an essay whose local status differs', () => {
    const { data } = built();
    expect(work(data, 'essay-local')).toMatchObject({ status: 'published', source_status: 'archived' });
    expect(work(data, 'shared-essay')).not.toHaveProperty('source_status');
  });

  it('names the records the export leaves unassigned', () => {
    expect(built().report).toContain('unassigned: repo/no-dates type=undefined themes=undefined bucket=undefined');
  });

  it('merges the producer\'s typed links behind the editorial primary link', () => {
    const { data } = built();
    expect(work(data, 'kept').deployment).toEqual([
      { label: 'Live', url: 'https://kept.example' },
      { label: 'Guide', url: 'https://guide.example', role: 'informational' },
    ]);
  });

  it('clears a peak_of that no longer names a sibling sub-peak, and keeps one that does', () => {
    const { data, report } = built();
    expect(work(data, 'sub').peak_of).toBeNull(); // the export made it a peak
    expect(report).toContain('cleared peak_of kept: sub (sub is not a sub-peak)');

    const pub = miniPublic();
    pub.works[1].peak = 'sub-peak';
    expect(work(buildWorksNext(miniLocal(), pub, miniOverlay(), { date: DATE }).data, 'sub').peak_of).toBe('kept');

    pub.works[1].family = 'fresh-range';
    expect(buildWorksNext(miniLocal(), pub, miniOverlay(), { date: DATE }).report)
      .toContain('cleared peak_of kept: sub (the anchor is in another range)');

    const local = miniLocal();
    local.works[1].peak_of = 'gone';
    pub.works[1].family = 'range';
    expect(buildWorksNext(local, pub, miniOverlay(), { date: DATE }).report)
      .toContain('cleared peak_of gone: sub (its anchor is not in the catalog)');
  });
});

describe('buildWorksNext — references (review F2, F3)', () => {
  /** The miniature export with an essay and a repo sharing `twin`, and references to it. @returns {any} */
  const withTwins = () => {
    const pub = miniPublic();
    pub.works.push(
      { id: 'twin', name: 'Twin repo', source_kind: 'repo', media: ['software'], status: 'shipped', door: 'software', family: null },
      { id: 'twin', name: 'Twin essay', source_kind: 'essay', media: ['writing'], status: 'published', door: 'writing', family: 'fresh-range', publication_date: '2026-01-01' },
    );
    pub.works[5].relationships = [
      { target: 'twin', type: 'validates', articulated_in: 'twin' },
      { target: 'legacy-kept', type: 'companion_to' },
    ];
    pub.families[1].peak_id = 'twin';
    const overlay = miniOverlay();
    overlay.id_map = { ...overlay.id_map, 'essay/twin': 'twin-essay', 'legacy-kept': 'kept' };
    return { pub, overlay };
  };

  it('resolves an articulating essay to the writing, a summit to the range\'s member, and an edge to the record that kept the bare id', () => {
    const { pub, overlay } = withTwins();
    const { data } = buildWorksNext(miniLocal(), pub, overlay, { date: DATE });
    expect(work(data, 'brand-new').relationships).toEqual([
      { target: 'twin', type: 'validates', strength: null, articulated_in: 'twin-essay', note: null },
      { target: 'kept', type: 'companion_to', strength: null, articulated_in: null, note: null },
    ]);
    expect(data.families.find((/** @type {any} */ f) => f.id === 'fresh-range').peak_id).toBe('twin-essay');
  });

  it('stops on a reference that two records could mean when no alias settles it', () => {
    const { pub, overlay } = withTwins();
    overlay.id_map['repo/twin'] = 'twin-repo';
    expect(() => buildWorksNext(miniLocal(), pub, overlay, { date: DATE }))
      .toThrow(/The reference twin \(an edge of repo\/brand-new\) can mean repo\/twin as twin-repo or essay\/twin as twin-essay/);
  });

  it('drops an edge whose target left, and clears an annotation whose essay left or is not a writing, naming each', () => {
    const local = miniLocal();
    local.works[0].relationships = [
      { target: 'gone', type: 'validates', strength: null, articulated_in: null, note: null },
      { target: 'sub', type: 'validates', strength: null, articulated_in: 'gone', note: null },
      { target: 'shared', type: 'validates', strength: null, articulated_in: 'sub', note: null },
    ];
    const { data, report } = buildWorksNext(local, miniPublic(), miniOverlay(), { date: DATE });
    expect(work(data, 'kept').relationships).toEqual([
      { target: 'sub', type: 'validates', strength: null, articulated_in: null, note: null },
      { target: 'shared', type: 'validates', strength: null, articulated_in: null, note: null },
    ]);
    expect(report).toContain('dropped edge (target not in the catalog): kept -> gone (validates)');
    expect(report).toContain('cleared articulated_in gone (not in the catalog): kept -> sub (validates)');
    expect(report).toContain('cleared articulated_in sub (not a writing): kept -> shared (validates)');
  });

  it('clears a range summit that is not in the catalog or not a member of the range', () => {
    const pub = miniPublic();
    pub.families[1].peak_id = 'nowhere';
    pub.families[0].peak_id = 'brand-new';
    const { data, report } = buildWorksNext(miniLocal(), pub, miniOverlay(), { date: DATE });
    expect(data.families.map((/** @type {any} */ f) => f.peak_id)).toEqual([null, null]);
    expect(report).toContain('cleared the summit of fresh-range: no member of the range answers to nowhere');
    expect(report).toContain('cleared the summit of range: no member of the range answers to brand-new');
  });
});

describe('buildWorksNext — a draft the producer has published (review F4)', () => {
  it('takes the producer\'s status and its publication date', () => {
    const local = miniLocal();
    Object.assign(local.works[4], { status: 'in-development', publication_date: null });
    const pub = miniPublic();
    Object.assign(pub.works[4], { status: 'published', status_bucket: 'production-published', publication_date: '2026-12-13' });
    const { data, report } = buildWorksNext(local, pub, miniOverlay(), { date: DATE });
    expect(work(data, 'essay-local')).toMatchObject({ status: 'published', publication_date: '2026-12-13' });
    expect(work(data, 'essay-local')).not.toHaveProperty('source_status');
    expect(report).toContain('published since the last import: essay/essay-local (date none → 2026-12-13)');
    delete pub.works[4].publication_date;
    expect(buildWorksNext(local, pub, miniOverlay(), { date: DATE }).report)
      .toContain('published since the last import: essay/essay-local (date none → none)');
  });

  it('takes the producer\'s date over a local one, and names both (pass 2)', () => {
    const local = miniLocal();
    Object.assign(local.works[4], { status: 'in-development', publication_date: '2026-12-01' });
    const pub = miniPublic();
    Object.assign(pub.works[4], { status: 'published', status_bucket: 'production-published', publication_date: '2026-12-13' });
    const { data, report } = buildWorksNext(local, pub, miniOverlay(), { date: DATE });
    expect(work(data, 'essay-local').publication_date).toBe('2026-12-13');
    expect(report).toContain('published since the last import: essay/essay-local (date 2026-12-01 → 2026-12-13)');
    delete pub.works[4].publication_date;
    expect(work(buildWorksNext(local, pub, miniOverlay(), { date: DATE }).data, 'essay-local').publication_date).toBe('2026-12-01');
  });

  it('applies the same rule to an overlay-authored draft (pass 2)', () => {
    const overlay = miniOverlay();
    Object.assign(overlay.new_works[0], { status: 'in-development', publication_date: null });
    const pub = miniPublic();
    Object.assign(pub.works[9], { status: 'published', publication_date: '2026-12-13' });
    const { data, report } = buildWorksNext(miniLocal(), pub, overlay, { date: DATE });
    expect(work(data, 'from-overlay')).toMatchObject({ status: 'published', publication_date: '2026-12-13' });
    expect(report).toContain('published since the last import: catalog/from-overlay (date none → 2026-12-13)');
  });

  it('keeps an authored record\'s own status when nothing was published', () => {
    const overlay = miniOverlay();
    overlay.new_works[0].status = 'scaffolded';
    expect(work(buildWorksNext(miniLocal(), miniPublic(), overlay, { date: DATE }).data, 'from-overlay').status).toBe('scaffolded');
    delete overlay.new_works[0].status;
    expect(work(buildWorksNext(miniLocal(), miniPublic(), overlay, { date: DATE }).data, 'from-overlay').status).toBe('live');
  });
});

describe('buildWorksNext — a retired catalog id (review F1, pass 2)', () => {
  /** The local catalog after an earlier import dropped `gone`; the overlay still remembers it. @returns {any} */
  const afterDrop = () => {
    const local = miniLocal();
    local.works = local.works.filter((/** @type {any} */ w) => w.id !== 'gone');
    return local;
  };
  /** @param {any} rec @returns {any} */
  const withRecord = (rec) => {
    const pub = miniPublic();
    pub.works.push({ media: ['writing'], status: 'published', door: 'writing', publication_date: '2026-12-13', ...rec });
    return pub;
  };

  it('stops when a new producer\'s record lands on an id the overlay remembers, naming both', () => {
    const overlay = miniOverlay();
    overlay.patch.gone = { name: 'Gone, as it was', importance: 9 };
    expect(() => buildWorksNext(afterDrop(), withRecord({ id: 'gone', name: 'Unrelated essay', source_kind: 'essay' }), overlay, { date: DATE }))
      .toThrow(/The catalog id gone was published for repo\/gone \(the overlay keeps its producer kind\), and the export's essay\/gone now resolves to it/);
  });

  it('stops on a remembered patch whose producer the overlay does not record', () => {
    const overlay = miniOverlay();
    overlay.patch.unknown = { name: 'Old name' };
    expect(() => buildWorksNext(afterDrop(), withRecord({ id: 'unknown', name: 'New', source_kind: 'essay' }), overlay, { date: DATE }))
      .toThrow(/was published for a producer the overlay does not record\/unknown \(the overlay keeps its patch\)/);
  });

  it('lets the same producer return to its id, patch and all', () => {
    const overlay = miniOverlay();
    overlay.patch.gone = { name: 'Gone, returned' };
    const { data, report } = buildWorksNext(afterDrop(), withRecord({ id: 'gone', name: 'Gone', source_kind: 'repo', media: ['software'], door: 'software' }), overlay, { date: DATE });
    expect(report).toContain('scaffolded: repo/gone');
    expect(work(data, 'gone').name).toBe('Gone, returned');
  });

  it('stops the reviewer\'s case: a new essay/interference over the committed catalog and the real overlay', () => {
    const local = real();
    /** @type {any} */
    const overlay = JSON.parse(readFileSync(new URL('../metadata/corpus-overlay.json', import.meta.url), 'utf8'));
    const pub = {
      ...envelope(),
      families: [],
      works: [
        ...local.works.map((/** @type {any} */ w) => ({ id: w.source_id, name: w.name, source_kind: w.source_kind, door: 'software', media: w.media, status: w.status })),
        { id: 'interference', name: 'Unrelated essay', source_kind: 'essay', door: 'writing', media: ['writing'], status: 'in-development' },
      ],
    };
    expect(() => buildWorksNext(local, pub, overlay, { date: DATE }))
      .toThrow(/The catalog id interference was published for repo\/interference/);
  });
});

describe('buildWorksNext — references resolve against the final catalog (review F2, pass 2)', () => {
  it('finds the writing by the media the catalog keeps, not the producer\'s', () => {
    const pub = miniPublic();
    pub.works[3].media = ['writing']; // the repo `shared` arrives as a writing; the catalog keeps its own media
    pub.works[5].relationships = [{ target: 'kept', type: 'validates', articulated_in: 'shared' }];
    const { data } = buildWorksNext(miniLocal(), pub, miniOverlay(), { date: DATE });
    expect(work(data, 'shared').media).toEqual(['software']);
    expect(work(data, 'brand-new').relationships[0].articulated_in).toBe('shared-essay');
  });

  it('clears an annotation no writing answers to, and reports it', () => {
    const pub = miniPublic();
    pub.works[5].relationships = [{ target: 'kept', type: 'validates', articulated_in: 'sub' }];
    const { data, report } = buildWorksNext(miniLocal(), pub, miniOverlay(), { date: DATE });
    expect(work(data, 'brand-new').relationships[0].articulated_in).toBeNull();
    expect(report).toContain('cleared articulated_in sub (no writing answers to it): brand-new -> kept (validates)');
  });

  it('clears a summit no member answers to, even with two aliased candidates; stops only when two members do', () => {
    const pub = miniPublic();
    pub.works.push(
      { id: 'twin', name: 'Twin repo', source_kind: 'repo', media: ['software'], status: 'shipped', door: 'software', family: null },
      { id: 'twin', name: 'Twin essay', source_kind: 'essay', media: ['writing'], status: 'published', door: 'writing', family: null, publication_date: '2026-01-01' },
    );
    pub.families[1].peak_id = 'twin';
    const overlay = miniOverlay();
    overlay.id_map = { ...overlay.id_map, 'repo/twin': 'twin-repo', 'essay/twin': 'twin-essay' };
    const { data, report } = buildWorksNext(miniLocal(), pub, overlay, { date: DATE });
    expect(data.families[1].peak_id).toBeNull();
    expect(report).toContain('cleared the summit of fresh-range: no member of the range answers to twin');
    pub.works.at(-1).family = 'fresh-range';
    pub.works.at(-2).family = 'fresh-range';
    expect(() => buildWorksNext(miniLocal(), pub, overlay, { date: DATE }))
      .toThrow(/The reference twin \(the summit of fresh-range\) can mean repo\/twin as twin-repo or essay\/twin as twin-essay/);
  });
});

describe('buildWorksNext — dates', () => {
  it('falls back created to conceived, last_updated or the import date, and conceived to created, naming each', () => {
    const { data, report } = built();
    expect(work(data, 'no-dates')).toMatchObject({ created: DATE, conceived: DATE, last_updated: DATE });
    expect(report).toContain(`created fell back to the import date (${DATE}): no-dates`);
    expect(report).toContain(`conceived fell back to created (${DATE}): no-dates`);
    expect(work(data, 'conceived-only')).toMatchObject({ created: '2026-02-02', conceived: '2026-02-02' });
    expect(report).toContain('created fell back to another date (2026-02-02): conceived-only');
    expect(work(data, 'brand-new').conceived).toBe('2026-11-01');
  });

  it('leaves an archived work without a conceived date', () => {
    const { data, report } = built();
    expect(work(data, 'archived-essay').conceived).toBeNull();
    expect(report.some((l) => l.endsWith(': archived-essay') && l.startsWith('conceived'))).toBe(false);
  });

  it('stamps the run date on the document, defaulting to today', () => {
    expect(built().data.document.last_updated).toBe(DATE);
    expect(buildWorksNext(miniLocal(), miniPublic(), miniOverlay()).data.document.last_updated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('buildWorksNext — doors, families and the envelope', () => {
  it('replaces work_groups with the export\'s doors and vocabularies', () => {
    const { data } = built();
    expect(data).not.toHaveProperty('work_groups');
    expect(data.doors).toEqual([
      { id: 'software', number: 1, name: 'Software', intro: 'Tools that run—and the systems under them.' },
      { id: 'writing', number: 2, name: 'Writing', intro: null },
    ]);
    expect(data.theme_vocabulary).toEqual({ craft: 'Practice.' });
    expect(data.document.purpose).toBe('A test—catalog');
  });

  it('takes the ranges from the export and their prose, colour and nesting from the overlay', () => {
    const { data, report } = built();
    expect(data.families).toEqual([
      {
        id: 'range', name: 'Range', closeness: 'suite', peak_id: 'kept', parent: null, description: 'overlay—prose', color: '#abcdef',
        deployment: [{ label: 'Site', url: 'https://range.example', role: 'informational' }],
      },
      { id: 'fresh-range', name: 'Fresh', closeness: 'kindred', peak_id: null, parent: null, description: null, color: null },
    ]);
    expect(report).toContain('family retired (not in the export): gone-range');
    expect(report).toContain('family has no description: fresh-range');
  });

  it('keeps a parent that is still a range, and falls back to the local families when the overlay has none', () => {
    const pub = miniPublic();
    pub.families.push({ id: 'gone-range', name: 'Gone', closeness: 'suite', peak_id: null });
    expect(buildWorksNext(miniLocal(), pub, miniOverlay(), { date: DATE }).data.families[0].parent).toBe('gone-range');

    const overlay = miniOverlay();
    delete overlay.families;
    const { data } = buildWorksNext(miniLocal(), miniPublic(), overlay, { date: DATE });
    expect(data.families[0].description).toBe('local prose');
    expect(buildWorksNext({ works: [] }, { ...miniPublic(), families: undefined }, miniOverlay(), { date: DATE }).data.families).toEqual([]);
  });

  it('tolerates an overlay and a local catalog with nothing in them', () => {
    const pub = miniPublic();
    pub.works = pub.works.filter((/** @type {any} */ w) => w.id !== 'shared' || w.source_kind === 'repo');
    const { data, counts } = buildWorksNext({}, pub, {}, { date: DATE });
    expect(counts).toMatchObject({ kept: 0, dropped: 0, scaffolded: 9, authored: 0 });
    expect(data.families.every((/** @type {any} */ f) => f.description === null && f.parent === null)).toBe(true);
  });
});

describe('the committed overlay', () => {
  it('carries no retired or Keisaku-owned field', () => {
    /** @type {any} */
    const overlay = JSON.parse(readFileSync(new URL('../metadata/corpus-overlay.json', import.meta.url), 'utf8'));
    expect(overlay).not.toHaveProperty('include');
    for (const [id, patch] of Object.entries(overlay.patch)) {
      for (const f of ['group', 'sort_order_within_group', 'family', 'peak', 'peak_of', 'featured', 'themes', 'type', 'plot', 'door']) {
        expect(patch, `${id}.${f}`).not.toHaveProperty(f);
      }
    }
    for (const w of overlay.new_works) {
      expect(w).not.toHaveProperty('group');
      expect(w).not.toHaveProperty('sort_order_within_group');
    }
    expect(overlay.id_map['essay/destructive-interference']).toBe('destructive-interference-essay');
  });
});

describe("no endeavor lists its code (Andrew's ruling, 14 December)", () => {
  it('clears an endeavor\'s repo and drops its repository and registry links, naming each', () => {
    const w = {
      id: 'venture', door: 'endeavors', repo: 'https://github.com/x/venture',
      deployment: [
        { label: 'GitHub repo', url: 'https://github.com/x/venture' },
        { label: 'Image', url: 'https://ghcr.io/x/venture' },
        { label: 'Its site', url: 'https://venture.example' },
        { label: 'none', url: null },
      ],
    };
    expect(withoutEndeavorCode(w)).toEqual([
      'endeavor repo cleared: venture (https://github.com/x/venture)',
      'endeavor code link dropped: venture "GitHub repo" (https://github.com/x/venture)',
      'endeavor code link dropped: venture "Image" (https://ghcr.io/x/venture)',
    ]);
    expect(w.repo).toBeNull();
    expect(w.deployment).toEqual([{ label: 'Its site', url: 'https://venture.example' }, { label: 'none', url: null }]);
  });

  it('leaves every other door alone, and an endeavor with no code says nothing', () => {
    const tool = { id: 'tool', door: 'software', repo: 'https://github.com/x/tool', deployment: [{ label: 'GitHub repo', url: 'https://github.com/x/tool' }] };
    expect(withoutEndeavorCode(tool)).toEqual([]);
    expect(tool.repo).toBe('https://github.com/x/tool');
    expect(tool.deployment).toHaveLength(1);
    const site = { id: 'site', door: 'endeavors', repo: null };
    expect(withoutEndeavorCode(site)).toEqual([]);
    expect(site).toEqual({ id: 'site', door: 'endeavors', repo: null, deployment: [] });
  });

  it('runs in the import after the links merge, so neither the producer nor a scaffold brings code back', () => {
    const pub = miniPublic();
    pub.doors.push({ id: 'endeavors', number: 3, name: 'Endeavors', intro: null });
    pub.works.push({
      id: 'venture', name: 'Venture', source_kind: 'repo', media: ['software'], status: 'live', door: 'endeavors',
      type: ['utility'], themes: ['craft'], status_bucket: 'production-published', importance: 3, created: '2026-01-01',
      repo: 'git@github-dharma:x/venture.git',
      deployment: [{ label: 'Its site', url: 'https://venture.example', role: 'live' }, { label: 'Image', url: 'https://ghcr.io/x/venture', role: 'image' }],
    });
    const { data, report } = buildWorksNext(miniLocal(), pub, miniOverlay(), { date: DATE });
    const venture = data.works.find((/** @type {any} */ w) => w.id === 'venture');
    expect(venture.repo).toBeNull();
    expect(venture.deployment.map((/** @type {any} */ d) => d.url)).toEqual(['https://venture.example']);
    expect(report).toContain('endeavor repo cleared: venture (https://github.com/x/venture)');
    expect(report).toContain('endeavor code link dropped: venture "Image" (https://ghcr.io/x/venture)');
    // A work in another door keeps its code.
    expect(data.works.find((/** @type {any} */ w) => w.id === 'kept').deployment.map((/** @type {any} */ d) => d.url)).toContain('https://kept.example');
  });

  it('the real catalog: no Endeavors work carries a repo or a github.com link', () => {
    const endeavors = real().works.filter((/** @type {any} */ w) => w.door === 'endeavors');
    expect(endeavors.map((/** @type {any} */ w) => w.id).sort()).toEqual(['alone-together', 'atmarcus-net', 'blueprint-for-creativity', 'maitri-massage']);
    for (const w of endeavors) {
      expect(w.repo, w.id).toBeNull();
      for (const d of w.deployment) expect(d.url ?? '', w.id).not.toMatch(/github\.com|ghcr\.io/);
    }
    const urls = Object.fromEntries(endeavors.map((/** @type {any} */ w) => [w.id, w.deployment.map((/** @type {any} */ d) => d.url)]));
    expect(urls).toEqual({
      'atmarcus-net': ['https://atmarcus.net'],
      'alone-together': ['https://alonetogethercommunity.org'],
      'blueprint-for-creativity': ['https://blueprintforcreativity.com'],
      'maitri-massage': ['https://maitrimassage.com'],
    });
  });
});

describe('a writing not yet published is left out (ho-08.66 Decision 2)', () => {
  /** An export holding one more essay, linked from a work that stays. @param {any} over */
  const withDraft = (over) => {
    const pub = miniPublic();
    const kept = pub.works[0];
    pub.works.push({ ...kept, id: 'a-draft', name: 'A Draft', source_kind: 'essay', door: 'writing', media: ['writing'], family: null, peak: null, relationships: [], ...over });
    kept.relationships = [...(kept.relationships ?? []), { target: 'a-draft', type: 'companion_to' }];
    return pub;
  };
  const build = (/** @type {any} */ over, local = miniLocal()) => buildWorksNext(local, withDraft(over), miniOverlay(), { date: DATE });

  it('the Writing door alone, and only the two buckets that are not out', () => {
    for (const status_bucket of ['in-development', 'seed']) expect(isUnpublishedWriting({ door: 'writing', status_bucket })).toBe(true);
    for (const status_bucket of ['production-published', null, undefined]) expect(isUnpublishedWriting({ door: 'writing', status_bucket })).toBe(false);
    expect(isUnpublishedWriting({ door: 'software', status_bucket: 'in-development' })).toBe(false);
  });

  it('is not scaffolded; the report names it, and the edge to it goes with it', () => {
    const { data, report } = build({ status_bucket: 'in-development' });
    expect(work(data, 'a-draft')).toBeUndefined();
    expect(report).toContain('left out (a writing not yet published, in-development): essay/a-draft');
    expect(report.some((l) => l.startsWith('dropped edge (target not in the catalog)') && l.includes('-> a-draft'))).toBe(true);
  });

  it('with no bucket it stays', () => {
    expect(work(build({ status_bucket: null }).data, 'a-draft')).toBeDefined();
  });

  it('one the catalog holds already is dropped, and says why', () => {
    const local = miniLocal();
    local.works.push({ ...local.works[0], id: 'a-draft', name: 'A Draft', source_kind: 'essay', source_id: 'a-draft', relationships: [] });
    const { data, report, counts } = build({ status_bucket: 'seed' }, local);
    expect(work(data, 'a-draft')).toBeUndefined();
    expect(report).toContain('dropped (not yet published): essay/a-draft');
    expect(counts.dropped).toBe(build({ status_bucket: 'seed' }).counts.dropped + 1);
  });
});

describe('no card links to something a visitor cannot open (ho-08.66)', () => {
  const CLOSED = ['https://github.com/o/private', 'https://gone.example'];

  it('knows an address however it is written, and everything beneath it, and nothing that only begins like it', () => {
    for (const url of ['https://github.com/o/private', 'http://github.com/o/private/', 'https://github.com/O/Private.git', 'https://github.com/o/private/tree/main/docs', 'https://www.gone.example/page?x=1#y']) expect(isClosedLink(url, CLOSED), url).toBe(true);
    for (const url of ['https://github.com/o/private-viewer', 'https://github.com/o', 'https://shop.gone.example', '', null, undefined]) expect(isClosedLink(url, CLOSED), String(url)).toBe(false);
  });

  it('takes the links and the repo, names each, and leaves the rest as they were', () => {
    const open = { label: 'Demo', url: 'https://open.example', role: 'demo' };
    const bare = { label: 'PyPI package' };
    const w = { id: 'w', repo: 'https://github.com/o/private', deployment: [{ label: 'GitHub repo', url: 'https://github.com/o/private' }, open, bare] };
    expect(withoutClosedLinks(w, CLOSED)).toEqual(['closed repo cleared: w (https://github.com/o/private)', 'closed link dropped: w "GitHub repo" (https://github.com/o/private)']);
    expect(w).toEqual({ id: 'w', repo: null, deployment: [open, bare] });
    expect(withoutClosedLinks(w, CLOSED)).toEqual([]);
  });

  it('holds for what the catalog kept, what the export sends, what a scaffold makes of a repo, and a range', () => {
    const [local, pub, overlay] = [miniLocal(), miniPublic(), { ...miniOverlay(), closed_links: { why: 'a test', addresses: CLOSED } }];
    const dead = { label: 'GitHub repo', url: 'https://github.com/o/private' };
    const kept = local.works.find((/** @type {any} */ w) => pub.works.some((/** @type {any} */ p) => p.id === w.id));
    kept.deployment = [dead, { label: 'Open', url: 'https://open.example' }];
    pub.works.push({ ...pub.works[0], id: 'all-closed', name: 'All Closed', source_kind: 'repo', family: null, peak: null, relationships: [], repo: 'git@github-x:o/private.git', deployment: [{ label: 'Gone', url: 'https://gone.example/a', role: 'demo' }] });
    pub.families[0].deployment = [{ label: 'Gone', url: 'https://gone.example', role: 'informational' }];
    const { data, report } = buildWorksNext(local, pub, overlay, { date: DATE });
    expect(work(data, kept.id).deployment.map((/** @type {any} */ d) => d.url)).not.toContain(dead.url);
    expect(work(data, kept.id).deployment.map((/** @type {any} */ d) => d.url)).toContain('https://open.example');
    expect(work(data, 'all-closed')).toMatchObject({ repo: null, deployment: [] });
    expect(data.families[0].deployment).toBeUndefined();
    expect(report).toContain('closed repo cleared: all-closed (https://github.com/o/private)');
    expect(report).toContain(`closed link dropped: range ${data.families[0].id} "Gone" (https://gone.example)`);
  });

  it('the served catalog holds no link on the committed list', () => {
    const { closed_links: closed } = JSON.parse(readFileSync(new URL('../metadata/corpus-overlay.json', import.meta.url), 'utf8'));
    expect(closed.why).toBeTruthy();
    const { works, families } = real();
    const links = [...works.flatMap((/** @type {any} */ w) => [w.repo, ...w.deployment.map((/** @type {any} */ d) => d.url)]), ...families.flatMap((/** @type {any} */ f) => (f.deployment ?? []).map((/** @type {any} */ d) => d.url))];
    expect(links.filter((url) => isClosedLink(url, closed.addresses))).toEqual([]);
  });
});
