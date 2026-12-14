import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildWorksNext } from '../scripts/build-works-next.mjs';
import { validateWorks } from '../scripts/validate-works.mjs';
import { createIndexer } from '../src/indexer.js';
import { parseState, serializeState } from '../src/gate.js';
import { filterWorks, filtersHtml } from '../src/filters.js';
import { indexSideHtml } from '../src/column.js';
import { cardHtml } from '../src/card.js';
import { sampled } from '../src/cartographer.js';

const read = (/** @type {string} */ path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const schema = read('../schema.json');
const vocab = Object.fromEntries(['type_vocabulary', 'theme_labels', 'theme_vocabulary', 'status_bucket_vocabulary']
  .map(key => [key, schema[key].values]));

/** Small, complete records keep this producer/consumer test independent of a sibling checkout. */
function fixture() {
  const data = read('../works.json');
  // The base is a real record stripped of its producer identity: each fixture work declares its own.
  const base = { ...data.works.find((/** @type {any} */ w) => w.id === 'sharibako') };
  for (const f of ['source_kind', 'source_id', 'source_status']) delete base[f];
  /** @param {string} id @param {object} [fields] */
  const work = (id, fields = {}) => ({
    ...base, id, family: null, peak: null, peak_of: null, relationships: [], deployment: [], ...fields,
  });
  /** @param {string} id @param {string} kind @param {object} [fields] */
  const record = (id, kind, fields = {}) => ({
    ...work(id), source_kind: kind, door: 'software', type: ['application', 'utility'], themes: ['sovereignty', 'tending'],
    status_bucket: 'in-development', ...fields,
  });
  const family = { ...data.families[0], peak_id: null };
  const local = { ...data, families: [family], works: [
    work('tool', { family: family.id, peak: 'sub-peak', peak_of: 'retired', plot: false }),
    work('retired', { family: family.id }), work('private'), work('same-id'), work('archived', { status: 'archived' }),
  ] };
  const essay = { tech_stack: null, door: 'writing', type: ['writing'], themes: [], status: 'archived', status_bucket: null };
  const doors = [
    { id: 'software', number: 1, name: 'Software', intro: 'Tools that run.' },
    { id: 'writing', number: 2, name: 'Writing', intro: null },
  ];
  const pub = { ...vocab, doors, works: [
    // Keisaku's placement keeps the tool off the map.
    record('tool', 'repo', { plot: false, family: family.id, peak: 'sub-peak', deployment: [{ label: 'Companion', url: 'https://example.org/site', role: 'sales' }] }),
    record('same-id', 'essay', essay), record('same-id', 'repo', { type: ['method', 'instrument'] }),
    record('archived', 'essay', essay), record('old-essay', 'essay', { ...essay, status: 'published', status_bucket: 'production-published' }),
    record('catalog', 'catalog', { door: 'writing', type: [], themes: [], status_bucket: null }),
  ], families: [{ id: family.id, name: family.name, closeness: family.closeness, peak_id: null,
    deployment: [{ label: 'Family site', url: 'https://example.org/family', role: 'informational' }] }] };
  /** @type {any} */
  const overlay = {
    // The essay shares its producer id with the repo; the catalog keeps the repo on the bare id.
    id_map: { 'old-essay': 'local-essay', 'essay/same-id': 'same-id-essay' }, source_kinds: { 'same-id': 'repo', private: 'repo', tool: 'repo', retired: 'repo', archived: 'essay', catalog: 'catalog', 'local-essay': 'essay' },
    new_works: [work('catalog'), work('unlisted')],
    patch: {
      tool: { hero: 'Editorial', themes: ['infrastructure'], type: ['site'], deployment: [], status_bucket: 'seed',
        relationships: [{ target: 'catalog', type: 'companion_to', note: 'editorial' }] },
      'local-essay': { media: ['methodology'], themes: ['craft'] },
      catalog: { themes: ['attention'] },
    },
  };
  return { local, pub, overlay };
}

function candidate() {
  const { local, pub, overlay } = fixture();
  return buildWorksNext(local, pub, overlay);
}

/** @param {{ id: string }[]} works */
const byId = (works) => [...works].sort((a, b) => a.id.localeCompare(b.id));

describe('classification at the catalog boundary', () => {
  it('merges by producer identity before transforming or patching the work', () => {
    const { data, report } = candidate();
    expect(validateWorks(data)).toEqual([]);
    const idx = createIndexer(data);
    // The export decides membership: retired and private are dropped, the essay namesake joins under its alias.
    expect(idx.works().map(w => w.id)).toEqual(['tool', 'same-id', 'archived', 'same-id-essay', 'local-essay', 'catalog']);
    expect(idx.getWork('tool')).toMatchObject({ hero: 'Editorial', type: ['application', 'utility'], door: 'software',
      themes: ['sovereignty', 'tending'], status_bucket: 'in-development', plot: false, peak_of: null });
    expect(idx.getOutgoing('tool', 'companion_to')).toHaveLength(1);
    expect(idx.getWork('local-essay')).toMatchObject({ source_kind: 'essay', source_id: 'old-essay',
      type: ['writing'], media: ['methodology'], themes: [] });
    expect(idx.getWork('same-id')?.type).toEqual(['method', 'instrument']);
    expect(idx.getWork('catalog')).toMatchObject({ type: [], themes: [], status_bucket: null });
    expect(report.join('\n')).toContain('overrode stale overlay themes: tool');
    expect(report.join('\n')).toContain('unassigned: catalog/catalog');
    expect(report.join('\n')).toContain('cleared peak_of retired: tool (its anchor is not in the catalog)');
    expect(report).toEqual(expect.arrayContaining(['dropped (not in the export): repo/private', 'dropped (not in the export): repo/retired']));
    expect(data.theme_vocabulary).toEqual(vocab.theme_vocabulary);
    expect(data.theme_labels).toEqual(vocab.theme_labels);
    expect(candidate().data.works).toEqual(data.works);
  });

  it('refuses indistinguishable sources and a missing repo cannot inherit its namesake essay', () => {
    const { local, pub, overlay } = fixture();
    pub.works.reverse();
    expect(byId(buildWorksNext(local, pub, overlay).data.works)).toEqual(byId(candidate().data.works));
    pub.works.push({ ...pub.works.find(w => w.id === 'tool') });
    expect(() => buildWorksNext(local, pub, overlay)).toThrow(/share the catalog id tool/);
    pub.works = pub.works.filter(w => w.id !== 'tool' && !(w.id === 'same-id' && w.source_kind === 'repo'));
    expect(createIndexer(buildWorksNext(local, pub, overlay).data).getWork('same-id')).toBeUndefined();
  });

  it('can select the essay in an ID collision without reviving either repo or overlay themes', () => {
    const { local, pub, overlay } = fixture();
    overlay.source_kinds['same-id'] = 'essay';
    overlay.id_map = { 'old-essay': 'local-essay', 'repo/same-id': 'same-id-repo' };
    const { data } = buildWorksNext(local, pub, overlay);
    expect(createIndexer(data).getWork('same-id')).toMatchObject({
      source_kind: 'essay', type: ['writing'], themes: [], status_bucket: null,
    });
  });

  it('preserves raw catalog status and uses the essay source for archive visibility', () => {
    const { local, pub, overlay } = fixture();
    const archived = local.works.find((/** @type {any} */ w) => w.id === 'archived');
    archived.status = 'published';
    const { data } = buildWorksNext(local, pub, overlay);
    const idx = createIndexer(data);
    expect(idx.getWork('archived')).toMatchObject({ status: 'published', source_status: 'archived' });
    expect(filterWorks(idx, parseState('')).map(w => w.id)).not.toContain('archived');
    expect(validateWorks(data)).toEqual([]);
    data.works.find((/** @type {any} */ w) => w.id === 'archived').status_bucket = 'seed';
    expect(validateWorks(data)).toContain('archived: an archived essay cannot carry a status bucket');
  });

  it.each([
    ['type', ['reference', 'utility', 'method', 'writing']], ['type', ['method', 'method']],
    ['type', ['software']], ['type', null], ['themes', ['care', 'care']], ['themes', ['relationship']],
    ['themes', ['care', 'agency', 'craft', 'learning']], ['themes', null], ['status_bucket', 'shipped'],
    ['status_bucket', undefined], ['source_kind', 'other'], ['source_id', ''],
  ])('rejects invalid %s selection %j', (key, value) => {
    const { data } = candidate();
    data.works[0][String(key)] = value;
    expect(validateWorks(data).length).toBeGreaterThan(0);
  });

  it('rejects undeclared vocabulary entries, missing labels, and duplicate producer identities', () => {
    const { data } = candidate();
    data.type_vocabulary = { ...data.type_vocabulary, other: 'other' };
    data.theme_labels = { ...data.theme_labels, care: '' };
    data.works[1].source_id = data.works[0].source_id;
    expect(validateWorks(data)).toEqual(expect.arrayContaining([
      'invalid portfolio vocabulary: type_vocabulary', 'invalid portfolio vocabulary: theme_labels',
      expect.stringContaining('duplicate producer identity'),
    ]));
  });
});

describe('classified browse and shared URLs', () => {
  const idx = createIndexer(candidate().data);
  const ids = (/** @type {string} */ search) => filterWorks(idx, parseState(search, true)).map(w => w.id);
  it('matches either type, combines all three axes, and round-trips in the Gate', () => {
    for (const type of ['utility', 'application', 'writing,utility']) {
      const query = `?type=${type}&theme=tending&bucket=in-development,seed`;
      expect(ids(query)).toEqual(['tool']);
      expect(serializeState(parseState(query, true))).toBe(query);
    }
    expect(ids('?type=utility&theme=care')).toEqual([]);
    expect(ids('?type=utility&bucket=seed')).toEqual([]);
  });
  it('retains legacy theme, media and raw-status doors, including explicit archive access', () => {
    expect(parseState('?theme=relationship,infrastructure,tending', true).themes).toEqual(['human-ai-collaboration', 'tending']);
    expect(parseState('?theme=infrastructure').themes).toEqual(['infrastructure']);
    expect(ids('?media=methodology&status=published')).toEqual(['local-essay']);
    expect(ids('?status=archived')).toEqual(['archived', 'same-id-essay']);
    expect(ids('')).not.toContain('archived');
    expect(ids('')).toContain('catalog');
    expect(sampled(/** @type {import('../src/indexer.js').Work} */ (idx.getWork('tool')))).toBe(false);
  });
  it('renders exact producer labels in the chips, and lists only what the filter passes', () => {
    const counts = { shown: 1, listed: 1, onMap: 0, narrowed: false };
    const html = filtersHtml(idx, parseState(''), counts);
    for (const label of ['human/AI collaboration', 'application', 'utility']) expect(html).toContain(`>${label}</button>`);
    const column = indexSideHtml(idx, parseState(''), { side: 'index', q: '' });
    expect(column).toContain('data-work="tool"');
    expect(column).not.toContain('data-work="retired"');
    expect(column).not.toContain('data-work="archived"');
    expect(indexSideHtml(idx, parseState('?status=archived', true), { side: 'index', q: '' })).toContain('data-work="archived"');
  });
  it("keeps both companion routes: the work's own site and its family's (review F01)", () => {
    const tool = /** @type {import('../src/indexer.js').Work} */ (idx.getWork('tool'));
    const card = cardHtml(idx, tool, { onMap: false, zoomed: false, state: parseState('') });
    expect(card).toContain('href="https://example.org/site"');
    expect(card).toContain('href="https://example.org/family"');
  });
});
