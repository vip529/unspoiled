# Unspoiled: System Design

Companion to PLAN.md. Two corpora, one pipeline: Sherlock Holmes for development, the
Mahabharata for the demo video.

## 1. The Product In One Line

A spoiler-locked, live-evolving reader for giant sagas: SubQ Savant reads the whole corpus in one
4M-token pass at compile time, and the app physically truncates the text at runtime so answers,
graphs and dossiers stay within the reader's progress.

## 2. Two-Corpus Strategy

| Corpus | Size | Role | Why |
|---|---|---|---|
| Sherlock Holmes | ~810k tokens | Development and UI iteration | Fast compile, small cast, familiar callbacks, easy to eyeball correctness |
| Mahabharata | ~3.09M tokens | Demo video and benchmark | Shows the 4M window doing work no RAG or small-context model can match |

Both produce the same `universe.json` shape. The web app takes a corpus id, so switching is a
config change, not a code change. The demo video runs on Mahabharata, so we do a dress rehearsal
on it before recording: graph density, redaction labels and benchmark questions must be tuned
for that corpus, not just Sherlock.

## 3. End-To-End Data Flow

```
corpora/<corpus>/*.txt
        |
        v
[ingest]  chapters split, normalized, token counted, hashed
        |
        v
units.jsonl   (index, label, text, tokens, sha256)
        |
        v
[world compiler]  ONE request containing every unit
        |
        v
raw universe JSON  (Savant, 4M context)
        |
        v
[grounding verifier]  quote + unit check --> repair prompt (max 2)
        |
        v
[spoiler auditor]  future citations, checkpoint sampling --> rewrite/redact
        |
        v
universe.json  +  manifest.json
        |
        +--> .unspoiled/cache/<sha256>.json   (content addressed)
```

Runtime:

```
browser (React)
  |-- scrubber:      sliceAtUnit(universe, n)          pure, no network
  |-- reader:        GET /api/unit/:n
  |-- ask / recap:   POST /api/ask { n, question }
                          |
                          v
                  server: corpus.units.slice(0, n + 1)
                          |
                          v
                  SubQ Savant 4M --> answer with [UNIT X] citations
                          |
                          v
                  server strips any citation with X > n
```

## 4. Unit Model And Token Math

A unit is the smallest spoilable step: a chapter for books, an episode for subtitles.

- Sherlock: story level for the 56 shorts, chapter level for the 4 novels, roughly 150 units.
- Mahabharata: section level in the Ganguli translation, roughly 1,500 to 2,000 units. We tune
  the splitter so a unit is about 800 to 2,000 tokens and the scrubber still feels granular.

Budget: compile input = corpus (2.5M) + prompt (about 2k), fits in 4M. Runtime Q&A at unit N is
at most the same 2.5M slice plus a question, so also fits. Guard at 3.6M: refuse and summarize
older units if a future corpus exceeds it.

Output is the real risk, not input. The universe JSON is capped by design: 60 characters,
300 edges, 120 mysteries, 80 callbacks, each with short quotes. Target under 250KB.

## 5. Compile Stages

**Stage 1, world extractor.** One request. Every unit is wrapped `[UNIT 12: Adi Parva, Section 4]`
and the system prompt demands strict `UniverseSchema` JSON: characters with `bioAtUnit` entries,
relationship edges, mysteries, callbacks and redacted future milestones. Every fact carries the
exact `unlockUnit` where the reader first learns it.

**Stage 2, grounding verifier.** Deterministic. Normalize whitespace and quotes, then require:
- `unitId` exists,
- `quote` is a verbatim substring of that unit's text,
- `unlockUnit >= unitId.index` (a fact cannot unlock before its own evidence).
Failures are batched into one repair prompt with the exact list, max 2 loops, then the entry is
dropped and logged.

**Stage 3, spoiler auditor.** Deterministic checks first: any bio or edge with `unlockUnit <= N`
that cites a unit after N, or references a milestone after N, is a leak. Then checkpoint sampling
at every 10% of the timeline: Savant reviews the slice at N for anachronisms. Leaks are rewritten
as a neutral tease or redacted, then re-verified.

## 6. Universe Schema And Spoiler Invariants

The schema from PLAN.md section 5 stands. Three invariants make the UI trivially safe:

1. Every visible fact has an `unlockUnit`.
2. `sliceAtUnit(universe, n)` keeps a fact if and only if `unlockUnit <= n`. Pure function,
   Vitest covered, zero model calls.
3. Any future milestone is rendered as a placeholder, never as text: `[REDACTED, unlocks at
   Sabha 45]`.

The UI never asks the model what is safe to show. It asks the data.

## 7. Runtime Q&A Safety

`spoilerSafeInput` slices units `0..n` and nothing else. The prompt says answer only from the
provided text and cite `[UNIT X]` with verbatim quotes. The server then validates every citation
`X <= n` and strips any answer segment that cites the future. Two layers: physical truncation,
then citation policing.

Recap uses the same slice with a structured prompt: who, where, what changed, open threads.

## 8. Web App Design

Cinema dark theme: near-black background, warm amber accent, serif reading font, mono labels.

```
+-----------------------------------------------------------------+
| Unspoiled    Mahabharata    corpus: demo      [Proof drawer]     |
+-------------------------------+---------------------------------+
|                               | [Web] [Dossier] [Mysteries] [Ask]|
|  Reader pane                  |                                 |
|  Sabha Parva, Section 45      |                                 |
|                               |   right pane, strictly locked   |
|  text with character and      |   to current unit               |
|  faction highlights           |                                 |
|                               |                                 |
+-------------------------------+---------------------------------+
|  scrubber:  Adi .... Sabha [45] .... Udyoga .... Final           |
|  prev / next unit        current: Sabha 45 of 1,842             |
+-----------------------------------------------------------------+
```

**Reader pane.** Current unit text, character and faction names highlighted. Clicking a name
opens the dossier. Callback markers jump to the earlier quote.

**Timeline scrubber.** Range input over unit indices with parva or book ticks. On change it
recomputes the slice synchronously. 60fps because it is a filter over an in-memory object.

**Tab 1, relationship web.** React Flow. Nodes appear at `firstAppearanceUnit`, edges appear at
their `unlockUnit`, latest edge type sets the color (ally green, rival amber, betrayal red,
family blue, mentor violet). Deceased characters dim. Level of detail cap: 40 nodes, 80 edges,
ranked by recency and degree, so the graph stays readable at 2,000 units.

**Tab 2, dossier.** Selected character's bio entries up to n. Future milestones render as
blurred classified bars with the unlock label. When the scrubber crosses the unlock unit, the bar
animates open (height, blur and opacity transitions) and becomes text.

**Tab 3, mystery and callback board.** Open mysteries flip to SOLVED exactly at `resolvedUnit`.
Callback cards show the verbatim earlier quote with a jump button.

**Tab 4, ask and recap.** Free-form question or one-click "Previously on". Answer shows citation
chips `[UNIT 12]` that jump the reader. If the server stripped a citation, the UI shows a small
"future reference removed" note, which is itself a nice demo moment.

**Proof drawer.** Side-by-side benchmark table: question, BM25 answer, Savant answer, leak and
recall verdicts, aggregate numbers on top.

## 9. Benchmark Design

Ten curated Mahabharata questions. Each has: a `currentUnit`, the question, a `goldUnit` plus
optional `supportingUnits` (the earlier evidence a good answer should connect), and a hidden
`futureFact` (what happens after the checkpoint).

- Same checkpoint for both systems: BM25 indexes only units 0..currentUnit, and Savant receives
  the same slice.
- Comparable prompts: both use the same reader rules (citations, verbatim quotes, abstention);
  only the evidence selection differs (top retrieved units vs all visible units).
- Multi-unit connections: a question can name several connection units; the report distinguishes
  any-gold hits from multi-unit connections and records the span.
- Judge: a Savant prompt compares each answer to the future fact and the connection evidence.
- Output keeps three families apart: exact citation metrics, retrieval metrics (BM25), and
  semantic judged metrics.

Historical note: the Dec 10 run used the old design (BM25 over the whole corpus, single gold
unit). Its numbers are kept in `data/mahabharata/benchmark.json` and labeled historical
everywhere. The label audit in AUDIT.md found 8 of 10 future facts were already disclosed before
their checkpoint, so those labels must be re-anchored before any new run.

Cached like everything else, so the drawer is instant during the demo.

## 10. Caching, Determinism, Failure Modes

Cache key: `sha256(model, promptVersion, inputHash)`, file `.unspoiled/cache/<sha256>.json`.
Repeated compiles, benchmarks and Q&A demos cost zero calls.

| Failure | Handling |
|---|---|
| Invalid JSON | Zod issues fed back verbatim, max 2 retries, raw output saved |
| Huge output | Hard caps in the prompt and schema, streaming write |
| Ungrounded quote | Repair loop, then drop and log |
| Spoiler leak | Rewrite as tease or redact, re-audit |
| Rate limit or network | Retry with backoff, resume from cache |
| API down during demo | Everything replays from cache |

## 11. Repo Structure

As in PLAN.md section 4. New details: `corpora/sherlock/` and `corpora/mahabharata/` are
gitignored, `data/sherlock/` and `data/mahabharata/` hold compiled artifacts if we choose to
commit small ones for the demo, and `apps/web/public/universes/<corpus>.json` lets the UI boot
without the CLI.

## 12. Build Order

1. Dec 10: scaffold, `.txt` ingester, Savant client, cache, schemas, Sherlock fixture (10 units).
2. Dec 11: Sherlock compile end to end, grounding, auditor, `universe.json` inspected.
3. Dec 12: Mahabharata compile while Savant is free, benchmark questions, first bench run.
4. Dec 12 to 13: Cinema UI on Sherlock (fast), then dress rehearsal on Mahabharata.
5. Dec 14: Q&A, recap, proof drawer, final benchmark.
6. Dec 15: README, 90s video on Mahabharata, X post, entry form.
7. Dec 16 before 1:29 PM IST: buffer and submit.

## 13. What The Judge Sees In 90 Seconds

1. Open on Mahabharata, early parva. Scrub: the reader and graph change instantly.
2. A betrayal edge turns red. Dossier shows blurred `[REDACTED]` bars, then unlocks as the
   scrubber crosses the exact unit.
3. A mystery flips OPEN to SOLVED at the reveal. Callback card jumps back to an earlier quote.
4. Ask "Who is the real threat so far?" The answer cites only past units. The proof drawer shows
   the exact citation comparison: BM25 citing future units and missing the distant connection,
   Savant doing neither in this historical run.
5. Final card: "One 4M request compiled 2,792 units. Zero units past your checkpoint in the model input."
