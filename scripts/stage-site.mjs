#!/usr/bin/env node
/**
 * Gather exactly what is published (ho-08.66 Decision 4): copy the files named
 * here into an empty `_site/`, and nothing else. A host publishes what is in
 * the folder it is given, not what git tracks, so the folder is made from a
 * list and never by leaving things out.
 *
 *   node scripts/stage-site.mjs
 *
 * This is not a build. Every file is copied as it stands, and the files in
 * `src/` remain the ones that are served. tests/stage-site.test.js walks the
 * pages and their modules: it fails if they ask for a file that is not named
 * here, or if this names one they never ask for. `404.html` is the one page
 * nothing links to: the host serves it for an address the site does not hold,
 * and without it answers such an address with the front page.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Every published file, by its path from the root. @type {ReadonlyArray<string>} */
export const SITE_FILES = Object.freeze([
  // the two pages, the one for an address that holds nothing, and their styles
  'index.html',
  'about.html',
  '404.html',
  'styles.css',
  'explainer.css',
  // the catalog and the build record
  'works.json',
  'timeline.json',
  // pictures
  'sf-chop.png',
  'sf-chop-terra.png',
  'images/shared-link.jpg',
  // the modules
  ...[
    'archipelago', 'beacon-map', 'bridges', 'card', 'cartographer', 'cartouche-map', 'column', 'compass', 'contour-map', 'contours',
    'emergence', 'essay-worker', 'explainer', 'explainer-page', 'feature-map', 'field', 'filter', 'filters', 'full-view', 'gate', 'glass', 'glass-picture', 'hachure-map', 'held-clock', 'hydrology',
    'indexer', 'kept-drawing', 'kept-map', 'key-map', 'label-map', 'landed', 'line-card', 'main', 'map-hits', 'map-paper', 'notice', 'opening-player', 'opening-water', 'picture-queue', 'pin', 'plate', 'pointing',
    'playground', 'playground-worker', 'range-map', 'ranges', 'recede', 'recursive-landscape', 'recursive-landscape-page', 'register',
    'river-map', 'rose-map', 'seal', 'settlement-map', 'settlements', 'table', 'table-worker', 'turn', 'unfolding', 'water-map',
  ].map((name) => `src/${name}.js`),
]);

/** Every file under a folder, by its path from it. @param {string} folder @returns {string[]} */
export function filesUnder(folder) {
  return readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((path) => statSync(join(folder, path)).isFile()).map((path) => path.split('\\').join('/')).sort();
}

/**
 * Copy the published files from `root` into `out`, which must be empty or not
 * there yet: nothing is ever removed or overwritten here, so nothing left from
 * before can be published by mistake.
 * @param {string} root @param {string} out
 * @returns {string[]} what `out` now holds
 */
export function stageSite(root, out) {
  if (existsSync(out) && readdirSync(out).length > 0) {
    throw new Error(`${out} is not empty. Move it away or empty it, then run this again: what is published is only what this command puts there.`);
  }
  for (const path of SITE_FILES) {
    mkdirSync(dirname(join(out, path)), { recursive: true });
    copyFileSync(join(root, path), join(out, path));
  }
  return filesUnder(out);
}

/* v8 ignore start -- CLI entry guard: exercised by hand. What it calls is tested. */
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = resolve(ROOT, '_site');
  const staged = stageSite(ROOT, out);
  for (const path of staged) console.log(path);
  const bytes = staged.reduce((sum, path) => sum + statSync(join(out, path)).size, 0);
  console.log(`\n${staged.length} files, ${(bytes / 1e6).toFixed(1)} MB -> ${out}`);
}
/* v8 ignore stop */
