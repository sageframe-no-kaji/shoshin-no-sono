import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'yaml';

// The branch the essay's links open: the build record ships on main (ho-08.66).
const DOCUMENT_BRANCH = 'main';
const DOCUMENT_BASE = 'https://github.com/sageframe-no-kaji/shoshin-no-sono/blob';

/** @param {string} markdown @param {string} file */
export function timelineEntry(markdown, file) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(markdown);
  if (!match) throw new Error(`Missing frontmatter in ${file}`);
  const meta = parse(match[1]);
  if (meta.type !== 'ho-document') return null;
  const heading = markdown.slice(match[0].length).match(/^# (.+)$/m)?.[1].replace(/^ho-\S+\s+—\s+/i, '');
  const { ho, created, status, title = heading, description = heading } = meta;
  if (![ho, created, status, title, description].every(v => typeof v === 'string' && v.length)) {
    throw new Error(`Incomplete timeline entry in ${file}`);
  }
  return { ho, title, description, created, status,
    href: `${DOCUMENT_BASE}/${DOCUMENT_BRANCH}/ho-process/hos/${encodeURIComponent(file)}` };
}

/** @param {string} directory */
export function buildTimeline(directory) {
  return readdirSync(directory).filter(file => file.endsWith('.md')).flatMap(file => {
    const row = timelineEntry(readFileSync(join(directory, file), 'utf8'), file);
    return row ? [row] : [];
  }).sort((a, b) => a.created.localeCompare(b.created) || a.ho.localeCompare(b.ho));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync('timeline.json', JSON.stringify(buildTimeline('ho-process/hos'), null, 2) + '\n');
}
