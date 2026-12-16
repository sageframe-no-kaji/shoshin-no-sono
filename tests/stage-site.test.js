/**
 * What is published (ho-08.66 Decision 4): the pages are walked from their
 * markup through their styles and modules, and every file they ask for, and no
 * other, is on the list that `scripts/stage-site.mjs` copies.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { filesUnder, SITE_FILES, stageSite } from '../scripts/stage-site.mjs';

const ROOT = process.cwd();
/** The address the site is published at: a shared link names its picture whole. */
const HOME = 'https://sageframe.net/';
/** The page a visitor arrives at. Every other page must be reached from it by a link. */
const ARRIVAL = 'index.html';
/** The one page nothing links to: the host itself serves it, for an address the site does not hold. */
const UNLINKED = '404.html';
/** Code with its comments taken out, so a type import in JSDoc is not taken for a request. @param {string} code */
const bare = (code) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
/** A page's reference as a path from the root, where `/` is the page a visitor arrives at. @param {string} ref */
const fromRoot = (ref) => posix.normalize(ref).replace(/^\//, '') || ARRIVAL;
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
    return [...all(/\s(?:src|href)="([^"]+)"/g, text).map((r) => fromRoot(r.split(/[?#]/)[0])), ...pictures.map((url) => url.slice(HOME.length))];
  }
  if (path.endsWith('.css')) return all(/url\(['"]?([^'")]+)/g, text).map((r) => posix.join(posix.dirname(path), r));
  if (!path.endsWith('.js')) return [];
  const code = bare(text);
  const fromModule = [...all(/\bfrom '([^']+)'/g, code), ...all(/\bimport\(?\s*'([^']+)'/g, code), ...all(/new URL\('([^']+)', import\.meta\.url\)/g, code)];
  const fromPage = [...all(/'(\.{1,2}\/[^']+\.(?:json|png|jpg|svg))'/g, code)];
  return [...fromModule.map((r) => posix.join(posix.dirname(path), r)), ...fromPage.map((r) => (r.startsWith('../') ? posix.join(posix.dirname(path), r) : posix.normalize(r)))];
}

/** Every file reached from some pages, themselves among them. @param {string[]} from */
const reached = (from) => {
  const seen = new Set(from);
  for (const path of seen) for (const next of asks(path)) seen.add(next);
  return [...seen].sort();
};

describe('the list of published files', () => {
  it('is what the pages ask for, whole and nothing more', () => {
    expect([...SITE_FILES].sort()).toEqual(reached([ARRIVAL, UNLINKED]));
    expect(new Set(SITE_FILES).size).toBe(SITE_FILES.length);
  });

  it('one page alone is reached by no link, and it asks for nothing the others do not', () => {
    const linked = reached([ARRIVAL]);
    expect(linked).not.toContain(UNLINKED);
    expect(reached([ARRIVAL, UNLINKED]).filter((path) => !linked.includes(path))).toEqual([UNLINKED]);
  });

  it('that page stands at any depth: no script, and every path of its own absolute', () => {
    const html = readFileSync(join(ROOT, UNLINKED), 'utf8');
    expect(html).not.toContain('<script');
    const refs = [...html.matchAll(/\s(?:src|href)="([^"]+)"/g)].map((m) => m[1]).filter(own);
    expect(refs.length).toBeGreaterThan(5);
    for (const ref of refs) expect(ref).toMatch(/^\//);
    expect(html).toContain('There is nothing at this address.');
    expect(html).toContain('<a href="/">Go to the garden</a>');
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

it('the front page asks at once for every module it runs, and for no other (ho-08.67)', () => {
  const asked = [...readFileSync(join(ROOT, ARRIVAL), 'utf8').matchAll(/rel="modulepreload" href="\.\/([^"]+)"/g)].map((m) => m[1]);
  const run = new Set(['src/main.js']);
  for (const path of run) {
    for (const [, next] of readFileSync(join(ROOT, path), 'utf8').matchAll(/^(?:import|export)[\s\S]*?from '\.\/([\w-]+\.js)'/gm)) run.add(`src/${next}`);
  }
  run.delete('src/main.js'); // the page's own script
  expect(asked.sort()).toEqual([...run].sort());
});
