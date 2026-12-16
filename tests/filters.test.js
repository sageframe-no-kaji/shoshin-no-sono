import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createIndexer } from '../src/indexer.js';
import {
  escapeHtml, filterWorks, chipVocabulary, TYPE_ORDER, TIPS, anyChip, knownDoors, countHtml, onMapCount, filtersHtml, listedCount, packChips, pressChip, wrapRows,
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
  it('empty state matches everything but the archived essays (78 works, 4 archived essays)', () => {
    expect(filterWorks(idx, EMPTY)).toHaveLength(74);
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

  it('carries the count once, on a line of its own before the groups, announced politely', () => {
    const html = filtersHtml(idx, EMPTY, counts);
    expect(html.match(/class="count"/g)).toHaveLength(1);
    const line = html.slice(0, html.indexOf('data-group="types"'));
    expect(line).toMatch(/^<div class="filter-line">/);
    expect(line).toMatch(/<span class="count" aria-live="polite">75 works, 67 on the map<\/span><button type="button" class="link new-map" data-action="new-map">New map<\/button><button type="button" class="link full-open" data-action="full">Full view<\/button><\/div>/);
  });

  it('a phone opens each group with a button of its own, and both start closed (ho-08.66)', () => {
    const html = filtersHtml(idx, EMPTY, counts);
    for (const [group, title] of [['types', 'Type'], ['themes', 'Theme']]) {
      expect(html).toContain(`data-fold="${group}" aria-expanded="false" aria-controls="filter-${group}">${title}</button>`);
      expect(html).toContain(`<div class="filter-group" id="filter-${group}" data-group="${group}">`);
    }
  });

  it('closed, a group says how many are on, and the way to show all is on the same line', () => {
    const html = filtersHtml(idx, { ...EMPTY, types: ['site', 'method'], themes: [] }, { ...counts, narrowed: true, shown: 9 });
    const line = html.slice(0, html.indexOf('data-group="types"'));
    expect(line).toContain('>Type<span aria-hidden="true"> · 2</span><span class="visually-hidden">, 2 on</span></button>');
    expect(line).toContain('>Theme</button>');
    expect(line).toContain('data-action="show-all"');
  });

  it('one group at a time is open', () => {
    const html = filtersHtml(idx, EMPTY, counts, 'themes');
    expect(html).toContain('data-fold="types" aria-expanded="false"');
    expect(html).toContain('data-fold="themes" aria-expanded="true"');
    expect(html.match(/ data-open>/g)).toHaveLength(1);
    expect(html).toContain('data-group="themes" data-open>');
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
  it('is the 74 the listing admits with no chip on', () => {
    expect(listedCount(idx, EMPTY)).toBe(74);
    expect(listedCount(idx, { ...EMPTY, themes: ['craft'] })).toBe(74);
  });

  it('counts the archived essays on both sides when the URL asks for them', async () => {
    const { parseState } = await import('../src/gate.js');
    const state = parseState('?status=shipped,in-development,live,near-publication,published,scaffolded,archived', true);
    const shown = filterWorks(idx, state).length;
    const whole = listedCount(idx, state);
    expect(whole).toBe(78);
    expect(shown).toBeLessThanOrEqual(whole);
    expect(countHtml({ shown, listed: whole, onMap: 67, narrowed: true })).toMatch(/^78 of 78 · /);
  });

  it('never lets the part exceed the whole, for any one status asked for', () => {
    const statuses = [...new Set(idx.works().map((w) => w.status))];
    for (const s of statuses) {
      const state = { ...EMPTY, status: [s] };
      expect(filterWorks(idx, state).length, s).toBeLessThanOrEqual(listedCount(idx, state));
    }
  });
});

describe('chips pack their rows (ho-08.59 Decision 8)', () => {
  // The Theme chips as the page measured them at 1500 × 900, in vocabulary
  // order: agency, attention, care, continuity, craft, human/AI
  // collaboration, knowledge, learning, sovereignty, tending.
  const THEMES_1500 = [81, 107, 59, 115, 68, 227, 114, 96, 123, 88];
  const GAP = 6;

  /** The room a row leaves after its chips. @param {number[]} row @param {number[]} w @param {number} width */
  const room = (row, w, width) => width - row.reduce((a, i) => a + w[i], 0) - GAP * (row.length - 1);

  /** No row ends with room for a chip set on a later row. @param {number[][]} rows @param {number[]} w @param {number} width */
  const settled = (rows, w, width) =>
    rows.every((row, r) => rows.slice(r + 1).flat().every((i) => room(row, w, width) < GAP + w[i]));

  /** The fewest rows any order allows, by trying every assignment. @param {number[]} w @param {number} width */
  const fewest = (w, width) => {
    for (let k = 1; k <= w.length; k++) {
      const used = new Array(k).fill(-GAP);
      const go = (/** @type {number} */ i) => {
        if (i === w.length) return true;
        for (let r = 0; r < k; r++) {
          if (used[r] + GAP + w[i] > width) continue;
          used[r] += GAP + w[i];
          if (go(i + 1)) return true;
          used[r] -= GAP + w[i];
        }
        return false;
      };
      if (go(0)) return k;
    }
    return w.length;
  };

  /** A small seeded generator, so the cases are the same every run. @param {number} seed */
  const rng = (seed) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

  it('Tending goes beside Craft: four rows become three', () => {
    expect(wrapRows(THEMES_1500.map((_, i) => i), THEMES_1500, 407, GAP)).toHaveLength(4);
    const order = packChips(THEMES_1500, 407, GAP);
    const rows = wrapRows(order, THEMES_1500, 407, GAP);
    expect(rows).toHaveLength(3);
    expect(rows.find((row) => row.includes(4))).toContain(9);
    expect([...order].sort((a, b) => a - b)).toEqual(THEMES_1500.map((_, i) => i));
    expect(settled(rows, THEMES_1500, 407)).toBe(true);
    // Only Tending moves: the rows above it stand as they did.
    expect(rows).toEqual([[0, 1, 2, 3], [4, 5, 9], [6, 7, 8]]);
  });

  it('searches where moving chips up does not reach the fewest rows', () => {
    // In order: [60, 60] then [90] then [90] — three rows, and neither 90
    // fits beside the two 60s; but 60 + 90 twice is two rows.
    const w = [60, 60, 90, 90];
    expect(wrapRows(w.map((_, i) => i), w, 160, GAP)).toHaveLength(3);
    const rows = wrapRows(packChips(w, 160, GAP), w, 160, GAP);
    expect(rows).toHaveLength(2);
    expect(rows).toEqual([[0, 2], [1, 3]]);
  });

  it('keeps the vocabulary order where it already packs', () => {
    const w = [100, 100, 100, 50, 50, 50];
    expect(packChips(w, 320, GAP)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(packChips([10, 20, 30], 1000, GAP)).toEqual([0, 1, 2]);
  });

  it('a chip wider than the row stands alone, and nothing is lost', () => {
    const order = packChips([50, 500, 40], 200, GAP);
    expect([...order].sort()).toEqual([0, 1, 2]);
    expect(wrapRows(order, [50, 500, 40], 200, GAP)).toEqual([[0, 2], [1]]);
    expect(packChips([], 200, GAP)).toEqual([]);
  });

  it('a chip that fits exactly fits', () => {
    expect(wrapRows(packChips([97, 97], 200, GAP), [97, 97], 200, GAP)).toHaveLength(1);
    expect(wrapRows(packChips([97, 97.5], 200, GAP), [97, 97.5], 200, GAP)).toHaveLength(2);
  });

  it('always the fewest rows, set as the browser wraps them, none ending with room for a later chip', () => {
    const next = rng(8059);
    for (let c = 0; c < 300; c++) {
      const n = 1 + Math.floor(next() * 8);
      const width = 150 + Math.floor(next() * 300);
      const w = Array.from({ length: n }, () => 40 + Math.floor(next() * 200));
      const order = packChips(w, width, GAP);
      expect([...order].sort((a, b) => a - b)).toEqual(w.map((_, i) => i));
      const rows = wrapRows(order, w, width, GAP);
      expect(rows.length, JSON.stringify({ w, width })).toBe(fewest(w.map((x) => Math.min(x, width)), width));
      expect(settled(rows, w.map((x) => Math.min(x, width)), width), JSON.stringify({ w, width })).toBe(true);
    }
  });

  it('within a row the chips keep their vocabulary order', () => {
    const rows = wrapRows(packChips(THEMES_1500, 407, GAP), THEMES_1500, 407, GAP);
    for (const row of rows) expect(row).toEqual([...row].sort((a, b) => a - b));
  });
});

describe('the chosen doors (ho-08.64 Decision 8)', () => {
  it('narrow the listing and count as the other chips do', () => {
    const state = { ...EMPTY, doors: ['method'] };
    expect(anyChip(state)).toBe(true);
    expect(filterWorks(idx, state).every((w) => w.door === 'method')).toBe(true);
    expect(filterWorks(idx, state).length).toBeLessThan(listedCount(idx, state));
    expect(listedCount(idx, state)).toBe(74);
  });

  it('are only doors the catalog holds', () => {
    expect(knownDoors(idx, EMPTY)).toBe(EMPTY);
    expect(knownDoors(idx, { ...EMPTY, doors: ['method', 'nowhere'] }).doors).toEqual(['method']);
    expect(anyChip(knownDoors(idx, { ...EMPTY, doors: ['nowhere'] }))).toBe(false);
  });
});

describe('pressing a chip (ho-08.65)', () => {
  it('a type or a theme put on asks for Search', () => {
    expect(pressChip([], 'types', 'method')).toEqual({ values: ['method'], toSearch: true });
    expect(pressChip(['care'], 'themes', 'craft')).toEqual({ values: ['care', 'craft'], toSearch: true });
  });

  it('let go, it leaves the column where it is', () => {
    expect(pressChip(['care', 'craft'], 'themes', 'care')).toEqual({ values: ['craft'], toSearch: false });
    expect(pressChip(['method'], 'types', 'method')).toEqual({ values: [], toSearch: false });
  });

  it("a door's chip, which stands on Search, only chooses", () => {
    expect(pressChip([], 'doors', 'method')).toEqual({ values: ['method'], toSearch: false });
    expect(pressChip(['method'], 'doors', 'method')).toEqual({ values: [], toSearch: false });
  });
});
