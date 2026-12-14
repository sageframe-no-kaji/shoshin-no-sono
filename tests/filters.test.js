import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createIndexer } from '../src/indexer.js';
import {
  escapeHtml, filterWorks, chipVocabulary, TYPE_ORDER, TIPS, anyChip, countHtml, onMapCount, filtersHtml, listedCount,
} from '../src/filters.js';

const data = JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8'));
const idx = createIndexer(data);
const EMPTY = { themes: [], media: [], status: [] };

/** A minimal unclassified catalog: no vocabularies, so chips come from the corpus. @type {any} */
const bare = {
  doors: [{ id: 'd', number: 1, name: 'D', intro: null }],
  works: [
    { id: 'w', name: 'W', door: 'd', featured: false, importance: 1, short_description: 's', media: ['writing'], themes: ['zeta', 'alpha'], status: 'shipped', deployment: [], repo: null, relationships: [], type: ['zine'] },
    { id: 'v', name: 'V', door: 'd', featured: false, importance: 1, short_description: 's', media: ['software'], themes: [], status: 'live', deployment: [], repo: null, relationships: [] },
  ],
};

describe('filterWorks — the filter_composition rule (moved from grid.js)', () => {
  it('empty state matches everything but the archived essays (79 works, 4 archived essays)', () => {
    expect(filterWorks(idx, EMPTY)).toHaveLength(75);
  });

  it('single theme narrows', () => {
    const ids = filterWorks(idx, { ...EMPTY, themes: ['craft'] }).map((w) => w.id);
    expect(ids).toContain('ho-system');
    expect(ids).toContain('dandori');
    expect(ids).not.toContain('edelmore');
  });

  it('multiple values within a category are additive (OR)', () => {
    const craft = filterWorks(idx, { ...EMPTY, themes: ['craft'] }).length;
    const both = filterWorks(idx, { ...EMPTY, themes: ['craft', 'sovereignty'] }).length;
    expect(both).toBeGreaterThan(craft);
  });

  it('categories compose multiplicatively (AND)', () => {
    const ids = filterWorks(idx, { themes: ['craft'], media: ['writing'], status: [] }).map((w) => w.id);
    expect(ids.sort()).toEqual([
      'a-condition-of-the-dash',
      'everybody-is-lying',
      'everybody-is-shipping-work-nobody-asked-for',
      'falcon-cameras',
      'ho-actually',
      'prompting-not-programming',
      'three-hours',
      'walking-without-google-maps',
    ]);
  });

  it('a type chip and a theme chip compose', () => {
    const ids = filterWorks(idx, { ...EMPTY, types: ['application'], themes: ['sovereignty'] }).map((w) => w.id);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      const w = /** @type {import('../src/indexer.js').Work} */ (idx.getWork(id));
      expect(w.type).toContain('application');
      expect(w.themes).toContain('sovereignty');
    }
  });

  it('an archived essay is listed when its status is asked for', () => {
    const archived = filterWorks(idx, { ...EMPTY, status: ['archived'] });
    expect(archived.length).toBeGreaterThanOrEqual(4);
  });
});

describe('chipVocabulary', () => {
  it('derives the present vocabulary from the corpus, sorted', () => {
    const vocab = chipVocabulary(idx);
    expect(vocab.themes).toContain('craft');
    expect(vocab.media).toEqual(['image', 'methodology', 'software', 'venture', 'website', 'writing']);
    expect(vocab.status).toContain('near-publication');
    expect(vocab.themes).toEqual([...vocab.themes].sort());
  });

  it('sets the type chips in the board\'s order', () => {
    expect(chipVocabulary(idx).types).toEqual([...TYPE_ORDER]);
  });

  it('puts a type the order does not know after the known ones, in vocabulary order', () => {
    const vocab = chipVocabulary(createIndexer({ ...data, type_vocabulary: { zine: 'zine', ...data.type_vocabulary, atlas: 'atlas' } }));
    expect(vocab.types).toEqual([...TYPE_ORDER, 'zine', 'atlas']);
  });

  it('an unclassified catalog takes types and themes from the corpus', () => {
    const vocab = chipVocabulary(createIndexer(bare));
    expect(vocab.types).toEqual(['zine']);
    expect(vocab.themes).toEqual(['alpha', 'zeta']);
    expect(vocab.status).toEqual(['live', 'shipped']);
  });
});

describe('the count line', () => {
  it('reads "N works, M on the map" at rest', () => {
    expect(countHtml({ shown: 75, listed: 75, onMap: 67, narrowed: false })).toBe('75 works, 67 on the map');
    expect(countHtml({ shown: 1, listed: 1, onMap: 0, narrowed: false })).toBe('1 work, 0 on the map');
  });

  it('reads "N of M · Show all" when narrowed', () => {
    const html = countHtml({ shown: 12, listed: 75, onMap: 67, narrowed: true });
    expect(html).toContain('12 of 75 · ');
    expect(html).toContain('data-action="show-all"');
    expect(html).toContain('>Show all</button>');
  });

  it('counts the works the map draws: 67', () => {
    expect(onMapCount(idx)).toBe(67);
  });

  it('anyChip is true for any category with a value', () => {
    expect(anyChip(EMPTY)).toBe(false);
    expect(anyChip({ ...EMPTY, types: [] })).toBe(false);
    expect(anyChip({ ...EMPTY, types: ['site'] })).toBe(true);
    expect(anyChip({ ...EMPTY, status: ['archived'] })).toBe(true);
  });
});

describe('filtersHtml', () => {
  const counts = { shown: 75, listed: 75, onMap: 67, narrowed: false };

  it('renders Type then Theme, each with its label, its "i" and its note', () => {
    const html = filtersHtml(idx, EMPTY, counts);
    expect(html.indexOf('data-group="types"')).toBeLessThan(html.indexOf('data-group="themes"'));
    expect(html).toContain('aria-label="What type means" aria-describedby="tip-types"');
    expect(html).toContain('aria-label="What theme means" aria-describedby="tip-themes"');
    expect(html).toContain(`id="tip-types">${escapeHtml(TIPS.types)}`);
    expect(html).toContain(`id="tip-themes">${escapeHtml(TIPS.themes)}`);
  });

  it('one chip per type and theme, with the producer\'s labels', () => {
    const html = filtersHtml(idx, EMPTY, counts);
    expect([...html.matchAll(/data-category="types"/g)]).toHaveLength(9);
    expect([...html.matchAll(/data-category="themes"/g)]).toHaveLength(10);
    expect(html).toContain('data-value="human-ai-collaboration">human/AI collaboration</button>');
    expect(html).not.toContain('aria-pressed="true"');
  });

  it('marks the chips that are on', () => {
    const html = filtersHtml(idx, { ...EMPTY, types: ['site'], themes: ['care'] }, { ...counts, narrowed: true, shown: 2 });
    expect(html).toContain('aria-pressed="true" data-category="types" data-value="site"');
    expect(html).toContain('aria-pressed="true" data-category="themes" data-value="care"');
    expect(html).toContain('2 of 75');
  });

  it('carries the count at the end of the Theme label row, announced politely', () => {
    const html = filtersHtml(idx, EMPTY, counts);
    const themes = html.slice(html.indexOf('data-group="themes"'));
    expect(themes).toMatch(/<span class="count" aria-live="polite">75 works, 67 on the map<\/span>\s*<\/div>/);
  });

  it('an unclassified catalog renders its chips with their own words', () => {
    const html = filtersHtml(createIndexer(bare), EMPTY, counts);
    expect(html).toContain('data-value="zine">zine</button>');
    expect(html).toContain('data-value="alpha">alpha</button>');
  });

  it('hostile vocabulary cannot inject markup', () => {
    const html = filtersHtml(createIndexer({ ...data, theme_labels: { ...data.theme_labels, care: '<b>care</b>' } }), EMPTY, counts);
    expect(html).not.toContain('<b>care</b>');
    expect(html).toContain('&lt;b&gt;care&lt;/b&gt;');
  });
});

describe('escapeHtml', () => {
  it('escapes the five characters that matter', () => {
    expect(escapeHtml(`<img src=x onerror="alert('&')">`)).toBe(
      '&lt;img src=x onerror=&quot;alert(&#39;&amp;&#39;)&quot;&gt;',
    );
  });
});

describe("the count's whole (review F06)", () => {
  it('is the 75 the listing admits with no chip on', () => {
    expect(listedCount(idx, EMPTY)).toBe(75);
    expect(listedCount(idx, { ...EMPTY, themes: ['craft'] })).toBe(75);
  });

  it('counts the archived essays on both sides when the URL asks for them', async () => {
    const { parseState } = await import('../src/gate.js');
    const state = parseState('?status=shipped,in-development,live,near-publication,published,scaffolded,archived', true);
    const shown = filterWorks(idx, state).length;
    const whole = listedCount(idx, state);
    expect(whole).toBe(79);
    expect(shown).toBeLessThanOrEqual(whole);
    expect(countHtml({ shown, listed: whole, onMap: 67, narrowed: true })).toMatch(/^79 of 79 · /);
  });

  it('never lets the part exceed the whole, for any one status asked for', () => {
    const statuses = [...new Set(idx.works().map((w) => w.status))];
    for (const s of statuses) {
      const state = { ...EMPTY, status: [s] };
      expect(filterWorks(idx, state).length, s).toBeLessThanOrEqual(listedCount(idx, state));
    }
  });
});
