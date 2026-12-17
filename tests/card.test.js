/**
 * The work card (ho-08.58 Decision 2): what it shows, in order, and nothing
 * the catalog does not hold.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { RULED_SUMMITS, createIndexer, isPiece } from '../src/indexer.js';
import {
  CARD_HEADING, ZOOM_LABEL, longDate, publishedText, destination, statusText, cardBarHtml, turnsBack, titleHtml, kindHtml,
  descriptionHtml, linksHtml, rangeHtml, relatedHtml, themesHtml, cardHtml,
} from '../src/card.js';
import { sideChipsHtml } from '../src/column.js';

const idx = createIndexer(JSON.parse(readFileSync(new URL('../works.json', import.meta.url), 'utf8')));
const EMPTY = { themes: [], media: [], status: [] };
/** @param {string} id */
const get = (id) => {
  const w = idx.getWork(id);
  if (!w) throw new Error(`no work ${id}`);
  return w;
};
const OPTS = { onMap: true, zoomed: false, state: EMPTY };

describe('dates, destinations and status', () => {
  it('reads a catalog date in words', () => {
    expect(longDate('2026-12-11')).toBe('11 December 2026');
    expect(longDate('2026-01-02')).toBe('2 January 2026');
    expect(longDate('2026-13-02')).toBe('2026-13-02');
    expect(longDate('sometime')).toBe('sometime');
  });

  it('shows a GitHub link by its repository and any other by host and path', () => {
    expect(destination('https://github.com/sageframe-no-kaji/shodo')).toBe('sageframe-no-kaji/shodo');
    expect(destination('https://github.com/')).toBe('github.com');
    expect(destination('https://shodo.sageframe.net')).toBe('shodo.sageframe.net');
    expect(destination('https://www.atmarcus.net/ho/')).toBe('atmarcus.net/ho');
    expect(destination('not a url')).toBe('not a url');
  });

  it("reads the status bucket's label, else the raw status", () => {
    expect(statusText(idx, get('shodo'))).toBe('In development');
    expect(statusText(idx, /** @type {any} */ ({ status: 'near-publication' }))).toBe('near publication');
    expect(statusText(createIndexer(/** @type {any} */ ({ works: [], doors: [] })), /** @type {any} */ ({ status: 'live', status_bucket: 'seed' }))).toBe('live');
  });
});

describe("Shodō's card, as on the board", () => {
  const html = cardHtml(idx, get('shodo'), OPTS);

  it('reads in the order Decision 2 gives', () => {
    const marks = [
      '>Door<', '>Search<', ZOOM_LABEL, `id="${CARD_HEADING}"`, '書道', 'The Way of Writing', 'A map to the library of your AI universe.',
      'Instrument'.toLowerCase(), 'In development', 'Human/AI Collaboration', 'A search-and-visualization engine', '>More<',
      'Where it goes', 'Live demo', 'shodo.sageframe.net',
      'Related', 'Sutra', 'paired with', 'Thinking Outside the Skull', 'the essay that argues for it',
      'Themes', 'human/AI collaboration', 'knowledge', 'sovereignty', 'Updated 14 December 2026',
    ];
    let at = -1;
    for (const m of marks) {
      const next = html.indexOf(m, at + 1);
      expect(next, m).toBeGreaterThan(at);
      at = next;
    }
  });

  it('a work with no link a visitor can open has no "Where it goes" (ho-08.66)', () => {
    expect(get('sutra').deployment.filter((/** @type {any} */ d) => d.url)).toEqual([]);
    expect(cardHtml(idx, get('sutra'), OPTS)).not.toContain('Where it goes');
  });

  it('a writing shows its publisher’s host alone beside its link, another work the whole address', () => {
    expect(cardHtml(idx, get('everybody-is-lying'), OPTS)).toMatch(/>Read on Medium<\/a><span class="leader" aria-hidden="true"><\/span><span class="row-type">medium\.com<\/span>/);
    expect(cardHtml(idx, get('three-hours'), OPTS)).toContain('<span class="row-type">sageframe.substack.com</span>');
    expect(cardHtml(idx, get('destructive-interference'), OPTS)).toContain('<span class="row-type">interference.sageframe.net/destructive-interference</span>');
  });

  it('a writing with no address says where it was published, as text and not as a link', () => {
    const html = cardHtml(idx, get('thresholds-journal-of-visual-culture-vol-26-2002'), OPTS);
    expect(html).toContain('Where it goes');
    expect(html).toContain('<span class="row-name-text">Published in Thresholds Journal</span>');
    expect(html).not.toContain('class="card-link"');
    expect(publishedText('LinkedIn')).toBe('Published on LinkedIn');
    expect(publishedText('atmarcus.net')).toBe('Published on atmarcus.net');
    expect(publishedText('Eureka College')).toBe('Eureka College');
  });

  it('has no "Part of": Shodō has no range', () => {
    expect(html).not.toContain('Part of');
  });

  it('opens its related works as cards', () => {
    expect(html).toContain('<button type="button" class="row-name" data-open="sutra">Sutra</button>');
    expect(html).toContain('data-open="thinking-outside-the-skull"');
  });

  it('holds the long description, hidden, behind "More"', () => {
    expect(html).toContain('aria-controls="card-long">More</button>');
    expect(html).toContain('<div class="card-long" id="card-long" hidden><p>Borges');
  });

  it('presses the theme chips the filters press', () => {
    const on = cardHtml(idx, get('shodo'), { ...OPTS, state: { ...EMPTY, themes: ['knowledge'] } });
    expect(on).toContain('aria-pressed="true" data-category="themes" data-value="knowledge"');
    expect(on).toContain('aria-pressed="false" data-category="themes" data-value="sovereignty"');
  });
});

describe('the bar', () => {
  it('offers the zoom for a work on the map, notes it while zoomed, and has none off the map', () => {
    expect(cardBarHtml({ onMap: true, zoomed: false })).toContain(`data-action="zoom">${ZOOM_LABEL}</button>`);
    expect(cardBarHtml({ onMap: true, zoomed: true })).toContain('Shown on the map at 2×');
    expect(cardBarHtml({ onMap: true, zoomed: true })).not.toContain('data-action="zoom"');
    const off = cardBarHtml({ onMap: false, zoomed: false });
    expect(off).not.toContain('zoom');
    expect(off).toBe(sideChipsHtml(null));
  });

  it('carries the two chips, none pressed, and no arrow (ho-08.64 Decision 7)', () => {
    const html = cardHtml(idx, get('keisaku'), OPTS);
    expect(html).toContain(sideChipsHtml(null));
    expect(html).not.toContain('←');
    expect(html).not.toContain('data-action="close"');
  });
});

describe('a press on a card (ho-08.64 Decision 9)', () => {
  /** An element inside, or not inside, a control. @param {string | null} control */
  const inside = (control) => ({ closest: (/** @type {string} */ selector) => (control && selector.split(', ').includes(control) ? {} : null) });

  it('turns it back on a blank part or on plain text', () => {
    expect(turnsBack(inside(null), false)).toBe(true);
  });

  it('does not on a link or a button, nor where text was or is selected', () => {
    for (const control of ['a', 'button', 'input', 'summary']) expect(turnsBack(inside(control), false), control).toBe(false);
    expect(turnsBack(inside(null), true)).toBe(false);
  });
});

describe('a part the catalog holds nothing for is left out', () => {
  /** @type {any} */
  const bare = {
    id: 'bare', name: 'Bare <b>', native_script: null, native_translation: null, hero: null, door: 'nowhere', themes: [],
    status: 'seed', deployment: [{ label: 'x', url: null }], relationships: [], short_description: '', substantive_description: [' '],
    media: ['software'], last_updated: '2026-12-01',
  };
  const small = createIndexer(/** @type {any} */ ({ works: [bare], doors: [] }));

  it('no Japanese name, hero, door, description, links, range, relations or themes', () => {
    const html = cardHtml(small, bare, { onMap: false, zoomed: false, state: EMPTY });
    expect(titleHtml(bare)).toBe(`<div class="card-title"><h2 class="card-name" id="${CARD_HEADING}" tabindex="-1">Bare &lt;b&gt;</h2></div>`);
    expect(html).not.toContain('card-hero');
    expect(html).not.toContain('card-door');
    expect(descriptionHtml(bare)).toBe('');
    expect(linksHtml(small, bare)).toBe('');
    expect(rangeHtml(small, bare)).toBe('');
    expect(relatedHtml(small, bare)).toBe('');
    expect(themesHtml(small, bare, EMPTY)).toBe('');
    expect(kindHtml(small, bare)).toBe('<div class="card-kind smallcaps"><span class="card-kind-text">software<span class="card-dot" aria-hidden="true"> · </span>seed</span></div>');
    expect(html).toContain('Updated 1 December 2026');
  });

  it('a long description with no short one still has its "More"', () => {
    const html = descriptionHtml({ ...bare, substantive_description: ['Long.'] });
    expect(html).toBe('<p class="card-short"> <button type="button" class="link card-more" data-action="more" aria-expanded="false" aria-controls="card-long">More</button></p><div class="card-long" id="card-long" hidden><p>Long.</p></div>');
  });

  it('a theme with no label in the catalog is shown by its id', () => {
    expect(themesHtml(small, { ...bare, themes: ['craft'] }, { ...EMPTY, themes: ['craft'] })).toContain('aria-pressed="true" data-category="themes" data-value="craft">craft</button>');
  });

  it('a short description with no long one has no "More"', () => {
    expect(descriptionHtml({ ...bare, short_description: 'Short.', substantive_description: undefined })).toBe('<p class="card-short">Short.</p>');
  });

  it('a work with no outside link shows no "Where it goes", but a writing that says where it was published', () => {
    for (const w of idx.works()) {
      const html = cardHtml(idx, w, OPTS);
      expect(html.includes('Where it goes'), w.id).toBe(idx.links(w.id).length > 0 || (isPiece(w) && w.outlet != null));
    }
  });
});

describe('Part of', () => {
  it("a Sageframe tool's card names its range and turns to Sageframe's card", () => {
    const html = rangeHtml(idx, get('keisaku'));
    expect(html).toContain('Part of');
    expect(html).toContain('<button type="button" class="row-name" data-open="sageframe">Sageframe</button>');
    expect(html).toContain('<span class="row-type">range</span>');
  });

  it('a range named otherwise than its named summit names the summit too', () => {
    const html = rangeHtml(idx, get('hitoiki'));
    expect(html).toContain('data-open="palana">Kṣetra-Ops</button>');
    expect(html).toContain('<span class="row-type">range around Pālana</span>');
  });

  it("the summit's own card names the range and says it is its summit", () => {
    for (const id of ['sageframe', 'star-actually']) {
      const html = rangeHtml(idx, get(id));
      expect(html).toContain('this is its summit');
      expect(html).not.toContain('data-open');
    }
  });

  it('a range of peers is named in plain words, and no member is called its summit (review F02)', () => {
    for (const id of ['blueprint-for-creativity', 'atmarcus-net', 'edelmore-diary', 'edelmore-reader']) {
      const html = rangeHtml(idx, get(id));
      expect(html, id).toContain('<span class="row-name-text">');
      expect(html, id).toContain('<span class="row-type">range</span>');
      expect(html, id).not.toContain('summit');
      expect(html, id).not.toContain('data-open');
    }
  });

  it("every Constructive Interference member's card reaches the Interference site (review F01)", () => {
    const members = idx.familyMembers('constructive-interference');
    expect(members.length).toBeGreaterThan(0);
    for (const w of members) {
      const html = cardHtml(idx, w, OPTS);
      expect(html, w.id).toContain('<a class="card-link" href="https://interference.sageframe.net">interference.sageframe.net</a>');
      expect(rangeHtml(idx, w), w.id).not.toContain('summit');
    }
  });

  it('no card calls a work the summit unless the catalog or a ruling names it', () => {
    for (const w of idx.works()) {
      if (!cardHtml(idx, w, OPTS).includes('this is its summit')) continue;
      const family = idx.getFamily(/** @type {string} */ (w.family));
      expect(family?.peak_id === w.id || (family && RULED_SUMMITS[family.id] === w.id), w.id).toBe(true);
    }
  });
});

describe('every card', () => {
  it('renders for every work in the catalog, its related works all in the catalog', () => {
    for (const w of idx.works()) {
      const html = cardHtml(idx, w, OPTS);
      expect(html).toContain(`id="${CARD_HEADING}"`);
      for (const m of html.matchAll(/data-open="([^"]+)"/g)) expect(idx.getWork(m[1]), m[1]).toBeTruthy();
    }
  });
});

describe('a publication typed writing (ho-09)', () => {
  it('shows its types, and its link keeps the catalog’s words and its whole address', () => {
    const medium = cardHtml(idx, get('medium-outlet'), OPTS);
    expect(medium).toContain('<span class="card-kind-text">writing<');
    expect(medium).toContain('<a class="card-link" href="https://medium.com/@sageframe">Medium</a><span class="leader" aria-hidden="true"></span><span class="row-type">medium.com/@sageframe</span>');
    const substack = cardHtml(idx, get('constructive-interference'), OPTS);
    expect(substack).toContain('<span class="card-kind-text">instrument, writing<');
    expect(substack).toContain('>Substack — Constructive Interference</a>');
    expect(substack).not.toContain('Read on');
  });
});
