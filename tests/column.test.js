import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createIndexer } from '../src/indexer.js';
import { escapeHtml } from '../src/filters.js';
import {
  HEADING, shownIds, indexOrder, openHtml, heroLine, typeText,
  columnHeadHtml, roadsHtml, doorLineHtml, searchHtml, indexHtml, columnHtml,
} from '../src/column.js';

const data = JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8'));
const idx = createIndexer(data);
const EMPTY = { themes: [], media: [], status: [] };
const OPEN = { fold: false, q: '' };
const DOORS = ['software', 'human-ai-collaboration', 'method', 'writing', 'endeavors'];

/** The work ids of the index rows, in order. @param {string} html */
const rowIds = (html) => [...html.matchAll(/<li class="row" data-work="([^"]+)"/g)].map((m) => m[1]);

/** A small catalog: one door with no feature, one work with no link, no vocabularies. @type {any} */
const small = {
  doors: [
    { id: 'b', number: 2, name: 'Bee', intro: null },
    { id: 'a', number: 1, name: '<i>Aye</i>', intro: null },
  ],
  works: [
    { id: 'z', name: 'Zed', door: 'a', featured: false, importance: 1, hero: null, short_description: 'the short', media: ['writing', 'image'], themes: [], tags: [], status: 'shipped', deployment: [{ label: 'none', url: null }], repo: null, relationships: [] },
    { id: 'm', name: '<script>x</script>', door: 'a', featured: true, importance: 3, hero: null, short_description: 'lead short', media: ['software'], themes: [], tags: [], status: 'shipped', deployment: [], repo: null, relationships: [] },
    { id: 'c', name: 'Cee', door: 'b', featured: false, importance: 2, hero: 'a hero', short_description: 's', media: ['software'], themes: [], tags: [], status: 'shipped', deployment: [], repo: null, relationships: [] },
  ],
};

describe('Five Roads In', () => {
  it('one road per door, in Keisaku\'s order, each led by the door\'s feature', () => {
    const html = roadsHtml(idx);
    expect([...html.matchAll(/<section class="road" data-door="([^"]+)"/g)].map((m) => m[1])).toEqual(DOORS);
    expect([...html.matchAll(/data-work="([^"]+)"/g)].map((m) => m[1])).toEqual([
      'palana', 'shodo', 'ho-system', 'constructive-interference', 'blueprint-for-creativity',
    ]);
  });

  it('a road shows the door\'s name, the feature\'s name, its main destination and its hero line', () => {
    const html = roadsHtml(idx);
    const shodo = html.slice(html.indexOf('data-door="human-ai-collaboration"'), html.indexOf('data-door="method"'));
    expect(shodo).toContain('<span class="smallcaps">Human/AI Collaboration</span>');
    expect(shodo).toContain('<button type="button" class="road-name" data-open="shodo">Shodō</button>');
    // Its own site leads its road (Andrew's ruling, 14 December).
    expect(shodo).toContain('<a class="road-dest" href="https://shodo.sageframe.net">Live demo</a>');
    expect(shodo).toContain('<p class="road-hero">A map to the library of your AI universe.</p>');
  });

  it('"See all" names its door for a screen reader and jumps to it', () => {
    const html = roadsHtml(idx);
    for (const door of DOORS) expect(html).toContain(`data-jump="${door}"`);
    expect(html).toContain('aria-label="See all: Software">See all</button>');
  });

  it('a feature with no hero line shows its short description', () => {
    const blueprint = /** @type {import('../src/indexer.js').Work} */ (idx.getWork('blueprint-for-creativity'));
    expect(blueprint.hero).toBeNull();
    expect(heroLine(blueprint)).toBe(blueprint.short_description);
    expect(roadsHtml(idx)).toContain(`<p class="road-hero">${escapeHtml(blueprint.short_description)}</p>`);
  });

  it('a door with no feature shows its name and "See all" alone; a feature with no link shows none', () => {
    const html = roadsHtml(createIndexer(small));
    expect(html).toContain('<section class="road" data-door="b"><div class="road-head">');
    expect(html).not.toContain('class="road-dest"');
    expect(html).toContain('<p class="road-hero">lead short</p>');
  });

  it('escapes what the catalog says', () => {
    const html = roadsHtml(createIndexer(small));
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<i>Aye</i>');
    expect(html).toContain('&lt;i&gt;Aye&lt;/i&gt;');
  });
});

describe('the folded roads and the heading', () => {
  it('folded, the doors are one line of jumps', () => {
    const html = doorLineHtml(idx);
    expect([...html.matchAll(/data-jump="([^"]+)"/g)].map((m) => m[1])).toEqual(DOORS);
    expect(html).toContain('>Human/AI Collaboration</button>');
    expect(html).not.toContain('aria-label');
    expect([...html.matchAll(/class="door-sep"/g)]).toHaveLength(4);
  });

  it('the fold button says what it does and whether the roads are open', () => {
    expect(columnHeadHtml(OPEN)).toContain(`<h2 class="column-title" tabindex="-1">${HEADING}</h2>`);
    expect(columnHeadHtml(OPEN)).toContain('aria-expanded="true" aria-controls="roads">Fold away');
    expect(columnHeadHtml({ fold: true, q: '' })).toContain('aria-expanded="false" aria-controls="roads">Unfold');
    expect(HEADING).toBe('Five Roads In');
  });
});

describe('the index', () => {
  it('lists the 75 listed works under their doors, features first, the rest A–Z', () => {
    const html = indexHtml(idx, shownIds(idx, EMPTY, ''));
    expect([...html.matchAll(/<section class="index-door" id="door-([^"]+)"/g)].map((m) => m[1])).toEqual(DOORS);
    expect(rowIds(html)).toHaveLength(75);
    for (const door of DOORS) {
      const works = indexOrder(idx, door);
      expect(works[0].featured).toBe(true);
      const rest = works.filter((w) => !w.featured).map((w) => w.name);
      expect(rest).toEqual([...rest].sort((a, b) => a.localeCompare(b, 'en')));
    }
  });

  it('a row is a name, "door feature" for a feature, a dotted leader and its types', () => {
    const html = indexHtml(idx, shownIds(idx, EMPTY, ''));
    expect(html).toContain('<li class="row" data-work="palana"><button type="button" class="row-name" data-open="palana">Pālana</button><span class="row-note">door feature</span><span class="leader" aria-hidden="true"></span><span class="row-type">application</span></li>');
    const qc = /** @type {import('../src/indexer.js').Work} */ (idx.getWork('audiobook-qc'));
    expect(html).toContain(`<span class="row-type">${typeText(idx, qc)}</span>`);
    expect(typeText(idx, qc)).toMatch(/, /);
  });

  it('a chip narrows the index', () => {
    const shown = shownIds(idx, { ...EMPTY, types: ['site'] }, '');
    const ids = rowIds(indexHtml(idx, shown));
    expect(ids.length).toBe(shown.size);
    expect(ids.length).toBeLessThan(75);
    for (const id of ids) expect(idx.getWork(id)?.type).toContain('site');
  });

  it('a search narrows the index, and composes with a chip', () => {
    expect(rowIds(indexHtml(idx, shownIds(idx, EMPTY, 'shodo')))).toContain('shodo');
    const both = shownIds(idx, { ...EMPTY, themes: ['craft'] }, 'zfs');
    for (const id of both) {
      expect(idx.getWork(id)?.themes).toContain('craft');
      expect(idx.search('zfs').map((w) => w.id)).toContain(id);
    }
    expect(shownIds(idx, { ...EMPTY, themes: ['care'] }, 'shodo').size).toBe(0);
  });

  it('a door with nothing shown keeps its heading and says so; nothing shown at all says so once', () => {
    const html = indexHtml(idx, shownIds(idx, EMPTY, 'shodo'));
    expect(html).toContain('id="door-endeavors"');
    expect(html).toContain('<p class="none">None here match.</p>');
    // Nothing shown: one line says so, and every door keeps its section (review F05).
    const empty = indexHtml(idx, new Set());
    expect(empty.startsWith('<p class="none">No works match.</p>')).toBe(true);
    for (const door of DOORS) expect(empty).toContain(`id="door-${door}" data-door="${door}"`);
    expect(empty.match(/None here match\./g)).toHaveLength(DOORS.length);
  });

  it('an unclassified work ends on its media', () => {
    const small_ = createIndexer(small);
    expect(typeText(small_, /** @type {any} */ (small_.getWork('z')))).toBe('writing, image');
    expect(indexOrder(small_, 'a').map((w) => w.id)).toEqual(['m', 'z']);
  });
});

describe('a name opens its card (ho-08.58)', () => {
  it('is a button naming the work it opens, its name escaped', () => {
    expect(openHtml(/** @type {any} */ ({ id: 'a"b', name: 'A & B' }), 'row-name')).toBe(
      '<button type="button" class="row-name" data-open="a&quot;b">A &amp; B</button>',
    );
  });

  it('every road and every index row carries one', () => {
    const html = columnHtml(idx, EMPTY, OPEN);
    const opens = [...html.matchAll(/data-open="([^"]+)"/g)].map((m) => m[1]);
    const rows = rowIds(html);
    expect(rows.length).toBeGreaterThan(0);
    for (const id of rows) expect(opens).toContain(id);
    for (const door of idx.doors()) {
      const lead = idx.leadFeature(door.id);
      if (lead) expect(roadsHtml(idx)).toContain(`data-open="${lead.id}"`);
    }
  });
});

describe('the column, whole', () => {
  it('open: the roads show, the door line is hidden, the search is empty', () => {
    const html = columnHtml(idx, EMPTY, OPEN);
    expect(html).toContain('<div class="roads" id="roads">');
    expect(html).toContain('aria-label="Doors" hidden>');
    expect(html).toContain('value=""');
    expect(html.indexOf('id="roads"')).toBeLessThan(html.indexOf('type="search"'));
    expect(html.indexOf('type="search"')).toBeLessThan(html.indexOf('id="index"'));
  });

  it('folded: the roads hide, the door line shows above the search', () => {
    const html = columnHtml(idx, EMPTY, { fold: true, q: '' });
    expect(html).toContain('<div class="roads" id="roads" hidden>');
    expect(html).toContain('aria-label="Doors">');
    expect(html.indexOf('id="door-line"')).toBeLessThan(html.indexOf('type="search"'));
  });

  it('the search holds what was typed, escaped, and the index answers it', () => {
    const html = columnHtml(idx, EMPTY, { fold: false, q: 'zfs "x' });
    expect(html).toContain('value="zfs &quot;x"');
    expect(searchHtml('a<b')).toContain('value="a&lt;b"');
    expect(rowIds(columnHtml(idx, EMPTY, { fold: false, q: 'zfs' })).length).toBeGreaterThan(0);
  });
});

describe('an empty search keeps every door reachable (review F05)', () => {
  it('every road and folded door jump has its section', () => {
    const html = columnHtml(idx, EMPTY, { fold: false, q: 'zzzz-no-such-word' });
    expect(rowIds(html)).toEqual([]);
    const jumps = [...html.matchAll(/data-jump="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(jumps)).toEqual(new Set(DOORS));
    for (const door of DOORS) expect(html).toContain(`id="door-${door}"`);
  });
});
