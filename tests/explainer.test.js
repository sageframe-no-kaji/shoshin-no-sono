import { expect, it } from 'vitest';
import { markSamples, timelineHtml } from '../src/explainer.js';
import { keySwatch } from '../src/key-map.js';

it('sets each mark with the map’s ink and crops the actual island terrain', () => {
  const marks = markSamples({ x: 80, y: 60, reach: 20 });
  for (const kind of /** @type {const} */ (['peak', 'town', 'trail', 'road'])) {
    expect(marks[kind]).toContain(keySwatch(kind, 0, 0, 61));
  }
  expect(marks.river).toContain('<path');
  expect(marks.range).toContain('<path');
  expect(marks.island).toContain('viewBox="60 40 40 40"');
  expect(marks.island).toContain('href="#plate-terrain"');
  expect(markSamples(undefined).island).toBe('');
});

it('links each step, escaping the copy and printing a fallback heading once', () => {
  const row = { ho: '07', title: 'A & B', created: '2026-06-13', status: 'complete', href: 'https://example.org/07', description: 'A & B' };
  const markup = timelineHtml([row, { ...row, description: 'A < B', status: 'draft' }]);
  expect(markup).toContain('<time datetime="2026-06-13">2026-06-13</time>');
  expect(markup).toContain('<a href="https://example.org/07">Ho 07 · A &amp; B</a></span>');
  expect(markup).toContain('title="A &lt; B">Ho 07 · A &amp; B</a> (draft)');
});
