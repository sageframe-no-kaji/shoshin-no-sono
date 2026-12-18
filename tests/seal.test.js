/**
 * The seal (ho-09.1): its words, the strokes traced over the brush original
 * and which of them make each rune, the side's markup, and where the two
 * seals stand on the map.
 */
import { describe, expect, it } from 'vitest';
import {
  RUNE_STROKES, SEAL_HEADING, SEAL_LABEL, SEAL_STROKES, SEAL_TEXT, VEIL_WIDTH,
  runeFigureSvg, runeHtml, sealDrawingSvg, sealSideHtml, sealSpots, spotBox, strokePath, veilSvg,
} from '../src/seal.js';
import { cartoucheLayerSvg, roseLayerSvg } from '../src/plate.js';
import { LANDED_TUNERS } from '../src/landed.js';

/** Every string the side says. */
const allWords = () => [
  SEAL_TEXT.heading, SEAL_TEXT.intro, SEAL_TEXT.closing, SEAL_TEXT.shoshin.native, SEAL_TEXT.shoshin.roman, SEAL_TEXT.shoshin.gloss,
  ...SEAL_TEXT.runes.flatMap((r) => [r.name, r.sound, r.sense, r.reading]),
];

describe('the words', () => {
  it('name the four runes in the order the side gives them', () => {
    expect(SEAL_TEXT.runes.map((r) => `${r.char} ${r.name} ${r.sound}`)).toEqual(['ᛏ Tiwaz t', 'ᚾ Nauthiz n', 'ᚲ Kenaz k', 'ᛋ Sowilo s']);
    expect(SEAL_TEXT.heading).toBe('A bind rune');
    expect(SEAL_TEXT.shoshin.native).toBe('初心');
  });

  it('use typographic apostrophes only', () => {
    for (const words of allWords()) expect(words).not.toMatch(/['"]/);
    expect(SEAL_TEXT.closing).toBe('I didn’t choose these four, but they are the four I would have chosen.');
    expect(SEAL_TEXT.runes[0].reading).toContain('the wolf’s mouth');
  });
});

describe('the strokes', () => {
  it('every stroke belongs to some rune, and every rune names strokes the mark has', () => {
    const used = new Set(Object.values(RUNE_STROKES).flat());
    expect([...used].sort()).toEqual(Object.keys(SEAL_STROKES).sort());
    for (const rune of SEAL_TEXT.runes) expect(RUNE_STROKES[rune.id].length).toBeGreaterThan(1);
  });

  it('Tiwaz and Nauthiz stand on the stem; Kenaz is the angle Sowilo begins with', () => {
    expect(RUNE_STROKES.tiwaz).toContain('stem');
    expect(RUNE_STROKES.nauthiz).toContain('stem');
    expect(RUNE_STROKES.sowilo.slice(0, 2)).toEqual(RUNE_STROKES.kenaz);
    expect(RUNE_STROKES.kenaz).not.toContain('stem');
  });

  it('carries a stroke on past both its ends when asked', () => {
    expect(strokePath('stem')).toBe('M124.5 50L124.5 197');
    expect(strokePath('stem', 9)).toBe('M124.5 41L124.5 206');
  });

  it("veils every stroke but the rune's own, and keeps its own lit where they cross", () => {
    const { mask, veil } = veilSvg('kenaz');
    const white = /stroke="white"/.test(mask) ? mask.split('stroke="white"')[0] : '';
    expect(white).toContain(strokePath('stem', VEIL_WIDTH / 2));
    expect(white).toContain(strokePath('bar', VEIL_WIDTH / 2));
    expect(white).not.toContain(strokePath('bend', VEIL_WIDTH / 2));
    expect(mask.split('stroke="white"')[1]).toContain(`${strokePath('barbLeft')}${strokePath('bend')}`);
    expect(mask).toContain('id="seal-veil-kenaz"');
    expect(veil).toContain('mask="url(#seal-veil-kenaz)"');
    expect(veil).toContain('data-rune="kenaz"');
  });
});

describe('the drawing and the side', () => {
  it('lays the four veils over the brush original, each with a mask of its own', () => {
    const svg = sealDrawingSvg();
    expect(svg.match(/<image /g)).toHaveLength(1);
    expect(svg).toContain('href="./sf-chop.png"');
    expect(svg.match(/<mask /g)).toHaveLength(4);
    expect(svg.match(/class="seal-veil"/g)).toHaveLength(4);
    expect(svg).toMatch(/role="img" aria-label="The Sageframe seal/);
  });

  it("draws each rune's figure from its own strokes, out of a reader's way", () => {
    const fig = runeFigureSvg('tiwaz');
    expect(fig).toContain('aria-hidden="true"');
    expect(fig).toContain(`d="${strokePath('stem')}${strokePath('barbLeft')}${strokePath('barbRight')}"`);
  });

  it('makes each entry reachable by the keyboard, with its name, sound, sense and reading', () => {
    const rune = SEAL_TEXT.runes[1];
    const html = runeHtml(rune);
    expect(html).toMatch(/^<li class="seal-rune" data-rune="nauthiz">/);
    expect(html).toContain('<button type="button" class="seal-rune-head" aria-expanded="true" aria-controls="seal-reading-nauthiz">');
    expect(html).toContain('<span class="seal-reading" id="seal-reading-nauthiz">');
    expect(html).toContain('>Nauthiz</span>');
    expect(html).toContain('<i>n</i>');
    expect(html).toContain('>need</span>');
    expect(html).toContain('Read as the need-fire, rubbed from two sticks in winter because without it you die. What is essential.');
  });

  it('is the two chips, none pressed, the seal, a heading that takes focus, and every word', () => {
    const html = sealSideHtml();
    expect(html).toContain('data-side="roads"');
    expect(html).not.toContain('aria-pressed="true"');
    expect(html).toContain(`<h2 class="card-name seal-heading" id="${SEAL_HEADING}" tabindex="-1">A bind rune</h2>`);
    expect(html.match(/class="seal-rune"/g)).toHaveLength(4);
    expect(html).toContain('<span lang="ja">初心</span>');
    for (const words of [SEAL_TEXT.intro, SEAL_TEXT.closing, SEAL_TEXT.shoshin.gloss]) expect(html).toContain(words);
    expect(SEAL_LABEL).toBe('About the seal');
  });
});

describe('the seals on the map', () => {
  /** The `<image>` a layer draws its seal with, in sheet units: its centre and its edge. @param {string} svg */
  const imageOf = (svg) => {
    const m = /<image [^>]*x="([\d.]+)" y="([\d.]+)" width="([\d.]+)"/.exec(svg);
    if (!m) throw new Error('no seal');
    const [x, y, w] = m.slice(1).map(Number);
    return { cx: x + w / 2, cy: y + w / 2 };
  };

  it("stand where the plate draws them: the rose's hub and the cartouche's chop", () => {
    const field = /** @type {any} only the seed and the width are read */ ({ seed: 42, heightfield: { width: 1000 } });
    const [rose, cartouche] = sealSpots();
    const hub = imageOf(roseLayerSvg(field, LANDED_TUNERS));
    expect(rose).toMatchObject({ spot: 'rose', round: true });
    expect(rose.cx).toBeCloseTo(hub.cx, 0);
    expect(rose.cy).toBeCloseTo(hub.cy, 0);
    // The cartouche draws in its own units, scaled and moved into the corner.
    const layer = cartoucheLayerSvg(field, LANDED_TUNERS);
    const [, tx, ty, s] = /translate\(([\d.]+),([\d.]+)\) scale\(([\d.]+)\)/.exec(layer)?.map(Number) ?? [];
    const chop = imageOf(layer);
    expect(cartouche).toMatchObject({ spot: 'cartouche', round: false, size: LANDED_TUNERS.cartoucheChop * s });
    expect(cartouche.cx).toBeCloseTo(tx + chop.cx * s, 1);
    expect(cartouche.cy).toBeCloseTo(ty + chop.cy * s, 1);
  });

  it('leave out a piece scaled to nothing', () => {
    expect(sealSpots({ ...LANDED_TUNERS, roseScale: 0 }).map((s) => s.spot)).toEqual(['cartouche']);
    expect(sealSpots({ ...LANDED_TUNERS, cartoucheChop: 0 }).map((s) => s.spot)).toEqual(['rose']);
  });

  it('are placed as parts of the sheet, so they hold zoomed and in full view', () => {
    expect(spotBox({ spot: 'rose', round: true, cx: 500, cy: 310, size: 20 })).toEqual({ left: '50.0000%', top: '50.0000%', width: '2.0000%', height: '3.2258%' });
  });
});
