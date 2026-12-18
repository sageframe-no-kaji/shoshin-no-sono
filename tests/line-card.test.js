import { describe, expect, it } from 'vitest';
import { CARD_HEADING } from '../src/card.js';
import { createIndexer } from '../src/indexer.js';
import { lineCardHtml } from '../src/line-card.js';

/** @typedef {import('../src/indexer.js').Work} Work */
/** @typedef {import('../src/indexer.js').RawEdge} RawEdge */

/** @param {string} id @param {string} name @param {Partial<Work>} [overrides] @returns {Work} */
function work(id, name, overrides = {}) {
  return {
    id, name, door: 'd', media: ['software'], themes: [], tags: [],
    featured: false, importance: 1, status: 'shipped',
    native_script: null, native_translation: null, hero: null, color: null,
    repo: null, license: null, deployment: [], tech_stack: null,
    publication_date: null, outlet: null, word_count: null, embed_url: null,
    personal_stake: null, created: '', conceived: '', last_updated: '',
    short_description: '', substantive_description: [], relationships: [],
    images: { preview: null, gallery: [] },
    ...overrides,
  };
}

/** @param {RawEdge[]} [fromA] @param {RawEdge[]} [fromB] @param {string | null} [essayUrl] */
function catalog(fromA = [], fromB = [], essayUrl = null) {
  return createIndexer({
    doors: [{ id: 'd', name: 'D', number: 1, intro: null }],
    theme_vocabulary: {},
    families: [{
      id: 'peaks', name: 'Peaks & <Peers>', closeness: 'kindred',
      peak_id: null, parent: null, description: null, color: null,
    }],
    works: [
      work('a', 'A <Summit>', { family: 'peaks', relationships: fromA }),
      work('b', 'B & Peak', { family: 'peaks', relationships: fromB }),
      work('c', 'C'),
      work('essay"x', 'An "Essay"', {
        media: ['writing'], source_kind: 'essay',
        deployment: [{ label: 'Essay & notes', url: essayUrl }],
      }),
    ],
  });
}

describe('line cards', () => {
  it('uses the card controls and names both endpoints as work buttons', () => {
    const html = lineCardHtml(catalog([{ target: 'b', type: 'paired_with' }]), 'a b', false);
    expect(html).toContain('<div class="card-bar"><button type="button" class="chip" data-action="let-go">Let go</button></div>');
    expect(html).toContain(`id="${CARD_HEADING}" tabindex="-1">Connection</h2>`);
    expect(html).toContain('data-open="a">A &lt;Summit&gt;</button>');
    expect(html).toContain('data-open="b">B &amp; Peak</button>');
  });

  it('keeps both directions and distinct relationships, with the mirrored edge shown once', () => {
    const html = lineCardHtml(catalog(
      [{ target: 'b', type: 'validates' }, { target: 'c', type: 'documents' }],
      [{ target: 'a', type: 'paired_with' }, { target: 'a', type: 'validates' }],
    ), 'a b', false);
    expect(html.match(/paired with/g)).toHaveLength(1);
    expect(html).toContain('A &lt;Summit&gt; validates B &amp; Peak.');
    expect(html).toContain('B &amp; Peak validates A &lt;Summit&gt;.');
    expect(html).not.toContain('writes about');
  });

  it('deduplicates equivalent succession declarations and preserves their direction', () => {
    const html = lineCardHtml(catalog(
      [{ target: 'b', type: 'succeeded_by' }],
      [{ target: 'a', type: 'succeeds' }],
    ), 'a b', false);
    expect(html.match(/predecessor/g)).toHaveLength(1);
    expect(html).toContain('A &lt;Summit&gt; is B &amp; Peak’s predecessor.');
  });

  it('keeps notes and an articulating essay with the relationship that references them', () => {
    const html = lineCardHtml(catalog(
      [{ target: 'b', type: 'operationalizes', note: 'Before <after> & "now".', articulated_in: 'essay"x' }],
      [{ target: 'a', type: 'uses_pedagogy_of' }],
      'https://example.test/essay?a="b"&c=d',
    ), 'a b', false);
    expect(html).toContain('A &lt;Summit&gt; puts B &amp; Peak into practice.');
    expect(html).toContain('Before &lt;after&gt; &amp; &quot;now&quot;.');
    expect(html).toContain('data-open="essay&quot;x">An &quot;Essay&quot;</button>');
    expect(html).toContain('href="https://example.test/essay?a=&quot;b&quot;&amp;c=d"');
    expect(html).toContain('B &amp; Peak uses A &lt;Summit&gt;’s teaching.');
    expect(html.match(/Articulated in/g)).toHaveLength(1);
  });

  it.each([null, 'javascript:void(0)'])('opens an essay card when its outward link is %s', (url) => {
    const html = lineCardHtml(catalog(
      [{ target: 'b', type: 'companion_to', articulated_in: 'essay"x', note: ' ' }],
      [],
      url,
    ), 'a b', false);
    expect(html.match(/are companions/g)).toHaveLength(1);
    expect(html).toContain('data-open="essay&quot;x">An &quot;Essay&quot;</button>');
    expect(html).not.toContain('href=');
  });

  it('spaces a relation type that has no special card wording', () => {
    const html = lineCardHtml(catalog([{ target: 'b', type: 'responds_to' }]), 'a b', false);
    expect(html).toContain('A &lt;Summit&gt; responds to B &amp; Peak.');
  });

  it('names the range and both mountains of a ridge with no relationship', () => {
    const html = lineCardHtml(catalog(), 'a b', true);
    expect(html).toContain('>A ridge line</h2>');
    expect(html).toContain('Peaks &amp; &lt;Peers&gt;');
    expect(html).toContain('data-open="a"');
    expect(html).toContain('data-open="b"');
    expect(html).not.toContain('>Relationship</h3>');
  });

  it('keeps both range and relationship on a ridge where the catalog has both', () => {
    const html = lineCardHtml(catalog([{ target: 'b', type: 'descends_from' }]), 'a b', true);
    expect(html).toContain('Peaks &amp; &lt;Peers&gt;');
    expect(html).toContain('A &lt;Summit&gt; descends from B &amp; Peak.');
  });

  it('uses a range only for a ridge whose endpoints share it', () => {
    expect(lineCardHtml(catalog(), 'a b', false)).not.toContain('Peers');
    expect(lineCardHtml(catalog(), 'a c', true)).not.toContain('Peers');
  });

  it.each(['a', 'a b c', 'a a', 'a missing'])('omits a card for an invalid pair %s', (key) => {
    expect(lineCardHtml(catalog(), key, false)).toBe('');
  });
});
