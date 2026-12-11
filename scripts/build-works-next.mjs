#!/usr/bin/env node
/**
 * Corpus-inject merge: composes works.json (editorial base) + keisaku's
 * aggregate public.json (derived freshness) + metadata/corpus-overlay.json
 * (this session's human judgment) into works.next.json — the candidate
 * catalog reviewed on the side and merged into works.json by hand when ready.
 *
 * Re-runnable by design: when keisaku regenerates public.json, run this again
 * and the overlay's judgment survives (the keisaku derived/editorial doctrine,
 * applied one level down). See the overlay's $comment and $flags for the
 * per-decision record.
 *
 *   node scripts/build-works-next.mjs [path/to/public.json]
 *
 * Merge policy, field by field:
 * - Shared works whose media matches the public record ("same view"): the
 *   public side wins on derived freshness (last_updated, tech_stack, tags,
 *   word_count, status, license, descriptions when it carries them — repo
 *   description contracts are the newer authored truth); the local side wins
 *   on editorial identity (name, hero, importance, color, group, themes,
 *   conceived/named/created, personal_stake, images, outlet, publication_date).
 * - Shared works whose media differs (public holds a different *view* of the
 *   same id — e.g. the pink-teaming manifesto essay vs. the site work): only
 *   deployments and last_updated merge in.
 * - Relationships merge by (target, type): public refreshes note /
 *   articulated_in / strength on existing edges and appends new ones; an
 *   overlay patch with `relationships` replaces the merged set outright.
 * - In a classified public envelope only a matched public source may contribute
 *   a work. Its classifications and public companion links survive local patches.
 * - Injected works (overlay `include`) scaffold every schema field, take what
 *   public.json carries, then apply the overlay patch. Works public.json has
 *   no record of (overlay `new_works`) are authored wholesale in the overlay.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { validateWorks } from './validate-works.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Fields the public (derived) side wins on for same-view merges. */
const FRESH_FIELDS = ['last_updated', 'tech_stack', 'word_count', 'status', 'license'];

/**
 * House style (2026-07-16 ruling): em dashes are Chicago — closed up, no
 * surrounding spaces. Applied to prose only; labels and vocabulary strings
 * (outlet, deployment labels, names) are data, not language, and stay as
 * declared because matching depends on them.
 * @param {string | null | undefined} s
 * @returns {string | null}
 */
export function chicago(s) {
  if (s == null) return null;
  return s.replace(/\s+—\s+/g, '—');
}

/** Prose fields on a work that take the Chicago pass. */
const PROSE_FIELDS = ['hero', 'short_description', 'personal_stake'];

/**
 * Apply the Chicago em-dash style to every prose surface of a work, in place.
 * @param {any} w
 */
function chicagoWork(w) {
  for (const f of PROSE_FIELDS) {
    if (typeof w[f] === 'string') w[f] = chicago(w[f]);
  }
  if (Array.isArray(w.substantive_description)) {
    w.substantive_description = w.substantive_description.map((/** @type {string} */ p) => chicago(p));
  }
  if (w.relationships) {
    w.relationships = w.relationships.map((/** @type {any} */ r) =>
      typeof r.note === 'string' ? { ...r, note: chicago(r.note) } : r);
  }
}

/**
 * Normalize a repo reference to a public https URL.
 * git@github-no-kaji:org/repo.git → https://github.com/org/repo
 * @param {string | null | undefined} repo
 * @returns {string | null}
 */
export function normalizeRepo(repo) {
  if (repo == null) return null;
  const ssh = repo.match(/^git@[^:]+:([^/]+\/.+?)(\.git)?$/);
  const url = ssh ? `https://github.com/${ssh[1]}` : repo;
  return url.replace(/\.git$/, '');
}

/**
 * Later ISO date of the two (either may be missing).
 * @param {string | null | undefined} a
 * @param {string | null | undefined} b
 * @returns {string | null}
 */
const laterDate = (a, b) => {
  if (a == null) return b ?? null;
  if (b == null) return a;
  return a >= b ? a : b;
};

/**
 * Merge deployment lists, deduplicating by URL and dropping URL-less entries
 * from the incoming side (a CTA needs somewhere to go).
 * @param {any[]} base
 * @param {any[]} incoming
 * @returns {any[]}
 */
export function mergeDeployments(base, incoming) {
  const out = [...(base ?? [])];
  const seen = new Set(out.map((d) => d.url).filter(Boolean));
  for (const d of incoming ?? []) {
    if (!d.url || seen.has(d.url)) continue;
    seen.add(d.url);
    out.push({ label: d.label ?? 'Link', url: d.url, ...(d.role && { role: d.role }) });
  }
  return out;
}

/**
 * Merge relationship lists keyed by (target, type). Incoming edges refresh
 * note / articulated_in / strength when they carry values; new keys append.
 * @param {any[]} base
 * @param {any[]} incoming
 * @returns {any[]}
 */
export function mergeRelationships(base, incoming) {
  const key = (/** @type {any} */ r) => `${r.target}|${r.type}`;
  const out = (base ?? []).map((r) => ({ ...r }));
  const byKey = new Map(out.map((r) => [key(r), r]));
  for (const r of incoming ?? []) {
    const hit = byKey.get(key(r));
    if (hit) {
      if (r.note != null) hit.note = r.note;
      if (r.articulated_in != null) hit.articulated_in = r.articulated_in;
      if (r.strength != null) hit.strength = r.strength;
    } else {
      const edge = {
        target: r.target,
        type: r.type,
        strength: r.strength ?? null,
        articulated_in: r.articulated_in ?? null,
        note: r.note ?? null,
      };
      byKey.set(key(edge), edge);
      out.push(edge);
    }
  }
  return out;
}

/**
 * Rewrite a public record's id and internal references through the overlay id map.
 * @param {any} rec
 * @param {Record<string, string>} idMap
 * @returns {any}
 */
function applyIdMap(rec, idMap) {
  const mapped = { ...rec, id: idMap[rec.id] ?? rec.id };
  if (Array.isArray(rec.relationships)) {
    mapped.relationships = rec.relationships.map((/** @type {any} */ r) => ({
      ...r,
      target: idMap[r.target] ?? r.target,
      articulated_in: r.articulated_in == null ? r.articulated_in : (idMap[r.articulated_in] ?? r.articulated_in),
    }));
  }
  return mapped;
}

/**
 * The house style for a work's outlet naming.
 * @param {string | null | undefined} outlet
 * @returns {string | null}
 */
const normalizeOutlet = (outlet) =>
  outlet === 'Substack' ? 'Substack — Constructive Interference' : (outlet ?? null);

/** @param {any[]} a @param {any[]} b @returns {boolean} */
const sameMedia = (a, b) => {
  const x = [...(a ?? [])].sort().join(',');
  const y = [...(b ?? [])].sort().join(',');
  return x === y;
};

/**
 * Merge one public record into an existing local work, per the policy above.
 * @param {any} local
 * @param {any} pub
 * @returns {any}
 */
export function mergeSharedWork(local, pub) {
  const out = { ...local };
  out.last_updated = laterDate(local.last_updated, pub.last_updated);
  out.deployment = mergeDeployments(local.deployment, pub.deployment);
  if (!sameMedia(local.media, pub.media)) return out; // different view: freshness only

  for (const f of FRESH_FIELDS) {
    if (f === 'last_updated') continue; // already merged above
    if (pub[f] != null) out[f] = pub[f];
  }
  // tech_stack only belongs on software/website works, whatever the source says.
  const media = out.media ?? [];
  if (!media.includes('software') && !media.includes('website')) out.tech_stack = null;
  if (Array.isArray(pub.tags) && pub.tags.length > 0) out.tags = pub.tags;
  // Descriptions: each repo's authored description contract flows in via
  // keisaku — when the public record carries the substantive form, both
  // description fields are the newer authored truth.
  if (Array.isArray(pub.substantive_description) && pub.substantive_description.length > 0) {
    out.short_description = pub.short_description ?? local.short_description;
    out.substantive_description = pub.substantive_description;
  }
  out.repo = local.repo ?? normalizeRepo(pub.repo);
  out.relationships = mergeRelationships(local.relationships, pub.relationships);
  return out;
}

/**
 * Scaffold a full schema-shaped record for an injected work from its public record.
 * @param {any} pub
 * @returns {any}
 */
export function scaffoldWork(pub) {
  const repo = normalizeRepo(pub.repo);
  const deployment = mergeDeployments([], pub.deployment);
  if (deployment.length === 0 && repo != null) {
    deployment.push({ label: 'GitHub repo', url: repo });
  }
  return {
    id: pub.id,
    name: pub.name,
    native_script: pub.native_script ?? null,
    native_translation: pub.native_translation ?? null,
    hero: pub.hero ?? null,
    importance: pub.importance ?? 1,
    color: null,
    featured: pub.featured ?? false,
    media: pub.media ?? [],
    group: pub.group ?? null,
    family: null,
    peak: null,
    themes: pub.themes ?? [],
    status: pub.status ?? 'in-development',
    tags: pub.tags ?? [],
    repo,
    license: pub.license ?? null,
    deployment,
    tech_stack: pub.tech_stack ?? null,
    publication_date: pub.publication_date ?? null,
    outlet: normalizeOutlet(pub.outlet),
    word_count: pub.word_count ?? null,
    embed_url: null,
    personal_stake: pub.personal_stake ?? null,
    created: pub.created,
    conceived: pub.conceived ?? null,
    last_updated: pub.last_updated ?? pub.created,
    short_description: pub.short_description ?? '',
    substantive_description: pub.substantive_description ?? [],
    relationships: (pub.relationships ?? []).map((/** @type {any} */ r) => ({
      target: r.target,
      type: r.type,
      strength: r.strength ?? null,
      articulated_in: r.articulated_in ?? null,
      note: r.note ?? null,
    })),
    images: { preview: null, gallery: [] },
    sort_order_within_group: 100,
  };
}

/**
 * Compose the candidate catalog.
 * @param {any} local  parsed works.json
 * @param {any} pub    parsed public.json (keisaku aggregate)
 * @param {any} overlay parsed corpus-overlay.json
 * @returns {{ data: any, report: string[] }}
 */
export function buildWorksNext(local, pub, overlay) {
  /** @type {string[]} */
  const report = [];
  const idMap = overlay.id_map ?? {};

  const classified = Object.hasOwn(pub, 'type_vocabulary');
  // The catalog ID can outlive a producer rename. Retain the original public
  // identity through alias lookup and resolve it before interpreting any media.
  /** @type {Map<string, any[]>} */
  const pubById = new Map();
  for (const rec of pub.works ?? []) {
    const mapped = applyIdMap(rec, idMap);
    mapped.source_id = rec.id;
    const list = pubById.get(mapped.id) ?? [];
    list.push(mapped);
    pubById.set(mapped.id, list);
  }

  const works = [];
  /** @type {Map<string, any>} */
  const sources = new Map();
  const omitted = new Set();

  /** @param {string} id @param {any} [localWork] */
  function selectSources(id, localWork) {
    const records = pubById.get(id) ?? [];
    if (!classified) return records;
    const kind = localWork?.source_kind ?? overlay.source_kinds?.[id];
    const matches = records.filter((r) => (!kind || r.source_kind === kind) &&
      (!localWork?.source_id || localWork.source_id === r.source_id));
    if (matches.length > 1) {
      throw new Error(`Ambiguous public identity for ${id}: ${matches.map(r => r.source_kind + '/' + r.source_id).join(', ')}`);
    }
    if (!matches.length) {
      omitted.add(id);
      report.push(`omitted (no matching public source): ${kind ?? '?'}/${id}`);
    } else {
      sources.set(id, matches[0]);
      if (records.length > 1) report.push(`resolved ${id} to ${matches[0].source_kind}/${matches[0].source_id}; other sources excluded`);
    }
    return matches;
  }

  for (const w of local.works ?? []) {
    const records = selectSources(w.id, w);
    if (classified && !records.length) continue;
    const merged = records.reduce(mergeSharedWork, { ...w });
    if (classified) merged.status = w.status;
    works.push(merged);
  }
  const localIds = new Set((local.works ?? []).map((/** @type {any} */ w) => w.id));
  for (const w of overlay.new_works ?? []) {
    if (localIds.has(w.id)) {
      report.push(`skip (already local): authored ${w.id}`);
      continue;
    }
    if (classified && !selectSources(w.id, w).length) continue;
    works.push({ ...w });
    report.push(`authored: ${w.id}`);
  }

  const byId = new Map(works.map((w) => [w.id, w]));
  for (const rawId of overlay.include ?? []) {
    const id = idMap[rawId] ?? rawId;
    if (localIds.has(id) || byId.has(id)) {
      report.push(`skip (already local): ${rawId} -> ${id}`);
      continue;
    }
    const [record] = selectSources(id);
    if (!record) {
      report.push(`MISSING in public.json: ${rawId}`);
      continue;
    }
    const w = scaffoldWork(record);
    works.push(w);
    byId.set(id, w);
    report.push(`injected: ${id}`);
  }

  for (const [id, patch] of Object.entries(overlay.patch ?? {})) {
    const w = byId.get(id);
    if (!w) {
      report.push(`PATCH TARGET MISSING: ${id}`);
      continue;
    }
    Object.assign(w, patch);
    report.push(`patched: ${id} (${Object.keys(patch).join(', ')})`);
  }

  for (const [id, rec] of sources) {
    const w = byId.get(id);
    for (const field of ['type', 'themes', 'status_bucket']) {
      if (overlay.patch?.[id]?.[field] !== undefined &&
          JSON.stringify(w[field]) !== JSON.stringify(rec[field])) {
        report.push(`overrode stale overlay ${field}: ${id}`);
      }
      w[field] = rec[field];
    }
    w.source_kind = rec.source_kind;
    w.source_id = rec.source_id;
    // A local editorial status can differ from the publication source.
    // Keep the archive decision reproducible without overwriting either.
    if (rec.source_kind === 'essay' && rec.status !== w.status) w.source_status = rec.status;
    else delete w.source_status;
    if (!rec.type?.length || !rec.themes?.length || rec.status_bucket == null) {
      report.push(`unassigned: ${rec.source_kind}/${rec.source_id} type=${JSON.stringify(rec.type)} themes=${JSON.stringify(rec.themes)} bucket=${rec.status_bucket}`);
    }
    if (omitted.has(w.peak_of)) {
      report.push(`omitted map anchor: ${id} -> ${w.peak_of}`);
      w.peak_of = null;
    }
    if (typeof rec.plot === 'boolean') w.plot = rec.plot;
    // Retain the editorial primary CTA and merge the producer's typed links.
    const links = (rec.deployment ?? []).filter((/** @type {any} */ d) => d.role && d.url);
    w.deployment = mergeDeployments(w.deployment, links).map(d => {
      const link = links.find((/** @type {any} */ l) => l.url === d.url);
      return link ? { ...d, role: link.role } : d;
    });
  }

  // House style pass — prose surfaces only.
  for (const w of works) chicagoWork(w);
  // The overlay owns the families block when it carries one; otherwise the
  // local corpus's own block stands (works.json carries families natively
  // since the 2026-07-16 merge).
  const families = (overlay.families ?? local.families ?? []).map((/** @type {any} */ f) => ({
    ...f,
    description: chicago(f.description),
    ...(classified && { deployment: mergeDeployments(f.deployment,
      pub.families?.find((/** @type {any} */ family) => family.id === f.id)?.deployment) }),
  }));
  const workGroups = (local.work_groups ?? []).map((/** @type {any} */ g) => ({
    ...g,
    intro: typeof g.intro === 'string' ? chicago(g.intro) : g.intro,
  }));

  const data = {
    ...local,
    document: {
      ...local.document,
      purpose: chicago(local.document?.purpose),
      last_updated: new Date().toISOString().slice(0, 10),
    },
    ...(classified && {
      type_vocabulary: pub.type_vocabulary,
      theme_vocabulary: pub.theme_vocabulary,
      theme_labels: pub.theme_labels,
      status_bucket_vocabulary: pub.status_bucket_vocabulary,
    }),
    work_groups: workGroups,
    families,
    works,
  };
  return { data, report };
}

/* v8 ignore start -- CLI entry guard: exercised by humans, not the unit suite.
   The merge logic above is what the tests cover. */
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const publicPath =
    process.argv[2] ?? join(ROOT, '..', 'keisaku', 'aggregate', 'public.json');
  /** @type {any} */ // JSON.parse is untyped by nature; validated downstream.
  const local = JSON.parse(readFileSync(join(ROOT, 'works.json'), 'utf8'));
  /** @type {any} */
  const pub = JSON.parse(readFileSync(publicPath, 'utf8'));
  /** @type {any} */
  const overlay = JSON.parse(readFileSync(join(ROOT, 'metadata', 'corpus-overlay.json'), 'utf8'));

  const { data, report } = buildWorksNext(local, pub, overlay);
  const outPath = join(ROOT, 'works.next.json');

  for (const line of report) console.log(line);
  console.log(`\n${data.works.length} works, ${data.families.length} families -> ${outPath}`);

  const errors = validateWorks(data);
  if (errors.length > 0) {
    console.error(`\n✗ works.next.json: ${errors.length} error(s)`);
    for (const e of errors) console.error(`  ${e}`);
    process.exit(1);
  }
  writeFileSync(outPath, `${JSON.stringify(data, null, 2)}\n`);
  console.log('✓ works.next.json valid against the schema contract');
}
/* v8 ignore stop */
