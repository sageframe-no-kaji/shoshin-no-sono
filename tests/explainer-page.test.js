import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const front = readFileSync('index.html', 'utf8');
const page = readFileSync('what-is-this.html', 'utf8');
/** @param {string} html */
const header = html => html.match(/<header\b[^>]*>[\s\S]*?<\/header>/)?.[0];

it('keeps the two ways into the garden beneath the tagline on both pages', () => {
  const shared = header(front);
  expect(shared).toMatch(/The garden has gates on every side\.[\s\S]*href="what-is-this.html">What is this\?<\/a>[\s\S]*href="playground.html">Play with the map<\/a>/);
  expect(header(page)).toBe(shared);
});

// Ho-08.62 supplies the third page from its own branch.
it.skipIf(!existsSync('playground.html'))('keeps the playground header identical too', () => {
  expect(header(readFileSync('playground.html', 'utf8'))).toBe(header(front));
});

it('offers the six sections in order and sends the preview to the playground', () => {
  expect(Array.from(page.matchAll(/<section aria-labelledby="([^"]+)">/g), match => match[1]))
    .toEqual(['what', 'reading', 'procedure', 'build', 'companions', 'play']);
  expect(page).toMatch(/<a href="playground.html"[^>]*><svg id="small-map"/);
});
