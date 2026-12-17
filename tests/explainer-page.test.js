import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const front = readFileSync('index.html', 'utf8');
const page = readFileSync('about.html', 'utf8');
const nothing = readFileSync('404.html', 'utf8');
/** The header, with the mark of the page it stands on taken out. @param {string} html */
const header = html => html.match(/<header\b[^>]*>[\s\S]*?<\/header>/)?.[0].replace(' aria-current="page"', '');

it('carries one header on every page: the seal’s link home, and the garden’s three places beneath the tagline', () => {
  const shared = header(front);
  expect(shared).toMatch(/<a class="home" href="index\.html" aria-label="Sageframe Labs, to the front page">\s*<img class="seal"[^>]*alt=""[^>]*>\s*<span class="labs">Sageframe Labs<\/span>\s*<\/a>/);
  expect(shared).toMatch(/The garden has gates on every side\.[\s\S]*<a class="chip" href="index\.html">Garden<\/a>\s*<a class="chip" href="about\.html">About<\/a>\s*<a class="chip" href="index\.html\?table">Cartography<\/a>/);
  expect(header(page)).toBe(shared);
});

it('the page for an address that holds nothing carries that header too, its paths written from the root', () => {
  /** Each of the header's own paths, written from the root as that page must write them. @param {string | undefined} html */
  const absolute = html => html?.replace(/\b(href|src)="(?:\.\/)?/g, '$1="/');
  expect(header(nothing)).toBe(absolute(header(front)));
  expect(nothing).not.toContain('aria-current');
});

it('lights About on its own page; the front page lights its own two as it runs', () => {
  expect(page).toContain('<a class="chip" href="about.html" aria-current="page">');
  expect(front).not.toContain('aria-current');
  expect(page).toContain('<title>About the Garden ·');
  expect(page).toContain('<h3 id="what">About the Garden</h3>');
});

it('keeps no word of the old pages', () => {
  for (const gone of ['what-is-this.html', 'playground.html', 'playground.css', 'src/playground-page.js']) expect(existsSync(gone), gone).toBe(false);
  // src/playground.js is the instrument's own module, which the front page runs.
  for (const html of [front, page]) expect(html.replace('href="./src/playground.js"', '')).not.toMatch(/what-is-this|playground|What is this|Play with the map/);
});

it('offers the revised essay sections in order and opens the Table from its own section', () => {
  expect(Array.from(page.matchAll(/<section aria-labelledby="([^"]+)">/g), match => match[1]))
    .toEqual(['what', 'geography', 'reading', 'procedure', 'craft', 'companions', 'recursive', 'play']);
  expect(page).toContain('<a href="index.html?table">Move the dials</a>');
  expect(page).toMatch(/<a href="index\.html\?table"[^>]*><svg id="small-map"/);
});

it('places Guo’s credited figure immediately after the first Murakami paragraph', () => {
  expect(page).toMatch(/<p>In <em>Hard-Boiled Wonderland and the End of the World<\/em>, Haruki Murakami[^<]+<\/p>\s*<figure class="reference-map">/);
  expect(page).toMatch(/<figcaption>[^\n]+Beidi Guo[^\n]+https:\/\/www\.guobetty\.com\/end-of-the-world[^\n]+https:\/\/linktr\.ee\/beidi/);
});

it('the title block takes the whole measure, as the sections do, however little is in it', () => {
  const css = readFileSync('explainer.css', 'utf8');
  expect(css).toContain('.explainer-title, .explainer section { width: 100%; max-width: 65ch; margin-inline: auto; }');
});

it('composes no map on the page’s own thread, where it would hold every click (ho-08.67)', () => {
  const entry = readFileSync('src/explainer-page.js', 'utf8');
  expect(entry).not.toMatch(/composePlate|plate\.js/);
  expect(entry).toContain("new Worker(new URL('./essay-worker.js', import.meta.url), { type: 'module' })");
});
