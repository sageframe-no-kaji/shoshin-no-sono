import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createIndexer } from '../src/indexer.js';
import { escapeHtml, filterWorks, chipVocabulary, renderCatalog } from '../src/grid.js';

const data = JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8'));
const idx = createIndexer(data);
const EMPTY = { themes: [], media: [], status: [] };

describe('filterWorks — the filter_composition rule', () => {
  it('empty state matches everything but the archived essays (re-pinned at the ho-08.55 re-import: 79 works, 4 archived essays)', () => {
    expect(filterWorks(idx, EMPTY)).toHaveLength(75);
  });

  it('single theme narrows (additive within not triggered)', () => {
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
    const ids = filterWorks(idx, {
      themes: ['craft'],
      media: ['writing'],
      status: [],
    }).map((w) => w.id);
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

  it('status filters compose too', () => {
    const ids = filterWorks(idx, { themes: [], media: ['software'], status: ['in-development'] }).map(
      (w) => w.id,
    );
    expect(ids.sort()).toEqual([
      'audiobook-qc',
      'forteller',
      'jikido',
      'keisaku',
      'kinhin',
      'palana',
      'resume-engine',
      'sage-zfs',
      'sageframe-mcp',
      'satori',
      'sharibako',
      'vine-search',
    ]);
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
});

describe('renderCatalog', () => {
  it('renders the five doors in order, and Dandori, on the empty state', () => {
    const html = renderCatalog(idx, EMPTY);
    expect(html).toContain('data-work="dandori"');
    expect(html).toContain('Dandori');
    expect(html).toContain('段取り');
    expect(html).toContain('75 of 79 works');
    const doors = [...html.matchAll(/data-door="([^"]+)"/g)].map((m) => m[1]);
    expect(doors).toEqual(['software', 'human-ai-collaboration', 'method', 'writing', 'endeavors']);
  });

  it('leads each door\'s section with its feature', () => {
    const html = renderCatalog(idx, EMPTY);
    const sections = html.split('<section class="door"').slice(1);
    const leads = sections.map((s) => /data-work="([^"]+)"/.exec(s)?.[1]);
    expect(leads).toEqual(['palana', 'shodo', 'ho-system', 'constructive-interference', 'blueprint-for-creativity']);
  });

  it('filtered state renders only matching sections and marks active chips', () => {
    const html = renderCatalog(idx, { ...EMPTY, themes: ['tending'] });
    expect(html).toContain('chip-active');
    expect(html).toContain('data-door="software"');
    expect(html).not.toContain('data-door="endeavors"');
    expect(html).toContain('data-action="reset"');
  });

  it('omits the intro paragraph for a door that has none', () => {
    const html = renderCatalog(
      createIndexer(/** @type {any} */ ({
        doors: [{ id: 'd', number: 1, name: 'D', intro: null }],
        works: [{ id: 'w', name: 'W', door: 'd', featured: false, importance: 1, short_description: 's', media: [], themes: [], status: 'shipped', deployment: [], repo: null, relationships: [] }],
      })),
      EMPTY,
    );
    expect(html).toContain('data-door="d"');
    expect(html).not.toContain('door-intro');
  });

  it('an impossible filter renders the no-matches state, never a blank page', () => {
    const html = renderCatalog(idx, { themes: ['craft'], media: ['image'], status: ['live'] });
    expect(html).toContain('No works match');
    expect(html).toContain('data-action="reset"');
  });

  it('cards carry the always-link CTA from deployment[0]', () => {
    const html = renderCatalog(idx, { ...EMPTY, media: ['image'] });
    expect(html).toContain('data-work="aspirational-intelligence"');
    // aspirational-intelligence has no deployment URL — no dead CTA rendered
    expect(html).not.toContain('class="card-cta" href=""');
  });

  it('share affordance always renders; reset only under active filters', () => {
    expect(renderCatalog(idx, EMPTY)).toContain('data-action="share"');
    expect(renderCatalog(idx, EMPTY)).not.toContain('data-action="reset"');
  });
});

describe('escapeHtml', () => {
  it('escapes the five characters that matter', () => {
    expect(escapeHtml(`<img src=x onerror="alert('&')">`)).toBe(
      '&lt;img src=x onerror=&quot;alert(&#39;&amp;&#39;)&quot;&gt;',
    );
  });

  it('hostile catalog data cannot inject markup', () => {
    /** @type {any} — minimal hostile fixture; only fields the grid reads */
    const hostile = {
      doors: [{ id: 'g', number: 1, name: '<b>G</b>', intro: 'x' }],
      works: [
        {
          id: 'evil',
          name: '<script>alert(1)</script>',
          native_script: null,
          native_translation: null,
          hero: null,
          short_description: 'desc',
          media: ['software'],
          door: 'g',
          themes: ['craft'],
          status: 'shipped',
          deployment: [],
          repo: null,
          sort_order_within_door: 10,
          relationships: [],
        },
      ],
    };
    const html = renderCatalog(createIndexer(hostile), EMPTY);
    expect(html).not.toContain('<script>alert');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<b>G</b>');
  });
});
