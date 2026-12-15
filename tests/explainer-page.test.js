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

it('offers the revised essay sections in order and sends the preview to the playground', () => {
  expect(Array.from(page.matchAll(/<section aria-labelledby="([^"]+)">/g), match => match[1]))
    .toEqual(['what', 'geography', 'reading', 'procedure', 'craft', 'companions', 'recursive', 'play']);
  expect(page).toMatch(/<a href="playground.html"[^>]*><svg id="small-map"/);
});

it('places Guo’s credited figure immediately after the first Murakami paragraph', () => {
  expect(page).toMatch(/<p>In <em>Hard-Boiled Wonderland and the End of the World<\/em>, Haruki Murakami[^<]+<\/p>\s*<figure class="reference-map">/);
  expect(page).toMatch(/<figcaption>[^\n]+Beidi \(Betty\) Guo[^\n]+https:\/\/www\.guobetty\.com\/end-of-the-world/);
});
