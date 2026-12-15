/**
 * The chips' colour against what they stand on (ho-08.64 Decision 6), and the
 * one value the turn takes (Decision 10); the pointer's rules on a turning
 * sheet (ho-08.65 Decision 1). All read from styles.css itself.
 */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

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
  expect(css.match(/var\(--turn\)/g)).toHaveLength(1);
});

it('a turn is half round at half its time', () => {
  // A cubic Bézier easing is symmetrical when its two handles mirror each other.
  const [x1, y1, x2, y2] = /** @type {string[]} */ (value('--turn-ease').match(/[\d.]+/g)).map(Number);
  expect(x1 + x2).toBeCloseTo(1);
  expect(y1 + y2).toBeCloseTo(1);
  expect(css.match(/var\(--turn-ease\)/g)).toHaveLength(1);
});

it('the frame that turns ignores the pointer and its faces answer it', () => {
  /** A rule's declarations, where the selector stands alone at the line's start. @param {string} selector */
  const rule = (selector) => css.match(new RegExp(`^\\${selector} \\{([^}]*)\\}`, 'm'))?.[1] ?? '';
  expect(rule('.turn-inner')).toContain('pointer-events: none;');
  expect(rule('.face')).toContain('pointer-events: auto;');
  // Nothing else sets them, so no later rule can turn a face dead again.
  expect(css.match(/pointer-events:/g)).toHaveLength(2);
});
