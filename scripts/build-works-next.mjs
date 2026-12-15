#!/usr/bin/env node
/**
 * The Keisaku import (ho-08.55): composes Keisaku's public export
 * (aggregate/public.json, door-classified) + works.json (the editorial base) +
 * metadata/corpus-overlay.json (editorial judgment Keisaku does not carry) into
 * works.next.json — the candidate catalog, reviewed and moved over works.json
 * by hand. A Keisaku glean never updates Shoshin; the import is run by hand.
 *
 *   node scripts/build-works-next.mjs [path/to/public.json]
 *
 * The report opens with the export's SHA-256 and names every dropped,
 * scaffolded and defaulted work, and every link removed because a visitor
 * cannot open it (the overlay's `closed_links`, ho-08.66).
 *
 * Membership (Decision 1): a work is in the catalog when the export holds a
 * record for it, matched by source kind and id together. A local work the
 * export does not hold is dropped; a record Shoshin has never seen is
 * scaffolded. Two records that share an id (the Destructive Interference repo
 * and essay) need a kind-qualified `id_map` entry, or the import refuses. A
 * work inherits its local (or overlay-authored) editorial identity only from
 * the same producer record, kind and producer id; a published catalog id that
 * another producer now resolves to stops the import with both named.
 * References (edge targets, articulating essays, range summits) resolve the
 * same kind-aware way, and are reconciled against the final membership: an
 * edge whose target left is dropped, an annotation whose essay left is cleared,
 * and each is reported. A draft the producer has published takes its status
 * and publication date. A Writing-door work the export holds as still in
 * development or a seed is left out and named (ho-08.66 Decision 2); one with
 * no status bucket stays.
 *
 * Merge policy, field by field, for a work both sides hold:
 * - Same view (the media match): the export wins on derived freshness
 *   (last_updated, tech_stack, tags, word_count, license, descriptions when it
 *   carries the substantive form); the local side keeps editorial identity
 *   (name, hero, color, images, ordinal, conceived, named, created,
 *   personal_stake, embed_url, outlet, publication_date) and its status.
 * - Different view: only deployments and last_updated merge in.
 * - Relationships merge by (target, type).
 * - Classification is Keisaku's on every work: door, featured, type, themes,
 *   status_bucket, plot, family, peak, importance, sort_order_within_door.
 *   Only importance survives the export's silence (local value, else 1).
 * - group and sort_order_within_group are retired (Decision 2) and stripped.
 * - Families: Keisaku's block names the ranges and their summits; the overlay
 *   keeps their prose, colour and nesting.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { validateWorks } from './validate-works.mjs';
import { isCodeLink } from '../src/indexer.js';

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
 * No endeavor lists its code (Andrew, 14 December 2026). A work in the
 * Endeavors door shows its own site and no code link anywhere, and because
 * works.json is public the code is not in the served catalog at all: its
 * `repo` is written null, and every deployment that is a source repository
 * or a container image (`isCodeLink`) is dropped. Returns what it removed,
 * for the report; other doors are left as they are.
 * @param {any} w a catalog work, its door set
 * @returns {string[]} one line per removal
 */
export function withoutEndeavorCode(w) {
  if (w.door !== 'endeavors') return [];
  /** @type {string[]} */
  const removed = [];
  if (w.repo != null) {
    removed.push(`endeavor repo cleared: ${w.id} (${w.repo})`);
    w.repo = null;
  }
  w.deployment = (w.deployment ?? []).filter((/** @type {any} */ d) => {
    if (!isCodeLink(d)) return true;
    removed.push(`endeavor code link dropped: ${w.id} "${d.label}" (${d.url})`);
    return false;
  });
  return removed;
}

/** An address as two that mean the same place compare: no scheme, no `www.`, no `.git`, no closing slash, in lower case. @param {string} url */
const place = (url) => url.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/\.git$/, '');

/**
 * Is this address one a visitor cannot open, or beneath one? The list is the
 * overlay's `closed_links` (Andrew, 15 December 2026, ho-08.66).
 * @param {string | null | undefined} url @param {string[]} closed @returns {boolean}
 */
export function isClosedLink(url, closed) {
  if (!url) return false;
  const at = place(url);
  return closed.some((c) => at === place(c) || at.startsWith(`${place(c)}/`));
}

/**
 * No card links to something a visitor cannot open: a work or a range loses
 * every deployment on the closed list, and a `repo` on it is written null, so
 * nothing can make a link of it again. A work may be left with no link.
 * @param {any} w a catalog work or a family @param {string[]} closed
 * @returns {string[]} one line per removal, for the report
 */
export function withoutClosedLinks(w, closed) {
  /** @type {string[]} */
  const removed = [];
  if (isClosedLink(w.repo, closed)) {
    removed.push(`closed repo cleared: ${w.id} (${w.repo})`);
    w.repo = null;
  }
  if (Array.isArray(w.deployment)) {
    w.deployment = w.deployment.filter((/** @type {any} */ d) => {
      if (!isClosedLink(d.url, closed)) return true;
      removed.push(`closed link dropped: ${w.id} "${d.label}" (${d.url})`);
      return false;
    });
  }
  return removed;
}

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
 * Scaffold a full schema-shaped record for a work the export holds and the
 * local catalog has never seen. Classification (door, featured, type, themes,
 * status_bucket, plot, family, peak, importance, sort_order_within_door) is
 * laid on afterwards by `classify`, so the scaffold carries only the defaults.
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
    importance: pub.importance ?? null, // `classify` defaults it to 1 and reports it
    color: null,
    featured: pub.featured ?? false,
    media: pub.media ?? [],
    door: pub.door ?? null,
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
    created: pub.created ?? null,
    conceived: pub.conceived ?? null,
    last_updated: pub.last_updated ?? pub.created ?? null,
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
  };
}

/**
 * The fields Keisaku owns on every work it holds (ho-08.55 Decision 1). Where
 * the export is silent the field is cleared, except importance: an absent
 * importance keeps the local value and falls back to 1 (see `classify`).
 */
export const CLASSIFICATION = Object.freeze([
  'door',
  'featured',
  'type',
  'themes',
  'status_bucket',
  'plot',
  'family',
  'peak',
  'importance',
  'sort_order_within_door',
]);

/** Fields retired with group (ho-08.55 Decision 2): stripped from every work. */
export const RETIRED_FIELDS = Object.freeze(['group', 'sort_order_within_group']);

/**
 * Lay Keisaku's classification over a work, in place. Returns whether the
 * importance was defaulted (neither side carried one).
 * @param {any} w
 * @param {any} rec
 * @returns {boolean}
 */
function classify(w, rec) {
  w.door = rec.door ?? null;
  w.featured = rec.featured === true;
  w.type = rec.type ?? [];
  w.themes = rec.themes ?? [];
  w.status_bucket = rec.status_bucket ?? null;
  if (typeof rec.plot === 'boolean') w.plot = rec.plot;
  else delete w.plot;
  w.family = rec.family ?? null;
  w.peak = rec.peak ?? null;
  const defaulted = rec.importance == null && !Number.isInteger(w.importance);
  w.importance = rec.importance ?? (Number.isInteger(w.importance) ? w.importance : 1);
  if (Number.isInteger(rec.sort_order_within_door)) w.sort_order_within_door = rec.sort_order_within_door;
  else delete w.sort_order_within_door;
  return defaulted;
}

/**
 * The catalog id an export record takes: a kind-qualified `id_map` entry
 * (`essay/destructive-interference`) first, then a plain one, then its own id.
 * Kind-qualified entries exist because two producers can share an id — the
 * Destructive Interference repo and essay do — and the catalog cannot.
 * @param {any} rec
 * @param {Record<string, string>} idMap
 * @returns {string}
 */
export function catalogId(rec, idMap) {
  return idMap[`${rec.source_kind}/${rec.id}`] ?? idMap[rec.id] ?? rec.id;
}

/** Statuses of a work not yet published (the validator's list): a writing has no date until it is. */
const UNPUBLISHED = new Set(['in-development', 'scaffolded', 'near-publication']);

/** The status buckets of a writing that is not out yet. */
const DRAFT_BUCKETS = new Set(['in-development', 'seed']);

/**
 * Is this export record an essay not yet published (Andrew, 15 December 2026,
 * ho-08.66 Decision 2)? It stays out of the public catalog until it is. A
 * writing with no bucket is not a draft: Constructive Interference, which
 * leads its door, has none.
 * @param {any} rec @returns {boolean}
 */
export const isUnpublishedWriting = (rec) => rec.door === 'writing' && DRAFT_BUCKETS.has(rec.status_bucket);

/**
 * Whether a local or overlay-authored work is the producer record `rec`
 * (ho-08.55 review F1). Its kind must be known and equal, and its producer id
 * must be the record's: the work's own `source_id` where it carries one (every
 * work after the first import), else its catalog id or a plain `id_map` alias
 * of it (the legacy catalog, whose producer ids the overlay recorded that way).
 * @param {any} w @param {string | null} kind @param {any} rec @param {Record<string, string>} idMap
 * @returns {boolean}
 */
export function sameProducer(w, kind, rec, idMap) {
  if (kind == null || rec.source_kind !== kind) return false;
  if (w.source_id != null) return w.source_id === rec.source_id;
  return rec.source_id === w.id || idMap[rec.source_id] === w.id;
}

/**
 * Today's date, ISO. The one clock read in the importer, so tests can pin it.
 * @returns {string}
 */
const today = () => new Date().toISOString().slice(0, 10);

/**
 * Compose the catalog from Keisaku's public export (ho-08.55). The export
 * decides membership: a work is in the catalog when the export holds a record
 * for it, matched by source kind and id together. A local work the export no
 * longer holds is dropped; an export record Shoshin has never seen is
 * scaffolded (or taken from an overlay-authored `new_works` entry). For a work
 * both sides hold, `mergeSharedWork` refreshes derived freshness, the overlay
 * patch applies, and then Keisaku's classification wins.
 * @param {any} local  parsed works.json
 * @param {any} pub    parsed public.json (Keisaku's public export)
 * @param {any} overlay parsed corpus-overlay.json
 * @param {{ checksum?: string, date?: string }} [opts] the export's SHA-256, for the report; the run date
 * @returns {{ data: any, report: string[], counts: Record<string, number> }}
 */
export function buildWorksNext(local, pub, overlay, opts = {}) {
  if (!Array.isArray(pub?.doors) || !Array.isArray(pub?.works)) {
    throw new Error('The export carries no doors: build-works-next reads a door-classified Keisaku export');
  }
  const date = opts.date ?? today();
  /** @type {string[]} */
  const report = [];
  if (opts.checksum) report.push(`export sha256: ${opts.checksum}`);
  const idMap = overlay.id_map ?? {};
  /** @type {string[]} */
  const closed = overlay.closed_links?.addresses ?? [];

  // Every export record, under its catalog id. Two records on one catalog id
  // would make two works with one id: refuse, and name the fix.
  /** @type {Map<string, any>} */
  const records = new Map();
  /** Records by producer id, for resolving references. @type {Map<string, any[]>} */
  const bySource = new Map();
  /** The unpublished writings left out, by catalog id. @type {Set<string>} */
  const leftOut = new Set();
  for (const raw of pub.works) {
    const rec = { ...raw, id: catalogId(raw, idMap), source_id: raw.id };
    if (isUnpublishedWriting(rec)) {
      leftOut.add(rec.id);
      report.push(`left out (a writing not yet published, ${rec.status_bucket}): ${rec.source_kind}/${rec.source_id}`);
      continue;
    }
    const clash = records.get(rec.id);
    if (clash) {
      throw new Error(`Two export records share the catalog id ${rec.id}: ${clash.source_kind}/${clash.source_id} and ` +
        `${rec.source_kind}/${rec.source_id}. Give one a kind-qualified id_map entry in the overlay.`);
    }
    records.set(rec.id, rec);
    bySource.set(raw.id, [...(bySource.get(raw.id) ?? []), rec]);
  }

  /**
   * The records a producer id names: every record with that producer id, or
   * the record a plain alias names.
   * @param {string} raw @returns {any[]}
   */
  const candidatesOf = (raw) => {
    const named = bySource.get(raw) ?? [];
    if (named.length > 0) return named;
    return idMap[raw] != null && records.has(idMap[raw]) ? [records.get(idMap[raw])] : [];
  };
  /**
   * Of several candidates, the one that kept the bare id is the answer,
   * because a kind-qualified alias moved the others off it — that alias is
   * the editorial resolution. Otherwise the import stops.
   * @param {any[]} pool @param {string} raw @param {string} what @returns {string}
   */
  const settle = (pool, raw, what) => {
    if (pool.length === 1) return pool[0].id;
    const bare = pool.filter((r) => r.id === raw);
    if (bare.length === 1) return bare[0].id;
    throw new Error(`The reference ${raw} (${what}) can mean ${pool.map((r) => `${r.source_kind}/${r.source_id} as ${r.id}`).join(' or ')}. ` +
      'Resolve it in the overlay with a kind-qualified id_map entry.');
  };
  // Edge targets resolve now: any work may be a target. An articulating essay
  // must be a writing and a range summit a member of the range, which only
  // the final catalog can say (its editorial media, Keisaku's ranges), so
  // those resolve after the works are built (review F2, pass 2): until then
  // an annotation carries its producer id in a marker.
  for (const rec of records.values()) {
    if (!Array.isArray(rec.relationships)) continue;
    rec.relationships = rec.relationships.map((/** @type {any} */ r) => {
      const named = candidatesOf(r.target);
      return {
        ...r,
        target: named.length === 0 ? r.target : settle(named, r.target, `an edge of ${rec.source_kind}/${rec.source_id}`),
        articulated_in: r.articulated_in == null ? r.articulated_in
          : { ref: r.articulated_in, what: `the essay articulating an edge of ${rec.source_kind}/${rec.source_id}` },
      };
    });
  }

  const counts = { in: pub.works.length, kept: 0, dropped: 0, scaffolded: 0, authored: 0, defaulted: 0 };
  /** @type {any[]} */
  const works = [];
  /** @type {Set<string>} */
  const claimed = new Set();

  /**
   * The one promotion rule, for local and overlay-authored records alike
   * (review F4): a draft the producer has published takes the producer's
   * status and the producer's publication date, over any local date; the
   * report names the old date and the new.
   * @param {any} work @param {any} base the editorial record @param {any} rec
   */
  const promote = (work, base, rec) => {
    if (!UNPUBLISHED.has(base.status) || rec.status !== 'published') return;
    const before = base.publication_date ?? null;
    work.status = rec.status;
    work.publication_date = rec.publication_date ?? before;
    report.push(`published since the last import: ${rec.source_kind}/${rec.source_id} (date ${before ?? 'none'} → ${work.publication_date ?? 'none'})`);
  };

  // Local works, in local order: kept when the export holds the same producer
  // record (kind and producer id) under the work's catalog id. A published id
  // never changes producer: another record arriving on it stops the import.
  for (const w of local.works ?? []) {
    const kind = w.source_kind ?? overlay.source_kinds?.[w.id] ?? null;
    const label = `${kind ?? '?'}/${w.source_id ?? w.id}`;
    const rec = records.get(w.id);
    if (rec && !sameProducer(w, kind, rec, idMap)) {
      throw new Error(`The catalog id ${w.id} belongs to ${label} in works.json, but the export's ${rec.source_kind}/${rec.source_id} ` +
        'resolves to it. A published id cannot pass to another producer: resolve it in the overlay (a kind-qualified id_map ' +
        'entry for the newcomer, or a source_kinds entry for a work of unknown kind).');
    }
    if (!rec) {
      const moved = [...records.values()].find((r) => sameProducer(w, kind, r, idMap));
      if (moved) {
        throw new Error(`${label} is in the export, but an alias now gives it the catalog id ${moved.id} in place of ${w.id}. ` +
          'A published id is stable: remove the alias, or retire the old id deliberately.');
      }
      report.push(`dropped (${leftOut.has(w.id) ? 'not yet published' : 'not in the export'}): ${label}${label.endsWith(`/${w.id}`) ? '' : `, ${w.id} in the catalog`}`);
      counts.dropped++;
      continue;
    }
    const merged = mergeSharedWork({ ...w }, rec);
    merged.status = w.status; // the local editorial status stands; source_status records the producer's
    promote(merged, w, rec);
    works.push(merged);
    claimed.add(rec.id);
    counts.kept++;
  }
  // Export records Shoshin has never seen, in export order. An overlay-authored
  // work is their base only when it is the same producer record.
  const authored = new Map((overlay.new_works ?? []).map((/** @type {any} */ w) => [w.id, w]));
  for (const rec of records.values()) {
    if (claimed.has(rec.id)) continue;
    let base = authored.get(rec.id);
    if (base && !sameProducer(base, base.source_kind ?? overlay.source_kinds?.[base.id] ?? null, rec, idMap)) {
      report.push(`overlay-authored ${base.id} is not ${rec.source_kind}/${rec.source_id}: not used`);
      base = undefined;
    }
    // A catalog id the overlay remembers (its producer kind, or a patch) was
    // published before, perhaps by a work an earlier import dropped. It passes
    // to a record only on a positive producer match (review F1, pass 2).
    const remembered = overlay.source_kinds?.[rec.id] ?? null;
    if (!base && (remembered != null || overlay.patch?.[rec.id] != null) && !sameProducer({ id: rec.id }, remembered, rec, idMap)) {
      throw new Error(`The catalog id ${rec.id} was published for ${remembered ?? 'a producer the overlay does not record'}/${rec.id} ` +
        `(the overlay keeps its ${remembered != null ? 'producer kind' : 'patch'}), and the export's ${rec.source_kind}/${rec.source_id} ` +
        'now resolves to it. A published id cannot pass to another producer: give the newcomer a kind-qualified id_map entry, ' +
        'or retire the old entries deliberately.');
    }
    if (base) {
      const merged = mergeSharedWork({ ...base }, rec);
      if (base.status != null) merged.status = base.status;
      promote(merged, base, rec);
      works.push(merged);
      report.push(`authored from the overlay: ${rec.source_kind}/${rec.source_id}`);
      counts.authored++;
    } else {
      works.push(scaffoldWork(rec));
      report.push(`scaffolded: ${rec.source_kind}/${rec.source_id}${rec.id === rec.source_id ? '' : ` as ${rec.id}`}`);
      counts.scaffolded++;
    }
  }
  const byId = new Map(works.map((w) => [w.id, w]));

  for (const [id, patch] of Object.entries(overlay.patch ?? {})) {
    const w = byId.get(id);
    if (!w) {
      report.push(`overlay patch has no work in the catalog: ${id}`);
      continue;
    }
    Object.assign(w, patch);
  }

  for (const w of works) {
    const rec = /** @type {any} */ (records.get(w.id));
    const patch = overlay.patch?.[w.id] ?? {};
    for (const field of CLASSIFICATION) {
      if (patch[field] !== undefined && rec[field] != null && JSON.stringify(patch[field]) !== JSON.stringify(rec[field])) {
        report.push(`overrode stale overlay ${field}: ${w.id}`);
      }
    }
    if (classify(w, rec)) {
      report.push(`defaulted importance to 1: ${rec.source_kind}/${rec.source_id}`);
      counts.defaulted++;
    }
    for (const f of RETIRED_FIELDS) delete w[f];
    w.source_kind = rec.source_kind;
    w.source_id = rec.source_id;
    // A local editorial status can differ from the publication source.
    // Keep the archive decision reproducible without overwriting either.
    if (rec.source_kind === 'essay' && rec.status !== w.status) w.source_status = rec.status;
    else delete w.source_status;
    if (!rec.type?.length || !rec.themes?.length || rec.status_bucket == null) {
      report.push(`unassigned: ${rec.source_kind}/${rec.source_id} type=${JSON.stringify(rec.type)} themes=${JSON.stringify(rec.themes)} bucket=${rec.status_bucket}`);
    }
    // Retain the editorial primary CTA and merge the producer's typed links.
    const links = (rec.deployment ?? []).filter((/** @type {any} */ d) => d.role && d.url);
    w.deployment = mergeDeployments(w.deployment, links).map(d => {
      const link = links.find((/** @type {any} */ l) => l.url === d.url);
      return link ? { ...d, role: link.role } : d;
    });
    // No endeavor lists its code: the rule runs after the links are merged, so
    // neither the producer nor a scaffold can bring a repository back.
    report.push(...withoutEndeavorCode(w));
    // Nor does any card keep a link a visitor cannot open, wherever it came from.
    report.push(...withoutClosedLinks(w, closed));
    // Dates the emergence and the validator need. Each fallback is named.
    if (w.created == null) {
      w.created = w.conceived ?? w.last_updated ?? date;
      report.push(`created fell back to ${w.created === date ? 'the import date' : 'another date'} (${w.created}): ${w.id}`);
    }
    if (w.last_updated == null) w.last_updated = w.created;
    if (w.conceived == null && w.status !== 'archived') {
      w.conceived = w.created;
      report.push(`conceived fell back to created (${w.created}): ${w.id}`);
    }
  }

  /**
   * Resolve a producer id among the final catalog's works that can answer to
   * it (review F2, pass 2): none is null, for the caller to clear and report;
   * several stop the import unless an alias settled the bare id.
   * @param {string} raw @param {string} what @param {(w: any) => boolean} eligible @returns {string | null}
   */
  const resolveAmong = (raw, what, eligible) => {
    const pool = candidatesOf(raw).filter((r) => eligible(byId.get(r.id)));
    return pool.length === 0 ? null : settle(pool, raw, what);
  };
  for (const w of works) {
    for (const r of w.relationships ?? []) {
      if (r.articulated_in == null || typeof r.articulated_in === 'string') continue;
      const { ref, what } = r.articulated_in;
      r.articulated_in = resolveAmong(ref, what, (x) => (x.media ?? []).includes('writing'));
      if (r.articulated_in == null) report.push(`cleared articulated_in ${ref} (no writing answers to it): ${w.id} -> ${r.target} (${r.type})`);
    }
  }

  // Every reference reconciled against the final membership (review F3): an
  // edge whose target left is dropped; an edge whose articulating essay left,
  // or is not a writing, keeps itself and loses the annotation. Each is named.
  for (const w of works) {
    w.relationships = (w.relationships ?? []).filter((/** @type {any} */ r) => {
      if (byId.has(r.target)) return true;
      report.push(`dropped edge (target not in the catalog): ${w.id} -> ${r.target} (${r.type})`);
      return false;
    }).map((/** @type {any} */ r) => {
      if (r.articulated_in == null) return r;
      const essay = byId.get(r.articulated_in);
      if (essay && (essay.media ?? []).includes('writing')) return r;
      report.push(`cleared articulated_in ${r.articulated_in} (${essay ? 'not a writing' : 'not in the catalog'}): ${w.id} -> ${r.target} (${r.type})`);
      return { ...r, articulated_in: null };
    });
  }

  // peak_of is local editorial: it stands only while it still names a sibling
  // peak in the work's own range under Keisaku's classification.
  for (const w of works) {
    if (w.peak_of == null) continue;
    const anchor = byId.get(w.peak_of);
    const why = !anchor ? 'its anchor is not in the catalog'
      : w.peak !== 'sub-peak' ? `${w.id} is not a sub-peak`
        : anchor.family !== w.family ? 'the anchor is in another range' : null;
    if (why) {
      report.push(`cleared peak_of ${w.peak_of}: ${w.id} (${why})`);
      w.peak_of = null;
    }
  }

  // House style pass — prose surfaces only.
  for (const w of works) chicagoWork(w);

  // Families: Keisaku's block decides which ranges exist and their summits;
  // the overlay (else the local block) keeps the editorial prose, colour and
  // nesting, matched by id. A child range keeps its parent only while the
  // parent is still a range.
  const editorial = overlay.families ?? local.families ?? [];
  const families = (pub.families ?? []).map((/** @type {any} */ f) => {
    const ed = editorial.find((/** @type {any} */ e) => e.id === f.id);
    if (!ed?.description) report.push(`family has no description: ${f.id}`);
    const parent = ed?.parent != null && (pub.families ?? []).some((/** @type {any} */ p) => p.id === ed.parent) ? ed.parent : null;
    const links = { id: `range ${f.id}`, deployment: mergeDeployments(ed?.deployment ?? [], f.deployment) };
    report.push(...withoutClosedLinks(links, closed));
    const { deployment } = links;
    // The summit resolves among the range's own members (review F2) and must be one of them (F3).
    const peakId = f.peak_id == null ? null : resolveAmong(f.peak_id, `the summit of ${f.id}`, (w) => w.family === f.id);
    if (f.peak_id != null && peakId == null) {
      report.push(`cleared the summit of ${f.id}: no member of the range answers to ${f.peak_id}`);
    }
    return {
      id: f.id,
      name: f.name,
      closeness: f.closeness,
      peak_id: peakId,
      parent,
      description: chicago(ed?.description ?? null),
      color: ed?.color ?? null,
      ...(deployment.length > 0 && { deployment }),
    };
  });
  const kept = new Set(families.map((/** @type {any} */ f) => f.id));
  for (const e of editorial) {
    if (!kept.has(e.id)) report.push(`family retired (not in the export): ${e.id}`);
  }

  const doors = pub.doors.map((/** @type {any} */ d) => ({
    id: d.id,
    number: d.number,
    name: d.name,
    intro: typeof d.intro === 'string' ? chicago(d.intro) : d.intro,
  }));

  /** @type {any} */
  const data = {
    ...local,
    document: {
      ...local.document,
      purpose: chicago(local.document?.purpose),
      last_updated: date,
    },
    type_vocabulary: pub.type_vocabulary,
    theme_vocabulary: pub.theme_vocabulary,
    theme_labels: pub.theme_labels,
    status_bucket_vocabulary: pub.status_bucket_vocabulary,
    doors,
    families,
    works,
  };
  delete data.work_groups;
  report.push(`counts: in ${counts.in} · kept ${counts.kept} · dropped ${counts.dropped} · scaffolded ${counts.scaffolded} · ` +
    `authored ${counts.authored} · importance defaulted ${counts.defaulted} · out ${works.length}`);
  return { data, report, counts };
}

/* v8 ignore start -- CLI entry guard: exercised by humans, not the unit suite.
   The merge logic above is what the tests cover. */
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const publicPath =
    process.argv[2] ?? join(ROOT, '..', 'keisaku', 'aggregate', 'public.json');
  const bytes = readFileSync(publicPath);
  const checksum = createHash('sha256').update(bytes).digest('hex');
  /** @type {any} */ // JSON.parse is untyped by nature; validated downstream.
  const local = JSON.parse(readFileSync(join(ROOT, 'works.json'), 'utf8'));
  /** @type {any} */
  const pub = JSON.parse(bytes.toString('utf8'));
  /** @type {any} */
  const overlay = JSON.parse(readFileSync(join(ROOT, 'metadata', 'corpus-overlay.json'), 'utf8'));

  const { data, report } = buildWorksNext(local, pub, overlay, { checksum });
  const outPath = join(ROOT, 'works.next.json');

  for (const line of report) console.log(line);
  console.log(`\n${data.works.length} works, ${data.families.length} families, ${data.doors.length} doors -> ${outPath}`);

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
