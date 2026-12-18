---
created: 2026-12-17
type: design-note
project: shoshin-no-sono
title: How the classification works, and what is still open
status: living
---

# How the classification works, and what is still open

From a talk with Andrew on 17 December 2026, at the end of ho-09. It began with one question: Human/AI Collaboration is a door and a theme, "is that a problem?" He had the changes below made, and means to come back: "I can fight with the logic later." This is where that starts.

The counts are of the 74 works the site listed on that day.

## The three questions

| Group | It asks | A work has | Where the chips are |
|---|---|---|---|
| **Door** | Which broad category does it live in? | exactly one | in the column, on Search |
| **Type** | What kind of thing is it? | one, sometimes two; three works have none | under the map |
| **Theme** | What is it about? | up to three; four writings have none | under the map |

Andrew: "The idea is that the doors are the broad categories of projects."

## How chips combine

- **Chips of one group add.** Craft or Care: 27 works.
- **Chips of different groups narrow.** Craft and Instrument: 4 works (Kanyō, Destructive Interference, Kiku, audiobook-qc), out of 23 about craft and 11 instruments.
- The first chip pressed always narrows, because it starts from everything.
- The map and the index follow the same rule (`src/filter.js`). Words typed in the search narrow the index alone.

## Names that appear twice

| Name | Door | Other group | In both | Why they differ |
|---|---|---|---|---|
| Human/AI Collaboration | 8 | theme, 18 | 8 | The door holds what is mainly about it; the theme adds ten works that touch on it, Ho System and Dandori among them |
| Method | 8 | type, 6 | 2 | The door is Ho System, Dandori, and the guides and structures around them. The type also finds four works behind Human/AI Collaboration: Pink Teaming, Destructive Interference, Superposition, Impedance |
| Writing | 27 | type, 27 | 26 | The door has Aspirational Intelligence, which has no type. The type has the Pink Teaming manifesto, which lives behind Human/AI Collaboration |

The Human/AI pair now has a rule that can be said in a sentence: every work behind the door carries the theme. Method has no such rule, and is the weakest of the three.

## Ruled on 17 December

- **The door chips stay, in Search only, and are labelled "Door".** Without the label they read as more themes.
- **The Human/AI Collaboration theme keeps its name.** "Working with AI" was proposed and withdrawn, once Shodō carried the theme and the two lists stopped disagreeing.
- **Shodō** stays behind the Human/AI Collaboration door, which it leads. Its themes are human/AI collaboration, knowledge and sovereignty; continuity was dropped. It is software too, as Voice DNA and Kiku are: the door says what it is for, and its type, instrument, what it is.
- **Constructive Interference** is typed instrument and writing, so the capital stays on the map under either. **Sageframe on Medium** is writing. Both remain publications, and not single pieces of writing.
- **Aspirational Intelligence** has no type. Andrew: it is art, "just weird", and can stay so for now; "more art comes later".
- **Site** stays as it is. It finds one work, atmarcus.net. Blueprint for Creativity, Alone Together and Maitri Massage have websites too, and are typed endeavor.

## Open

None of these is decided.

1. **Is Shodō software?** Andrew: "shodo is software, not sure why its not there." Behind the Software door it would be one of 28, led by Pālana, and Human/AI Collaboration would need another lead. The wider question is whether a door says what a thing is or what it is for. Software says the first, and Human/AI Collaboration the second.
2. **Method as a door and as a type.** Rename one, give them a rule as Human/AI has, or let the label be enough.
3. **Writing as a door and as a type.** Nearly the same list twice. Is the type needed?
4. **Site as a type.** It finds one work, and a visitor who presses it may expect all four.
5. **Art.** A type, a theme, or a door, when there is more of it.
6. **Works with no type:** The Resonance Field, Pink Teaming Reading Instrument, Aspirational Intelligence. No type chip ever finds them, and all but the last may simply be missing one.
7. **Writings with no theme:** both pieces of "I Knew the Exact Day I'd Get Dumber", "You Don't See Yourself in a Lathe", and the essay "Pink Teaming". No theme chip finds them.
8. **Does the page explain itself?** Nothing on it says that chips of one group add and that groups narrow. The "i" notes beside Type and Theme are the place, and Door has none.

## Relationships to add

Proposed on 17 December 2026, during the talk on a map that can be clicked: 35 of the 78 works had no relationship, so pointing at one of them could mark nothing but itself. None of these is in `works.json` yet. They will move places on the map, so they are their own change.

**Confirmed by Andrew, 17 December:**

| Work | Relationship | To |
|---|---|---|
| Keisaku | companion to | Ho System: it reads the Kamae documents and the session summaries |
| Keisaku | companion to | Jikidō: it serves as a plugin there |
| sageframe-mcp | companion to | Sageframe Config |
| Walking the Rhizome (2002) | companion to | Thresholds 26 (2002) |
| The Notebook Remembers | documents | Shodō: the instrument in the essay is Shodō |
| You Don't See Yourself in a Lathe | argues for | Sageframe Harness. Not Shodō: the piece is "pure human/AI collaboration" (Andrew, 18 December) |

**This site should be a work in the catalog** (Andrew, 18 December: "I think"), deeply related to Keisaku, which feeds it, and to Ho System, under which it was built. Proposed: Keisaku companion to Shoshin no Sono, and a relationship to Ho System whose word is open: "validates" was proposed and refused (Andrew, 18 December). Companion to is proposed in its place, after his "they feed each other … spiral or cyclical rather than linear". It already has a record: `.keisaku.json` in this repository (themes knowledge and attention, importance 6) and an entry in `metadata/corpus-overlay.json`. It is not in `works.json`; what leaves it out has not been looked for. Its door is Human/AI Collaboration or Software, "prob software" (Andrew, 18 December). Its type waits on Art: "It's really art that is utility, method, site, reference", about agency, craft, human/AI collaboration, knowledge and sovereignty. "I think we need to add ART soon." That raises open question 5. His own account of the site is in `ho-process/pre-work/shoshin-card-and-about/shoshin-in-andrews-words.md`, which is not tracked.

**It was conceived on 6 October 2025** (Andrew, 18 December: "It's October, 100%"), when it was first named. The record said 18 May 2026.

**The name of the new type and door is open** (Andrew, 18 December). It will hold this site, photography, architecture, performance and more, and it will be a door as well as a type. "Art is too poofy, craft is too crunchy", and Craft is already a theme. **Ruled, 18 December: the door is Studio and the type is piece** ("Studio and Piece are great"), after his own "as much of an art piece as anything else". Not built: a new door and a new type are changes to Keisaku, to the import and to the page. This site goes behind Studio as a piece. Aspirational Intelligence moves from Writing to Studio, as a piece (Andrew, 18 December: "yes").

**Pink Teaming and the Pink Teaming manifesto are two works** (Andrew): "The manifesto is the manifesto. The site is an experience and includes additional writing and the pink reader experience." The manifesto is companion to Pink Teaming. Pink Teaming's own description calls it "The Pink Teaming manifesto", and should say what the site is.

**Kanjō does not descend from Shodō** (Andrew): related in idea, and quite different. No relationship.

**Read from the catalog's own text. Approved by Andrew, 18 December ("they are all correct"), all but one:** Shodō is not companion to Constructive Interference: "I don't think that is true in the way I think about it any more." Shodō's card still calls it "a core instrument of the Constructive Interference program", and should be looked at.

| Work | Relationship | To |
|---|---|---|
| Kanyō viewer | companion to | Kanyō |
| ZFS, Actually | operationalizes | *, Actually |
| job-search-engine | companion to | Sumi (resume-engine) |
| Sageframe on Medium | companion to | Constructive Interference |
| Sutra, Voice DNA, Impedance, Destructive Interference | companion to | Constructive Interference |
| Superposition | operationalizes | Destructive Interference |
| Sharibako | companion to | Pālana, and Forteller |
| The Resonance Field | companion to | atmarcus.net |
| "I Knew the Exact Day I'd Get Dumber", LinkedIn short | companion to | the full essay |
| The Notebook Remembers | responds to | Thinking Outside the Skull |
| Three Hours | documents | Kanyō, strength 2 |
| Ho System | descends from | Sageframe |

Left without a relationship, because none was found in what the catalog says: the Fulbright statement, the Eureka talk, Maitri Massage, Alone Together, Blueprint for Creativity, The Wrong Rand, The Bootstrapper's Catch-22, Everybody Is Making Out with AI, Hanko, Hitoiki, pptx-builder, vine-search, Kanjō.

## Where it is kept

- **Keisaku is the source:** doors, types and themes come from there in its public export, and `scripts/build-works-next.mjs` brings them in. A change made only in `works.json` is lost at the next import.
- A repository's types and themes are in its own `.keisaku.json` or in Keisaku's `glean.yaml`. A publication's type is in `catalog_types` in `glean.yaml`, which is new and, on 17 December, on Keisaku's branch `catalog-types`, not merged. No import until it is.
- The rulings that shipped are in `ho-process/hos/ho-09-the-chips-and-the-map.md`, Decision 8.
