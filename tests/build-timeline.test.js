import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildTimeline, timelineEntry } from '../scripts/build-timeline.mjs';

describe('the build record', () => {
  it('matches every ho in the checkout, in creation order', () => {
    const rows = buildTimeline('ho-process/hos');
    expect(JSON.parse(readFileSync('timeline.json', 'utf8'))).toEqual(rows);
    expect(rows.map(row => row.created)).toEqual(rows.map(row => row.created).sort());
    expect(new Set(rows.map(row => row.ho)).size).toBe(rows.length);
    for (const row of rows) {
      expect(row.href).toMatch(/^https:\/\/github\.com\/sageframe-no-kaji\/shoshin-no-sono\/blob\/main\/ho-process\/hos\/.+\.md$/);
    }
  });
  it('takes missing copy from the heading and excludes supporting notes', () => {
    const md = '---\ntype: ho-document\nho: "01"\ncreated: 2026-06-01\nstatus: draft\n---\n# ho-01 — A step';
    expect(timelineEntry(md, 'a b.md')).toMatchObject({ title: 'A step', description: 'A step', href: expect.stringMatching(/a%20b.md$/) });
    expect(timelineEntry(md.replace('ho-document', 'closeout-note'), 'note.md')).toBeNull();
    expect(() => timelineEntry('', 'empty.md')).toThrow('empty.md');
    expect(() => timelineEntry(md.replace('# ho-01 — A step', ''), 'bad.md')).toThrow('bad.md');
  });
});
