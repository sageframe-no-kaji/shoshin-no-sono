---
created: 2026-07-17
type: sprint-tracker
project: shoshin-no-sono
status: living
---

# Sprint to Publish — punch list

Living tracker for the run from the corpus-inject merge to v1.0. Order is build
order. This file is hot and subordinate: the K6 state memory and the K4
overview win every conflict. Check items off as they land; strike nothing —
if an item dies, say so inline and why.

## 1. The Range (closes ho-08) — NEXT UP

- [ ] **Succession-carrier Think** — families now claim the massif / shared-ridge /
      named-range / scattered-hills vocabulary; decide which of session 4's four
      candidates succession takes instead (placement pull, tapered-spur field
      primitive, roads/trails, rivers). Gates session 10.
- [ ] **Session 10 design** — how does a range draw? Prompt authored at
      `design/claude-design/session-10-family-ranges.md`, composed against the
      four real test cases (Kanyō, Kekkai, Kṣetra-Ops, Sageframe).
- [ ] **`paired_with` twin-peaks call** — the last unmet "done means" bullet of ho-08.
- [ ] **Implementation** — `src/emergence.js` consumes ordinal-else-conceived
      (still keys on `conceived`); range grouping and placement pull; the CI
      mountain's city; the monastery mark on pink-teaming; beacon color per
      range (`families[].color` currently null).
- [ ] **ho-08 close** — sweep the parked edge cases (route-over-islet,
      drowned-works-under-filter, road weight × settlement size) into the close
      or explicitly park them further.

## 2. The Verso (ho-08.5)

- [ ] **Verso register design session** (session 11) — typography, density, how a
      member roll reads. Much lighter than the face sessions: type and layout only.
- [ ] **Author the ho-08.5 per-ho doc** — content spec is the practitioner's draft:
      top-to-bottom the way the territory is organized. *The Ranges* (all ten:
      closeness, portfolio-register description, member roll — summit with amber
      beacon, peaks, sub-peaks with anchors; nesting shown; every name links to
      its canonical home; bar = height; left number = emergence position) →
      *Standing Alone* (the rangeless mountains, Pink Teaming at 8 leading) →
      *The Towns* (every essay with its roads: documents with strength-graded
      amber dots, argues_for).
- [ ] **Build** — gazetteer + legend + survey notes/colophon, all from Indexer
      queries; retire the grid (supersedes ho-03's surface, forward-only).

## 3. Interaction layer (ho-09) — ties front and back

- [ ] Click-through from map marks to canonical homes.
- [ ] Card overlays; "read more" resolves to gazetteer anchors on the verso.
- [ ] The flip — the gesture that turns the map over and back.

## 4. The Chrome

- [ ] Design discussion: what page/frame holds shoshin at sageframe.net — if any.
      New scope, not in the Kamae chain; small.

## 5. Mobile (ho-13, pulled forward of authoring)

- [ ] Decorative cartography on narrow viewports; tap drops into the verso;
      URL state preserved. Required for v1 — practitioner ruled 2026-07-17.

## 6. "How it works" page

- [ ] New ho to author: walkthrough with live slider examples and code.
      Practitioner has samples to show. The one item that may trail publication
      without cost.

## 7. Publish

- [ ] **Record the replan decision** — Phase 3 (Steward/Scribe/Founder,
      ho-10–12.5) deferred to v1.5; the keisaku corpus pipeline did the
      hydration job Phase 3 existed for. Decided out loud, recorded in K6 and
      at the K4 phase-2 checkpoint entry.
- [ ] **Accessibility floor** — decide what of ho-14 ships in v1 (the verso is
      already the screen-reader surface; that carries much of it).
- [ ] **README Kamae-3 pass** — still describes the grid (queued since ho-08.5
      insertion).
- [ ] **Deploy pipeline** — Cloudflare Pages + domain (deferred since the ho-03
      era; sageframe-dharma account? — decide at setup).
- [ ] **Merge `labs` → `main`, v1.0** (ho-16's moment, pulled forward).
