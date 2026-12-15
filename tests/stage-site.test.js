/**
 * What is published (ho-08.66 Decision 4): the two pages are walked from
 * their markup through their styles and modules, and every file they ask for,
 * and no other, is on the list that `scripts/stage-site.mjs` copies.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { filesUnder, SITE_FILES, stageSite } from '../scripts/stage-site.mjs';

const ROOT = process.cwd();
/** The address the site is published at: a shared link names its picture whole. */
const HOME = 'https://sageframe.net/';
/** Code with its comments taken out, so a type import in JSDoc is not taken for a request. @param {string} code */
const bare = (code) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
/** Is this an address of the site's own? @param {string} ref */
const own = (ref) => !/^([a-z]+:|\/\/|#|data:)/i.test(ref) && ref !== '';

/**
 * What a file asks for, by path from the root. A module's imports and its
 * worker are found from the module; a picture or a fetch, from the page. The
 * worker's fetch is found from the worker.
 * @param {string} path @returns {string[]}
 */
function asks(path) {
  const text = readFileSync(join(ROOT, path), 'utf8');
  /** @param {RegExp} re @param {string} code */
  const all = (re, code) => [...code.matchAll(re)].map((m) => m[1]).filter(own);
  if (path.endsWith('.html')) {
    const pictures = [...text.matchAll(/property="og:image" content="([^"]+)"/g)].map((m) => m[1]);
    for (const url of pictures) expect(url.startsWith(HOME), url).toBe(true);
    return [...all(/\s(?:src|href)="([^"]+)"/g, text).map((r) => posix.normalize(r.split(/[?#]/)[0])), ...pictures.map((url) => url.slice(HOME.length))];
  }
  if (path.endsWith('.css')) return all(/url\(['"]?([^'")]+)/g, text).map((r) => posix.join(posix.dirname(path), r));
  if (!path.endsWith('.js')) return [];
  const code = bare(text);
  const fromModule = [...all(/\bfrom '([^']+)'/g, code), ...all(/\bimport\(?\s*'([^']+)'/g, code), ...all(/new URL\('([^']+)', import\.meta\.url\)/g, code)];
  const fromPage = [...all(/'(\.{1,2}\/[^']+\.(?:json|png|jpg|svg))'/g, code)];
  return [...fromModule.map((r) => posix.join(posix.dirname(path), r)), ...fromPage.map((r) => (r.startsWith('../') ? posix.join(posix.dirname(path), r) : posix.normalize(r)))];
}

/** Every file the two pages reach. */
const reached = () => {
  const seen = new Set(['index.html', 'about.html']);
  for (const path of seen) for (const next of asks(path)) seen.add(next);
  return [...seen].sort();
};

describe('the list of published files', () => {
  it('is what the two pages ask for, whole and nothing more', () => {
    expect([...SITE_FILES].sort()).toEqual(reached());
    expect(new Set(SITE_FILES).size).toBe(SITE_FILES.length);
  });

  it('holds nothing of the workshop', () => {
    for (const path of SITE_FILES) expect(path).not.toMatch(/(^|\/)\.|^(ho-process|kamae|design|tests|scripts|metadata|node_modules)\/|cartography|README|\.md$|^images\/.*\.png$/);
  });
});

describe('how each page introduces itself', () => {
  it.each(['index.html', 'about.html'])('%s has a description, the seal for an icon, and a title, words and a picture for a shared link', (path) => {
    const html = readFileSync(join(ROOT, path), 'utf8');
    const content = (/** @type {string} */ name) => html.match(new RegExp(`<meta (?:name|property)="${name}" content="([^"]+)"`))?.[1];
    expect(content('description')).toBeTruthy();
    expect(content('og:description')).toBe(content('description'));
    expect(content('og:title')).toBe(html.match(/<title>([^<]+)<\/title>/)?.[1]);
    expect(content('og:image:alt')).toBeTruthy();
    expect(html).toContain('<link rel="icon" type="image/png" href="./sf-chop.png" />');
  });

  it('the words are the essay’s own', () => {
    const essay = readFileSync(join(ROOT, 'about.html'), 'utf8').replace(/<head>[\s\S]*<\/head>/, '').replace(/<[^>]+>/g, '');
    for (const words of ['A living cartography of thought and craft.', 'The garden has gates on every side.', 'This is a map of my work. It brings together software, writing, methods, instruments and ventures that have emerged from a long-running inquiry into learning, creation and craft.']) expect(essay).toContain(words);
  });
});

describe('staging', () => {
  /** @type {string} */
  let dir;
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'site-')); });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('copies each file as it stands into an empty folder, and no other', () => {
    const out = join(dir, '_site');
    expect(stageSite(ROOT, out)).toEqual([...SITE_FILES].sort());
    expect(filesUnder(out)).toEqual([...SITE_FILES].sort());
    for (const path of SITE_FILES) expect(readFileSync(join(out, path)).equals(readFileSync(join(ROOT, path))), path).toBe(true);
  });

  it('refuses a folder that holds anything already', () => {
    writeFileSync(join(dir, '.env'), 'left behind');
    expect(() => stageSite(ROOT, dir)).toThrow(/not empty/);
    expect(filesUnder(dir)).toEqual(['.env']);
  });
});
