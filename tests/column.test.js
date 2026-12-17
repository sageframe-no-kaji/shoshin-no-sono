import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createIndexer } from '../src/indexer.js';
import { escapeHtml } from '../src/filters.js';
import {
  HEADING, SIDES, sideChipsHtml, shownIds, indexOrder, openHtml, heroLine, typeText,
  roadsHeadHtml, roadsHtml, doorChipsHtml, searchHtml, indexHtml, roadsSideHtml, indexSideHtml,
} from '../src/column.js';

const data = JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8'));
const idx = createIndexer(data);
const EMPTY = { themes: [], media: [], status: [] };
const INDEX = { side: /** @type {const} */ ('index'), q: '' };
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
    expect(shodo).toContain('<button type="button" class="road-name" data-open="shodo"><span class="road-name-text">Shodō</span></button>');
    // Its own site leads its road (Andrew's ruling, 14 December).
    expect(shodo).toContain('<a class="road-dest" href="https://shodo.sageframe.net">Live demo</a>');
    expect(shodo).toContain('<p class="road-hero">A map to the library of your AI universe.</p>');
  });

  it('"See all" names its door for a screen reader and chooses it', () => {
    const html = roadsHtml(idx);
    for (const door of DOORS) expect(html).toContain(`data-see="${door}"`);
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

describe('the two chips at the top of every side (ho-08.64 Decision 7, ho-08.67)', () => {
  it('are Door and Search, with the side showing pressed', () => {
    expect(SIDES.map(([, name]) => name)).toEqual(['Door', 'Search']);
    for (const [side] of SIDES) {
      const html = sideChipsHtml(side);
      expect([...html.matchAll(/data-side="([^"]+)"/g)].map((m) => m[1])).toEqual(['roads', 'index']);
      expect([...html.matchAll(/aria-pressed="true" data-side="([^"]+)"/g)].map((m) => m[1])).toEqual([side]);
    }
    expect(sideChipsHtml(null)).not.toContain('aria-pressed="true"');
  });

  it('stand beside "Five Roads In", with no Search of its own', () => {
    const html = roadsHeadHtml();
    expect(html.startsWith(sideChipsHtml('roads'))).toBe(true);
    expect(html).toContain(`<h2 class="column-title" tabindex="-1">${HEADING}</h2>`);
    expect(html).not.toContain('data-action');
    expect(HEADING).toBe('Five Roads In');
  });

  it('replace every arrow', () => {
    expect(roadsSideHtml(idx) + indexSideHtml(idx, EMPTY, INDEX)).not.toContain('←');
  });
});

describe('the doors that choose (ho-08.64 Decision 8)', () => {
  it('are five chips by name, none pressed on arrival', () => {
    const html = doorChipsHtml(idx);
    expect([...html.matchAll(/data-category="doors" data-value="([^"]+)"/g)].map((m) => m[1])).toEqual(DOORS);
    expect([...html.matchAll(/>([^<]+)<\/button>/g)].map((m) => m[1])).toEqual(['Software', 'Human/AI Collaboration', 'Method', 'Writing', 'Endeavors']);
    expect(html).not.toContain('aria-pressed="true"');
  });

  it('more than one can be pressed, and the index shows those doors alone', () => {
    const state = { ...EMPTY, doors: ['writing', 'method'] };
    const html = indexSideHtml(idx, state, INDEX);
    expect([...html.matchAll(/aria-pressed="true" data-category="doors" data-value="([^"]+)"/g)].map((m) => m[1])).toEqual(['method', 'writing']);
    expect([...html.matchAll(/<section class="index-door" id="door-([^"]+)"/g)].map((m) => m[1])).toEqual(['method', 'writing']);
    expect(rowIds(html).sort()).toEqual([...indexOrder(idx, 'method'), ...indexOrder(idx, 'writing')].map((w) => w.id).filter((id) => shownIds(idx, EMPTY, '').has(id)).sort());
  });

  it('compose with the chips and the search, and an empty door still says so', () => {
    const shown = shownIds(idx, { ...EMPTY, doors: ['writing'] }, 'zfs');
    for (const id of shown) expect(idx.getWork(id)?.door).toBe('writing');
    const html = indexHtml(idx, new Set(), ['endeavors']);
    expect(html).toContain('id="door-endeavors"');
    expect(html).not.toContain('id="door-software"');
    expect(html).toContain('None here match.');
  });
});

describe('the index', () => {
  it('lists the 74 listed works under their doors, features first, the rest A–Z', () => {
    const html = indexHtml(idx, shownIds(idx, EMPTY, ''));
    expect([...html.matchAll(/<section class="index-door" id="door-([^"]+)"/g)].map((m) => m[1])).toEqual(DOORS);
    expect(rowIds(html)).toHaveLength(74);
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
    expect(ids.length).toBeLessThan(74);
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
    const html = roadsSideHtml(idx) + indexSideHtml(idx, EMPTY, INDEX);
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

describe('the two sides, whole (ho-08.59 Decision 1)', () => {
  it('the roads\' side holds the chips, the heading and the five roads, and nothing else', () => {
    const html = roadsSideHtml(idx);
    expect(html).toContain(sideChipsHtml('roads'));
    expect([...html.matchAll(/<section class="road" /g)]).toHaveLength(DOORS.length);
    for (const absent of ['type="search"', 'id="index"', 'door-chips', 'class="row"', 'fold']) expect(html).not.toContain(absent);
  });

  it('the index\'s side: the chips, the search, the doors that choose, then the index', () => {
    const html = indexSideHtml(idx, EMPTY, INDEX);
    const at = ['aria-pressed="true" data-side="index"', 'type="search"', 'id="door-chips"', 'id="index-body"', 'id="index"'].map((m) => html.indexOf(m));
    expect(at.every((x) => x >= 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(rowIds(html)).toHaveLength(74);
    expect(html).not.toContain('class="road"');
  });

  it('the doors\' chips are named Door, in small caps and not as a chip, and the group says what they do (ho-09)', () => {
    const html = indexSideHtml(idx, EMPTY, INDEX);
    const row = html.slice(html.indexOf('id="door-chips"'), html.indexOf('id="index-body"'));
    expect(row).toContain('role="group" aria-label="Filter by door"><span class="smallcaps door-label" aria-hidden="true">Door</span><button');
    // The word is not a button, so it can be neither pressed nor taken for the Door side's chip.
    expect([...row.matchAll(/<button /g)]).toHaveLength(DOORS.length);
    expect([...row.matchAll(/>Door</g)]).toHaveLength(1);
  });

  it('the search holds what was typed, escaped, and the index answers it', () => {
    const html = indexSideHtml(idx, EMPTY, { side: 'index', q: 'zfs "x' });
    expect(html).toContain('value="zfs &quot;x"');
    expect(searchHtml('a<b')).toContain('value="a&lt;b"');
    expect(rowIds(indexSideHtml(idx, EMPTY, { q: 'zfs' })).length).toBeGreaterThan(0);
    expect(rowIds(indexSideHtml(idx, EMPTY, { q: 'zfs' })).length).toBeLessThan(74);
  });

  it('a door\'s heading can take focus, for "See all" (Decision 3)', () => {
    const html = indexHtml(idx, shownIds(idx, EMPTY, ''));
    expect([...html.matchAll(/<h3 class="smallcaps index-door-name" tabindex="-1">/g)]).toHaveLength(DOORS.length);
  });
});

describe('an empty search keeps every door reachable (review F05)', () => {
  it('every road\'s "See all" and every door\'s chip has its section', () => {
    const html = roadsSideHtml(idx) + indexSideHtml(idx, EMPTY, { side: 'index', q: 'zzzz-no-such-word' });
    expect(rowIds(html)).toEqual([]);
    for (const named of [/data-see="([^"]+)"/g, /data-category="doors" data-value="([^"]+)"/g]) {
      expect([...html.matchAll(named)].map((m) => m[1])).toEqual(DOORS);
    }
    for (const door of DOORS) expect(html).toContain(`id="door-${door}"`);
  });
});
