/**
 * The chips' colour against what they stand on (ho-08.64 Decision 6), and the
 * one value the turn takes (Decision 10); the pointer's rules on a turning
 * sheet (ho-08.65 Decision 1); the turn to About the Garden and back (ho-08.66). All read from styles.css itself.
 */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { packChips, wrapRows } from '../src/filters.js';

const css = readFileSync('styles.css', 'utf8');
/** A custom property's value. @param {string} name */
const value = (name) => /** @type {string} */ (css.match(new RegExp(`${name}: ([^;]+);`))?.[1]);

/** WCAG relative luminance of a #rrggbb. @param {string} hex */
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** @param {string} a @param {string} b */
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

it('a chip is the link colour, and reads at 4.5:1 or better at rest, hovered and pressed', () => {
  const chip = css.slice(css.indexOf('\n.chip {'), css.indexOf('.chip:focus-visible'));
  expect(value('--link')).toBe('#8a4f32');
  expect(chip).toContain('color: var(--link);');
  expect(chip).toContain('background: var(--link);');
  expect(chip).toContain('color: var(--link-hover);');
  for (const colour of ['--link', '--link-hover']) {
    expect(contrast(value(colour), value('--sheet-paper'))).toBeGreaterThanOrEqual(4.5);
  }
});

it('every turn takes one named time', () => {
  expect(value('--turn')).toMatch(/^900ms/);
  expect(css.match(/transition: transform var\(--turn\)/g)).toHaveLength(1);
});

it('a turn is half round at half its time', () => {
  // A cubic Bézier easing is symmetrical when its two handles mirror each other.
  const [x1, y1, x2, y2] = /** @type {string[]} */ (value('--turn-ease').match(/[\d.]+/g)).map(Number);
  expect(x1 + x2).toBeCloseTo(1);
  expect(y1 + y2).toBeCloseTo(1);
  expect(css.match(/transition: transform var\(--turn\) var\(--turn-ease\)/g)).toHaveLength(1);
});

it('the frame that turns ignores the pointer and its faces answer it', () => {
  /** A rule's declarations, where the selector stands alone at the line's start. @param {string} selector */
  const rule = (selector) => css.match(new RegExp(`^\\${selector} \\{([^}]*)\\}`, 'm'))?.[1] ?? '';
  expect(rule('.turn-inner')).toContain('pointer-events: none;');
  expect(rule('.face')).toContain('pointer-events: auto;');
  // Elevation numbers pass a press to the slope. Old hit areas never answer.
  expect(css).toMatch(/#plate-pin,\s*#plate-elevations,\s*#plate-veil,\s*#map-before,\s*#map-before \* \{\s*pointer-events: none;/);
  const rules = [...css.matchAll(/([^{}]+)\{[^{}]*pointer-events:[^{}]*\}/g)];
  expect(rules.filter(([, selector]) => /\.(?:turn-inner|face)\b/.test(selector))).toHaveLength(2);
});

it('the way to About the Garden is the turn to Cartography, and only where motion is welcome', () => {
  // Asked for in each page's own head: Chrome drops the transition if it has to wait for a stylesheet to learn of it.
  for (const page of ['index.html', 'about.html']) {
    const html = readFileSync(page, 'utf8');
    expect(html).toContain('<style>@media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }</style>');
    expect(html.indexOf('@view-transition')).toBeLessThan(html.indexOf('rel="stylesheet"'));
  }
  expect(css).not.toContain('@view-transition');
  // One half turn each way, on the turn's own time and easing, with the back hidden.
  for (const way of ['away', 'in']) expect(css).toContain(`  backface-visibility: hidden;\n  animation: garden-turn-${way} var(--turn) var(--turn-ease) both;`);
  expect(css).not.toMatch(/garden-fade|--page-fade/);
  // The perspectives are the sheets' own.
  expect(css.match(/perspective: \d+px/g)).toEqual(['perspective: 1800px', 'perspective: 3000px']);
  expect(css.match(/--eye: \d+px/g)).toEqual(['--eye: 3000px', '--eye: 1800px']);
});

it('each thing that turns has a name of its own, and the essay turns by its window and not its length', () => {
  for (const [selector, name] of [['\\.masthead-row', 'garden-header'], ['\\.map-turn', 'garden-map'], ['\\.turn:not\\(\\.map-turn\\)', 'garden-column']]) {
    expect(css).toMatch(new RegExp(`^${selector} \\{\\s*view-transition-name: ${name};`, 'm'));
  }
  expect(readFileSync('explainer.css', 'utf8')).toContain('html:root { view-transition-name: garden-essay; }');
  expect(css).toMatch(/:root \{\s*view-transition-name: garden-page;/);
});

it('nothing that turns the sheets reaches into every element of a map', () => {
  // Either would have Safari work through some 17,000 elements before the turn's first frame (ho-08.65 Decision 2).
  const main = readFileSync('src/main.js', 'utf8');
  expect(main).not.toMatch(/(mapSheetEl|tableSheetEl)\.inert/);
  expect(readFileSync('index.html', 'utf8')).not.toMatch(/id="(map|table)-sheet"[^>]*\sinert/);
  expect(css).not.toMatch(/#(table-)?map\[[^\]]*\]\s+\*/);
});

/** The chips as the browser measured them on 15 December 2026, in vocabulary order, and the width the two groups share. */
const MEASURED = [
  { w: 1100, room: 565.75, gap: 5.25, types: [94.17, 63.22, 91.31, 118.09, 66.2, 82.19, 66.92, 41.09, 77.92], themes: [63.17, 83.44, 46.11, 89.77, 53.28, 177.16, 88.89, 75.19, 96.36, 68.7] },
  { w: 1280, room: 670.00, gap: 6.00, types: [107.38, 71.98, 104.11, 134.73, 75.39, 93.67, 76.23, 46.69, 88.8], themes: [71.94, 95.11, 52.42, 102.33, 60.62, 202.25, 101.33, 85.67, 109.88, 78.25] },
  { w: 1440, room: 754.25, gap: 6.75, types: [120.5, 80.7, 116.84, 151.27, 84.55, 105.11, 85.48, 52.27, 99.62], themes: [80.66, 106.72, 58.72, 114.84, 67.94, 227.22, 113.72, 96.09, 123.33, 87.77] },
  { w: 1920, room: 1234.25, gap: 6.75, types: [120.5, 80.7, 116.84, 151.27, 84.55, 105.11, 85.48, 52.27, 99.62], themes: [80.66, 106.72, 58.72, 114.84, 67.94, 227.22, 113.72, 96.09, 123.33, 87.77] },
];

it('neither Type nor Theme takes more than three rows on a desktop (ho-08.66)', () => {
  const types = Number(css.match(/^\.filter-group \{\s*flex: (\d+);/m)?.[1]);
  const themes = Number(css.match(/^\.filter-group\[data-group='themes'\] \{\s*flex-grow: (\d+);/m)?.[1]);
  for (const m of MEASURED) {
    for (const [widths, share] of /** @type {[number[], number][]} */ ([[m.types, types], [m.themes, themes]])) {
      const room = (m.room * share) / (types + themes);
      expect(wrapRows(packChips(widths, room, m.gap), widths, room, m.gap).length, `at ${m.w} px`).toBeLessThanOrEqual(3);
    }
  }
});

it('a link on a card is never the part that gives way (ho-08.66)', () => {
  const link = css.match(/^\.card-link \{([^}]*)\}/m)?.[1] ?? '';
  expect(link).toContain('min-width: min-content;');
  expect(link).not.toMatch(/overflow|ellipsis|nowrap/);
  const goes = css.match(/^\.card-links \.row-type \{([^}]*)\}/m)?.[1] ?? '';
  expect(goes).toContain('flex: 0 1000 auto;');
  expect(goes).toContain('min-width: 4.5rem;');
  expect(goes).toContain('text-overflow: ellipsis;');
});

it('the count’s line lies over the Theme heading’s row, so what is in it can be pressed', () => {
  const line = css.match(/^\.filter-line \{([^}]*)\}/m)?.[1] ?? '';
  expect(line).toContain('position: absolute;');
  expect(line).toContain('z-index: 1;');
});

it('the masthead’s last line ends where the rule above it does (ho-08.66)', () => {
  const line = css.match(/^\.masthead-english \{([^}]*)\}/m)?.[1] ?? '';
  expect(line).toContain('text-align: right;');
  expect(line).toContain('margin-right: -0.018em;');
});

it('beside the column the chips keep the room of three rows, measured as a chip is (ho-09)', () => {
  const chip = css.match(/^\.chip \{([^}]*)\}/m)?.[1] ?? '';
  const rem = (/** @type {string} */ v) => Number(v.replace('rem', ''));
  const size = rem(chip.match(/font-size: ([\d.]+rem);/)?.[1] ?? '');
  const line = Number(chip.match(/line-height: ([\d.]+);/)?.[1]);
  const pad = (chip.match(/padding: ([^;]+);/)?.[1] ?? '').split(' ').map(rem);
  const border = Number(chip.match(/border: (\d+)px solid/)?.[1]);
  // The reserved row is the chip's type on its line, its padding above and below, and its border twice.
  expect(value('--chip-row')).toBe(`calc(${size}rem * ${line} + ${pad[0] + pad[2]}rem + ${2 * border}px)`);
  const wide = css.slice(css.indexOf('@media (min-width: 1100px)'));
  expect(wide).toMatch(/\.filter-group \.chips \{\s*min-height: calc\(3 \* var\(--chip-row\) \+ 2 \* var\(--chip-gap\)\);\s*align-content: flex-start;/);
  expect(css).toMatch(/^\.chips \{[^}]*gap: var\(--chip-gap\);/m);
});

it('the doors’ name stands at the start of their row, and on a phone on a line above them (ho-09)', () => {
  expect(css).toMatch(/^\.door-label \{\s*align-self: center;\s*margin-right: 0\.25rem;\s*\}/m);
  const phone = css.slice(css.indexOf('@media (max-width: 680px)'));
  expect(phone).toMatch(/\.door-label \{\s*flex-basis: 100%;\s*margin: 0;\s*\}/);
});
