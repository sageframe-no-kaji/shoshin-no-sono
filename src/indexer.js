/**
 * The Indexer — the only component that knows the on-disk shape of works.json.
 *
 * Loads once per page session, builds the derived runtime structures (inverse
 * edge index, settlement weights, membership sets), and exposes a read-only
 * query API. Downstream components (the Cartographer, the Garden Gate, the
 * grid view) query this module and never parse raw catalog JSON.
 *
 * Decisions encoded here are recorded in ho-process/hos/ho-02-the-indexer.md:
 * pure factory with loading separated from construction; symmetric and inverse
 * edge types normalized at build so declaration location is invisible to
 * callers; settlementWeight = ln(sum of documents strengths), 0 when none;
 * throw on referential corruption at construction; no cartographic role
 * semantics (peaks-vs-towns belongs to ho-05).
 */

/**
 * @typedef {Object} RawEdge
 * @property {string} target
 * @property {string} type
 * @property {number | null} [strength]
 * @property {string | null} [articulated_in]
 * @property {string | null} [note]
 */

/**
 * @typedef {Object} Edge
 * @property {string} source
 * @property {string} target
 * @property {string} type
 * @property {number | null} strength
 * @property {string | null} articulated_in
 * @property {string | null} note
 * @property {string} declaredOn The work id the edge is authored on in works.json.
 */

/**
 * @typedef {Object} Deployment
 * @property {string} label
 * @property {string} [role]
 * @property {string | null} url
 */

/**
 * @typedef {Object} Work The runtime shape of a works.json entry (schema.json v4).
 * @property {string} id
 * @property {string} name
 * @property {string | null} native_script
 * @property {string | null} native_translation
 * @property {string | null} hero
 * @property {number} importance
 * @property {string | null} color
 * @property {boolean} [plot] False omits this work from the map while preserving its catalog entry and edges.
 * @property {boolean} featured The door's feature: shown under its door on arrival, leading its section.
 * @property {string[]} media
 * @property {string} door The one door the work is entered by (ho-08.55) — replaces group.
 * @property {number} [sort_order_within_door] Keisaku's rank within the door, where it ranks the work.
 * @property {string[]} [type]
 * @property {string} [source_kind]
 * @property {string} [source_status] Essay status when the local catalog uses a different raw status.
 * @property {string} [source_id]
 * @property {string | null} [status_bucket]
 * @property {string[]} themes
 * @property {string} status
 * @property {string[]} tags
 * @property {string | null} repo
 * @property {string | null} license
 * @property {Deployment[]} deployment
 * @property {string | null} tech_stack
 * @property {string | null} publication_date
 * @property {string | null} outlet
 * @property {number | null} word_count
 * @property {string | null} embed_url
 * @property {string | null} personal_stake
 * @property {string} created
 * @property {string} conceived Origin date — when the idea entered (ho-07.1). The rise moment in the ho-07.2 emergence animation. Required for non-archived works.
 * @property {string} [named] Later-naming date — set only when a work was named after it was conceived (ho-07.1). The pulse moment in ho-07.2; absent for conceived-and-named-together works.
 * @property {string} last_updated
 * @property {string} short_description
 * @property {string[]} substantive_description
 * @property {RawEdge[]} relationships
 * @property {{ preview: { url: string, alt: string } | null, gallery: Array<{ url: string, alt: string, caption?: string | null }> }} images
 * @property {string | null} [family] Family (range) membership — schema v5. At most one; null/absent = rangeless.
 * @property {'peak' | 'sub-peak' | null} [peak] Role within the family — 'sub-peak' draws nested against its anchor.
 * @property {string | null} [peak_of] v5.1 — the sibling peak a sub-peak nests against when it is not the family's peak_id.
 * @property {number | null} [ordinal] v5.2 — practitioner-ruled emergence sequence (never re-derive from dates).
 */

/**
 * @typedef {Object} Family A named range — schema v5/v5.1 `families` entry.
 * @property {string} id
 * @property {string} name
 * @property {Deployment[]} [deployment]
 * @property {'bonded' | 'shared-code' | 'suite' | 'kindred'} closeness
 * @property {string | null} peak_id The family's summit work; null for peer families.
 * @property {string | null} parent A range within a range — one level deep.
 * @property {string | null} description Range-level verso prose.
 * @property {string | null} color Beacon color for the range; null until the color pass.
 */

/**
 * @typedef {Object} Door One of the ways into the catalog (ho-08.55), from Keisaku's export.
 * @property {string} id
 * @property {number} number
 * @property {string} name
 * @property {string | null} intro
 */

/**
 * @typedef {Object} CatalogData
 * @property {Work[]} works
 * @property {Door[]} doors
 * @property {Record<string, string>} [type_vocabulary]
 * @property {Record<string, string>} [theme_labels]
 * @property {Record<string, string>} [status_bucket_vocabulary]
 * @property {Record<string, string>} theme_vocabulary
 * @property {Family[]} [families] Schema v5 ranges — optional so pre-v5 fixtures stand.
 */

/** Symmetric types are stored once on either endpoint; the index mirrors them. */
const SYMMETRIC_TYPES = new Set(['paired_with', 'companion_to']);

/**
 * Outlet text → the work that IS that venue (ho-08.1 Decision 2, built in
 * ho-08.2). `outlet` is free text in works.json; this table is the one place
 * it is read, so the rest of the system asks `venue()` / `venueWorks()` and
 * never sees the string. An outlet that is not listed here (atmarcus.net,
 * LinkedIn, Pinkteaming) has no venue work and answers null. When keisaku
 * delivers the venue as an id, this table is swapped for the field and no
 * caller changes.
 * @type {Record<string, string>}
 */
const VENUE_BY_OUTLET = {
  'Substack — Constructive Interference': 'constructive-interference',
  Medium: 'medium-outlet',
};

/**
 * The order of works within a door (ho-08.55 Decision 2): featured first, the
 * highest importance leading among them; then ranked works by
 * `sort_order_within_door`, ahead of unranked ones; then name, A–Z.
 * @param {Work} a @param {Work} b @returns {number}
 */
export function doorOrder(a, b) {
  if (a.featured !== b.featured) return a.featured ? -1 : 1;
  if (a.featured && a.importance !== b.importance) return b.importance - a.importance;
  const ra = a.sort_order_within_door;
  const rb = b.sort_order_within_door;
  if (ra != null || rb != null) {
    if (ra == null) return 1;
    if (rb == null) return -1;
    if (ra !== rb) return ra - rb;
  }
  // Fixtures may omit a name; the id keeps the order total.
  return (a.name ?? a.id).localeCompare(b.name ?? b.id, 'en');
}

/** Where code lives, not a work: source hosts and container registries. */
const CODE_HOSTS = new Set(['github.com', 'www.github.com', 'ghcr.io', 'docker.io', 'hub.docker.com', 'quay.io']);

/**
 * Is this link to a work's code — a repository or a container image — rather
 * than to the work itself? Read from its host (Andrew's ruling, 14 December
 * 2026: a work's main link is its own site, not its code).
 * @param {{ url: string | null }} d @returns {boolean}
 */
export function isCodeLink(d) {
  if (!d.url) return false;
  try {
    return CODE_HOSTS.has(new URL(d.url).hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * The page an address names, so two ways of writing one address are known for
 * one: no scheme, `www.`, `.html`, closing slash or fragment.
 * @param {string} url @returns {string}
 */
const pageOf = (url) => url.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/#.*$/, '').replace(/\/+$/, '').replace(/\.html$/, '');

/** Publishers known by a name other than their host. */
const PUBLISHERS = /** @type {const} */ ([['substack.com', 'Substack'], ['medium.com', 'Medium'], ['linkedin.com', 'LinkedIn']]);

/**
 * Where a page is published, from its own host: "Substack", "Medium", or the
 * host itself ("atmarcus.net"). Null for an address that does not parse.
 * @param {string} url @returns {string | null}
 */
export function publisherOf(url) {
  let host;
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
  return PUBLISHERS.find(([domain]) => host === domain || host.endsWith(`.${domain}`))?.[1] ?? host;
}

/**
 * Is this work a piece of writing, rather than the publication that carries
 * it? Constructive Interference and Medium are typed writing too (Andrew, 17
 * December 2026), and are publications: records the catalog holds of itself
 * (`source_kind` "catalog"), where every piece comes from a source of its
 * own, an essay or a repository.
 * @param {Work} work @returns {boolean}
 */
export const isPiece = (work) => (work.type ?? []).includes('writing') && work.source_kind !== 'catalog';

/**
 * Summits an owner has ruled where the catalog names none (`peak_id` null):
 * the family id → its summit's work id. Sageframe is the summit of its range
 * (session 14 decisions, Ruling 3, 12 December 2026). When Keisaku carries the
 * family's `peak_id`, the entry is retired and no caller changes.
 * @type {Readonly<Record<string, string>>}
 */
export const RULED_SUMMITS = Object.freeze({ sageframe: 'sageframe' });

/**
 * A relation in plain words (ho-08.58 Decision 2), as a work's card shows it:
 * what the OTHER work is to the card's work. `out` reads an edge declared from
 * the card's work to the other; `in` reads one from the other to it. A writing
 * that argues for a work is "the essay that argues for it", as on the board.
 * @type {Record<string, { out: string, in: string, inWriting?: string }>}
 */
export const RELATION_WORDS = Object.freeze({
  paired_with: { out: 'paired with', in: 'paired with' },
  companion_to: { out: 'its companion', in: 'its companion' },
  argues_for: { out: 'what it argues for', in: 'argues for it', inWriting: 'the essay that argues for it' },
  documents: { out: 'what it writes about', in: 'writes about it', inWriting: 'an essay about it' },
  validates: { out: 'what it validates', in: 'validates it' },
  descends_from: { out: 'what it descends from', in: 'descends from it' },
  operationalizes: { out: 'what it puts into practice', in: 'puts it into practice' },
  uses_pedagogy_of: { out: 'whose teaching it uses', in: 'uses its teaching' },
  succeeded_by: { out: 'its successor', in: 'its predecessor' },
});

/**
 * The plain words for an edge type the table does not hold: its name, spaced.
 * @param {string} type @returns {string}
 */
const looseWords = (type) => type.replace(/_/g, ' ');

/**
 * Fold text for search: lower case, accents off (Pālana answers "palana",
 * Hōzō "hozo"), and the joiners of tags and labels (`semantic-search`,
 * `human/AI`) read as spaces.
 * @param {string} text @returns {string}
 */
export function foldForSearch(text) {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[-_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Fetch and parse works.json. The only I/O in the module — construction itself
 * is pure so the index is testable from fixtures. "Hot reload" during
 * development is re-fetch, re-construct, re-assign (a page refresh).
 * @param {string} [url]
 * @returns {Promise<CatalogData>}
 */
export async function loadWorks(url = './works.json') {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load ${url}: HTTP ${res.status}`);
  return res.json();
}

/** Project the catalog onto selected works while keeping their recorded weights.
 * @param {CatalogData} data
 * @param {ReadonlySet<string>} ids
 * @returns {CatalogData}
 */
function selectWorks(data, ids) {
  const works = data.works.filter(w => ids.has(w.id));
  const kept = new Set(works.map(w => w.id));
  const usedFamilies = new Set(works.map(w => w.family));
  const families = data.families ?? [];
  for (const family of families) {
    if (usedFamilies.has(family.id)) usedFamilies.add(family.parent);
  }
  return {
    ...data,
    works: works.map(w => ({
      ...w,
      peak_of: w.peak_of && kept.has(w.peak_of) ? w.peak_of : null,
      relationships: w.relationships.filter(edge => kept.has(edge.target)).map(edge =>
        edge.articulated_in && !kept.has(edge.articulated_in) ? { ...edge, articulated_in: null } : edge),
    })),
    families: families.filter(family => usedFamilies.has(family.id)).map(family =>
      family.peak_id && !kept.has(family.peak_id) ? { ...family, peak_id: null } : family),
  };
}

/**
 * Build the index over parsed catalog data and return the read-only query API.
 * Construction is eager — every derived structure is computed here, which is
 * also what lets referential corruption surface immediately as a throw.
 * @param {CatalogData} data
 * @param {ReadonlySet<string>} [selection]
 */
export function createIndexer(data, selection) {
  if (selection) data = selectWorks(data, selection);
  const allWorks = data.works;
  /** @type {Map<string, Work>} */
  const byId = new Map(allWorks.map((w) => [w.id, w]));

  // Referential integrity — fail loudly at construction. The validator and
  // (later) the build pipeline make this unreachable; if it happens anyway the
  // data is corrupted in a way the practitioner must see immediately.
  for (const w of allWorks) {
    for (const r of w.relationships) {
      if (!byId.has(r.target)) {
        throw new Error(`Indexer: dangling relationship target ${w.id} -> ${r.target} (${r.type})`);
      }
      if (r.articulated_in != null && !byId.has(r.articulated_in)) {
        throw new Error(
          `Indexer: dangling articulated_in ${w.id} -> ${r.target}: ${r.articulated_in}`,
        );
      }
    }
  }

  // The family (range) system — schema v5/v5.1. Same posture as relationships:
  // referential corruption throws at construction. The validator makes these
  // unreachable for the shipped catalog; fixtures without a families block are
  // fine (works then must not claim one).
  const allFamilies = data.families ?? [];
  /** @type {Map<string, Family>} */
  const familyById = new Map(allFamilies.map((f) => [f.id, f]));
  for (const f of allFamilies) {
    if (f.peak_id != null && !byId.has(f.peak_id)) {
      throw new Error(`Indexer: family ${f.id} names a dangling peak_id ${f.peak_id}`);
    }
    if (f.parent != null) {
      const parent = familyById.get(f.parent);
      if (!parent) throw new Error(`Indexer: family ${f.id} names a dangling parent ${f.parent}`);
      if (parent.parent != null) {
        throw new Error(`Indexer: family nesting is one level — ${f.id} → ${f.parent} → ${parent.parent}`);
      }
    }
  }
  /** @type {Map<string, Work[]>} */
  const familyMembers = new Map();
  for (const w of allWorks) {
    if (w.family == null) continue;
    if (!familyById.has(w.family)) {
      throw new Error(`Indexer: ${w.id} claims a dangling family ${w.family}`);
    }
    if (w.peak_of != null) {
      const anchor = byId.get(w.peak_of);
      if (!anchor || anchor.family !== w.family) {
        throw new Error(`Indexer: ${w.id} peak_of ${w.peak_of} is not a sibling in ${w.family}`);
      }
    }
    familyMembers.set(w.family, [...(familyMembers.get(w.family) ?? []), w]);
  }

  // Normalized edge list. Symmetric types mirror to both endpoints; `succeeds`
  // declarations convert to canonical `succeeded_by` with direction flipped.
  /** @type {Edge[]} */
  const edges = [];
  for (const w of allWorks) {
    for (const r of w.relationships) {
      const base = {
        type: r.type,
        strength: r.strength ?? null,
        articulated_in: r.articulated_in ?? null,
        note: r.note ?? null,
        declaredOn: w.id,
      };
      if (r.type === 'succeeds') {
        // "A succeeds B" ≡ "B succeeded_by A" — store canonical direction only.
        edges.push(Object.freeze({ ...base, type: 'succeeded_by', source: r.target, target: w.id }));
      } else {
        edges.push(Object.freeze({ ...base, source: w.id, target: r.target }));
        if (SYMMETRIC_TYPES.has(r.type)) {
          edges.push(Object.freeze({ ...base, source: r.target, target: w.id }));
        }
      }
    }
  }

  /** @type {Map<string, Edge[]>} */
  const outgoing = new Map();
  /** @type {Map<string, Edge[]>} */
  const incoming = new Map();
  for (const e of edges) {
    const out = outgoing.get(e.source) ?? [];
    out.push(e);
    outgoing.set(e.source, out);
    const inc = incoming.get(e.target) ?? [];
    inc.push(e);
    incoming.set(e.target, inc);
  }

  // Settlement weights: ln(1 + sum of documents-edge strengths) per work. The
  // +1 keeps a single strength-1 documentation distinct from no documentation
  // at all (ln(1) = 0 conflated them), and gives 0 naturally for works with no
  // documents edges (legitimately the case for some writing — see ho-01
  // surfacings). Level mapping (hamlet→city) belongs to ho-07.
  // PROVISIONAL (practitioner-flagged): the scaling family is not final. ho-07
  // re-decides this with the scaling function exposed as a tunable parameter.
  /** @type {Map<string, number>} */
  const settlementWeights = new Map();
  for (const w of allWorks) {
    const sum = (outgoing.get(w.id) ?? [])
      .filter((e) => e.type === 'documents')
      .reduce((acc, e) => acc + (e.strength ?? 0), 0);
    settlementWeights.set(w.id, Math.log(1 + sum));
  }

  // Venues: which work each writing is published through. A venue is not
  // published through itself (Constructive Interference names itself as its
  // outlet), and a table entry whose venue work is absent answers null.
  /** @type {Map<string, string>} */
  const venueOf = new Map();
  /** @type {Map<string, Work[]>} */
  const publishedBy = new Map();
  for (const w of allWorks) {
    const venueId = w.outlet != null ? VENUE_BY_OUTLET[w.outlet] : undefined;
    if (venueId == null || venueId === w.id || !byId.has(venueId)) continue;
    venueOf.set(w.id, venueId);
    publishedBy.set(venueId, [...(publishedBy.get(venueId) ?? []), w]);
  }

  // Membership maps.
  /** @type {Map<string, Work[]>} */
  const byTheme = new Map();
  /** @type {Map<string, Work[]>} */
  const byMedia = new Map();
  /** @type {Map<string, Work[]>} */
  const byStatus = new Map();
  /** @type {Map<string, Work[]>} */
  const byDoor = new Map();
  for (const w of allWorks) {
    for (const t of w.themes) byTheme.set(t, [...(byTheme.get(t) ?? []), w]);
    for (const m of w.media) byMedia.set(m, [...(byMedia.get(m) ?? []), w]);
    byStatus.set(w.status, [...(byStatus.get(w.status) ?? []), w]);
    byDoor.set(w.door, [...(byDoor.get(w.door) ?? []), w]);
  }
  for (const list of byDoor.values()) list.sort(doorOrder);
  const doorsSorted = [...(data.doors ?? [])].sort((a, b) => a.number - b.number);

  /**
   * @param {Edge[]} list
   * @param {string} [edgeType]
   * @returns {Edge[]}
   */
  const filterByType = (list, edgeType) =>
    edgeType == null ? [...list] : list.filter((e) => e.type === edgeType);

  /**
   * Re-express a canonical succeeded_by edge through the `succeeds` alias —
   * same relationship, direction flipped.
   * @param {Edge} e
   * @returns {Edge}
   */
  const asSucceeds = (e) =>
    Object.freeze({ ...e, type: 'succeeds', source: e.target, target: e.source });

  /**
   * Every edge of a symmetric type, once: `[a, b]` id pairs, each sorted, the list in id order.
   * @param {string} type @returns {[string, string][]}
   */
  const symmetricPairs = (type) => {
    /** @type {Map<string, [string, string]>} */
    const pairs = new Map();
    for (const w of allWorks) {
      for (const r of w.relationships) {
        if (r.type !== type) continue;
        const pair = /** @type {[string, string]} */ ([w.id, r.target].sort());
        pairs.set(pair.join('|'), pair);
      }
    }
    return [...pairs.keys()].sort().map((key) => /** @type {[string, string]} */ (pairs.get(key)));
  };

  // Search text (ho-08.57 Decision 4): name, tags, tech stack and themes —
  // each theme by its id and its label. Media is not searched.
  /** @type {Map<string, string>} */
  const searchText = new Map();
  for (const w of allWorks) {
    const themes = (w.themes ?? []).flatMap((t) => [t, data.theme_labels?.[t] ?? '']);
    searchText.set(w.id, foldForSearch([w.name ?? '', ...(w.tags ?? []), w.tech_stack ?? '', ...themes].join(' ')));
  }

  const portfolio = data.type_vocabulary ? {
    types: { ...data.type_vocabulary },
    themes: { ...data.theme_labels },
    buckets: { ...data.status_bucket_vocabulary },
  } : null;

  const api = {
    portfolio,
    /** @param {string} id @returns {Work | undefined} */
    getWork(id) {
      return byId.get(id);
    },

    /**
     * Edges pointing at `id`. Symmetric edges answer from both endpoints;
     * `succeeds` is accepted as an alias of the canonical `succeeded_by`.
     * @param {string} id @param {string} [edgeType] @returns {Edge[]}
     */
    getIncoming(id, edgeType) {
      if (edgeType === 'succeeds') {
        // "X succeeds id" ≡ "id succeeded_by X" — outgoing canonical edges, flipped.
        return (outgoing.get(id) ?? [])
          .filter((e) => e.type === 'succeeded_by')
          .map(asSucceeds);
      }
      return filterByType(incoming.get(id) ?? [], edgeType);
    },

    /**
     * Edges from `id`. Same symmetric and alias semantics as getIncoming.
     * @param {string} id @param {string} [edgeType] @returns {Edge[]}
     */
    getOutgoing(id, edgeType) {
      if (edgeType === 'succeeds') {
        // "id succeeds X" ≡ "X succeeded_by id" — incoming canonical edges, flipped.
        return (incoming.get(id) ?? [])
          .filter((e) => e.type === 'succeeded_by')
          .map(asSucceeds);
      }
      return filterByType(outgoing.get(id) ?? [], edgeType);
    },

    /** @returns {Work[]} */
    works() {
      return [...allWorks];
    },

    /** The doors, ordered by number. @returns {Door[]} */
    doors() {
      return [...doorsSorted];
    },

    /**
     * A door's works in the order its section shows them (ho-08.55 Decision 2):
     * featured works first, the highest importance leading; then the works
     * Keisaku ranks, by `sort_order_within_door`; then name, A–Z.
     * @param {string} doorId @returns {Work[]}
     */
    worksByDoor(doorId) {
      return [...(byDoor.get(doorId) ?? [])];
    },

    /**
     * The work shown under a door on arrival (ho-08.57 Decision 4): its
     * featured work with the highest importance, or null for a door with no
     * feature.
     * @param {string} doorId @returns {Work | null}
     */
    leadFeature(doorId) {
      const first = byDoor.get(doorId)?.[0];
      return first?.featured ? first : null;
    },

    /**
     * The works a search matches, catalog order (ho-08.57 Decision 4). Every
     * word of the query must appear in the work's name, tags, tech stack or
     * themes, folded as `foldForSearch` folds them; a word may be the start of
     * a longer one. A blank query matches every work.
     * @param {string} query @returns {Work[]}
     */
    search(query) {
      const words = foldForSearch(query).split(' ').filter(Boolean);
      return allWorks.filter((w) => {
        const text = /** @type {string} */ (searchText.get(w.id));
        return words.every((word) => text.includes(word));
      });
    },

    /**
     * Where a work goes (ho-08.58 Decision 2): its deployments that carry a
     * link. A work's main link is its own site, not its code (Andrew, 14
     * December 2026, after review): the links that are its own site or demo
     * lead, in the catalog's order, and its repositories and container images
     * (`isCodeLink`) follow, in theirs. A work with only a repository leads
     * with it. The first is the main link: the road shows it, and it heads
     * the card's "Where it goes". Empty for a work with no outside link, or one
     * the catalog does not hold.
     *
     * Two links to one page are one, the first. A piece of writing's link says
     * where it is published, from its own host, "Read on Substack" (Andrew, 15
     * December 2026, ho-08.66); a publication keeps the catalog's words.
     * @param {string} id @returns {Deployment[]}
     */
    links(id) {
      const work = byId.get(id);
      /** @type {Set<string>} */
      const pages = new Set();
      const linked = (work?.deployment ?? []).flatMap((d) => {
        if (!d.url || pages.has(pageOf(d.url))) return [];
        pages.add(pageOf(d.url));
        const publisher = work && isPiece(work) && !isCodeLink(d) ? publisherOf(d.url) : null;
        return [publisher ? { ...d, label: `Read on ${publisher}` } : { ...d }];
      });
      return [...linked.filter((d) => !isCodeLink(d)), ...linked.filter((d) => isCodeLink(d))];
    },

    /**
     * A work's main link: the first of `links(id)`, or null.
     * @param {string} id @returns {Deployment | null}
     */
    mainLink(id) {
      return api.links(id)[0] ?? null;
    },

    /**
     * The range a work is part of (ho-08.58 Decision 2), with its summit where
     * the catalog names one — the family's `peak_id`, when it names a member —
     * or an owner's ruling does (`RULED_SUMMITS`); else no summit. A family
     * with no named summit is a range of peers (schema.json): no member is
     * guessed to lead it. `links` are the family's own destinations, its
     * deployments that carry a link. Null for a rangeless work.
     * @param {string} id @returns {{ family: Family, summit: Work | null, links: Deployment[] } | null}
     */
    rangeOf(id) {
      const familyId = byId.get(id)?.family;
      const family = familyId != null ? familyById.get(familyId) : undefined;
      if (!family) return null;
      const members = familyMembers.get(family.id) ?? [];
      const summitId = family.peak_id ?? RULED_SUMMITS[family.id] ?? null;
      const summit = members.find((m) => m.id === summitId) ?? null;
      const links = (family.deployment ?? []).filter((d) => d.url).map((d) => ({ ...d }));
      return { family, summit, links };
    },

    /**
     * The works related to a work, in both directions, each once, with the
     * relation in plain words (ho-08.58 Decision 2): the edges from it first,
     * then the edges to it, each in catalog order, as the index normalises
     * them — a symmetric edge runs both ways, and `succeeds` is read as its
     * canonical `succeeded_by`. A work reached by two edges keeps the first.
     * @param {string} id @returns {{ work: Work, relation: string, type: string }[]}
     */
    related(id) {
      /** @type {Map<string, { work: Work, relation: string, type: string }>} */
      const seen = new Map();
      /** @param {string} otherId @param {string} type @param {'out' | 'in'} way */
      const add = (otherId, type, way) => {
        const work = byId.get(otherId);
        if (!work || otherId === id || seen.has(otherId)) return;
        const words = RELATION_WORDS[type];
        const writing = (work.type ?? []).includes('writing') || work.media.includes('writing');
        const relation = !words ? looseWords(type) : way === 'in' && writing && words.inWriting ? words.inWriting : words[way];
        seen.set(otherId, { work, relation, type });
      };
      for (const e of outgoing.get(id) ?? []) add(e.target, e.type, 'out');
      for (const e of incoming.get(id) ?? []) add(e.source, e.type, 'in');
      return [...seen.values()];
    },

    /** @param {string} theme @returns {Work[]} */
    worksByTheme(theme) {
      return [...(byTheme.get(theme) ?? [])];
    },

    /** @param {string} media @returns {Work[]} */
    worksByMedia(media) {
      return [...(byMedia.get(media) ?? [])];
    },

    /** @param {string} status @returns {Work[]} */
    worksByStatus(status) {
      return [...(byStatus.get(status) ?? [])];
    },

    /**
     * ln(1 + sum of documents-edge strengths); 0 for works with no documents
     * edges. Provisional scaling — ho-07 re-decides with a tuner.
     * @param {string} workId @returns {number}
     */
    settlementWeight(workId) {
      return settlementWeights.get(workId) ?? 0;
    },

    /**
     * The venue a work is published through, as that venue's work id — or null
     * when it has no outlet, its outlet is not itself a work, or it IS the venue.
     * @param {string} workId @returns {string | null}
     */
    venue(workId) {
      return venueOf.get(workId) ?? null;
    },

    /**
     * The works published through a venue, catalog order (the venue itself
     * excluded). Empty for a work that is not a venue.
     * @param {string} venueId @returns {Work[]}
     */
    venueWorks(venueId) {
      return [...(publishedBy.get(venueId) ?? [])];
    },

    /**
     * Every `paired_with` edge, once: the twin pairs as `[a, b]` id pairs,
     * each sorted, the list in id order (ho-08.4). The edge is symmetric and
     * declared on either endpoint; a pair declared on both is still one pair.
     * @returns {[string, string][]}
     */
    twins() {
      return symmetricPairs('paired_with');
    },

    /**
     * Every `companion_to` edge, once, in the same form as `twins()` (ho-08.4).
     * Between two writings it is a road; between two peaks it seats them side
     * by side — which is the Cartographer's to decide, not the Indexer's.
     * @returns {[string, string][]}
     */
    companions() {
      return symmetricPairs('companion_to');
    },

    /** All families (ranges), catalog order. @returns {Family[]} */
    families() {
      return [...allFamilies];
    },

    /** @param {string} id @returns {Family | undefined} */
    getFamily(id) {
      return familyById.get(id);
    },

    /** Works claiming this family, catalog order. @param {string} familyId @returns {Work[]} */
    familyMembers(familyId) {
      return [...(familyMembers.get(familyId) ?? [])];
    },

    /** Child ranges of a parent range, catalog order. @param {string} familyId @returns {Family[]} */
    familyChildren(familyId) {
      return allFamilies.filter((f) => f.parent === familyId);
    },

    /**
     * The id of the writing that articulates the given edge, or null.
     * @param {string} fromId @param {string} toId @param {string} type
     * @returns {string | null}
     */
    articulatesEdge(fromId, toId, type) {
      const e = api.getOutgoing(fromId, type).find((x) => x.target === toId);
      return e?.articulated_in ?? null;
    },
  };

  return Object.freeze(api);
}
