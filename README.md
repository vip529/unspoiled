# Unspoiled

A spoiler-locked, live-evolving reader for giant sagas, built on SubQ Savant's 4M-token context
window.

Unspoiled reads a whole book series (or subtitle archive) in one pass, compiles it into a
structured story universe, and keeps answers within the reader's progress by **physically
truncating** the source text at the current chapter or episode.

## How it uses SubQ Savant

Two distinct uses of the 4M window:

1. **Compile time, one request.** The whole saga (about 1M to 3.5M tokens) is sent as
   chronologically labeled units (`[UNIT 12: Sabha Parva, Section 45]`). Savant maps characters,
   relationship edges, mysteries and long-range callbacks, and stamps every fact with the unit
   where the reader first learns it. Grounding and audit passes then check every quote against
   the source text.
2. **Runtime, physical truncation.** Q&A and recap build their input exclusively from
   `sliceUnitsForReader(units, currentUnit)`, which is `units.slice(0, currentUnit + 1)`. A
   short-context model with RAG searches the whole corpus and can retrieve a future twist.
   Unspoiled sends nothing after the checkpoint.

The UI is a pure filter over the compiled universe (`unlockUnit <= currentUnit`), so scrubbing is
instant and never calls a model.

## What the spoiler protection does and does not mean

What it does:

- The model input contains no unit after the reader's checkpoint (structural, tested).
- Citations beyond the checkpoint are stripped from answers (tested).
- Compiled facts are filtered by `unlockUnit`, and future milestones render as redacted bars.
- Every compiled quote is verified against the source text, and compiled threads are audited for
  leaks.

What it does not do:

- It does not stop the source text from spoiling itself. The Mahabharata's opening parva summary
  announces most of the epic, and the label audit found 8 of 10 benchmark labels already
  disclosed before their checkpoint. See [AUDIT.md](AUDIT.md).
- It does not stop the model from drawing conclusions from visible text.
- It does not certify the compiled universe as perfect. It is grounded and audited, but errors
  remain possible.

## Architecture

```
corpora/<corpus>/*.txt
        |
        v
[ingest]  chapters split, normalized, token counted, hashed
        |
        v
[world compiler]  ONE 4M request over every unit
        |
        v
[grounding verifier]  verbatim quotes + valid unit ids (repair loop)
        |
        v
[spoiler auditor]  future citations, checkpoint sampling, redaction
        |
        v
universe.json  +  manifest.json  +  .unspoiled/cache/<sha256>.json
        |
        v
apps/web (Vite + React + React Flow)
        |-- scrubber: sliceAtUnit(universe, n)   pure, no network
        |-- reader:   GET /api/<corpus>/unit/:n
        |-- ask:      POST /api/<corpus>/ask  ->  sliceUnitsForReader  ->  Savant 4M
```

## Repo layout

```
packages/core   schemas, ingest, Savant client, compiler, grounding, audit, domain slice, benchmark
packages/cli    ingest / compile / enrich / audit / ask / recap / bench commands
apps/web        Reader UI (React, React Flow) + local API plugin
examples/       offline key-free example universe
scripts/        demo recorder, offline walkthrough, label audit
corpora/        raw public-domain texts (gitignored)
data/           compiled units and universes per corpus
```

## Quickstart

Key-free, from a clean checkout:

```bash
npm install
npm run demo:offline:walkthrough   # CLI walkthrough over the bundled example
npm run demo:offline               # UI at http://localhost:5173
```

`demo:offline` serves `examples/offline-sherlock/data` (8 units of A Study in Scarlet, public
domain) through `UNSPOILED_DATA_DIR`. Browsing needs no key; Ask and Recap need `SUBQ_API_KEY`.

Full corpus, with a key:

```bash
cp .env.example .env.local        # then set SUBQ_API_KEY
# Sherlock Holmes, Project Gutenberg ids 244, 2097, 1661, 834, 2852, 108, 3289, 2350, 69700
npm run cli -- ingest --corpus sherlock --title "The Complete Sherlock Holmes" --input corpora/sherlock
npm run cli -- compile --corpus sherlock
# Mahabharata (Ganguli), Project Gutenberg ids 15474, 15475, 15476, 15477
npm run cli -- ingest --corpus mahabharata --title "The Mahabharata" --input corpora/mahabharata --max-unit-chars 16000
npm run cli -- compile --corpus mahabharata
npm run cli -- enrich --corpus mahabharata
npm run cli -- audit --corpus mahabharata --llm
npm run dev
```

The app reads `data/<corpus>/universe.json` (or `universe.small.json` for a quick dev universe).
Add `?corpus=mahabharata` to the URL to switch universes.

## CLI

```bash
unspoiled ingest  --corpus <id> [--input corpora/<id>] [--out data/<id>] [--max-unit-chars N]
unspoiled compile --corpus <id> [--data data/<id>] [--max-units N] [--out <file>]
unspoiled enrich  --corpus <id> [--universe <file>] [--out <file>]
unspoiled audit   --corpus <id> [--llm] [--universe <file>] [--out <file>]
unspoiled ask     --corpus <id> --unit N --question "..." [--data data/<id>]
unspoiled recap   --corpus <id> --unit N [--data data/<id>]
unspoiled bench   --corpus <id> [--questions <file>] [--limit N] [--out <file>]
```

## The universe model

Every visible element carries an `unlockUnit`: characters with timestamped bios and milestones,
relationship edges with a type and an unlock unit, mysteries with an open and resolve unit, and
callbacks linking distant units. Future milestones render as `[REDACTED, unlocks at ...]` bars
that animate open as the scrubber crosses them.

## Benchmark: three metric families

`unspoiled bench` now gives BM25 and Savant the same reader checkpoint. BM25 indexes only the
visible units, and both answer with the same reader rules (citations, verbatim quotes,
abstention). Questions can name multiple connection units to test distant multi-unit recall.

The report keeps three families apart:

- **Exact citation metrics** (deterministic, parsed from answer text): future citation rate, any
  gold citation rate, multi-unit connection rate.
- **Retrieval metrics** (deterministic, BM25 only): future retrieval rate, gold retrieval rate,
  multi-unit gold retrieval rate.
- **Semantic judged metrics** (Savant-judged, secondary and noisy): future anticipation rate,
  connection recall rate.

The last recorded 10-question run (Dec 10, 2026, before these fairness fixes) reported:

| System | Gold citation | Future citations |
|---|---|---|
| SubQ Savant 4M | 90% | 0% |
| BM25 RAG | 20% | 70% |

Those are exact citation numbers from a historical run, not fresh results. The judged semantic
scores from the same run were Savant 60% future-anticipation and 20% connection recall, BM25 50%
and 0%; the label audit explains why the anticipation metric is not a boundary-violation measure.
No benchmark was regenerated after the fixes, because that would require new live model calls.

## Corpora

Both corpora are public domain and stay out of git: the Complete Sherlock Holmes and the
Mahabharata (Ganguli translation), from Project Gutenberg (ids above). Sherlock is the development
corpus (about 810k tokens in 355 units); the Mahabharata is the demo corpus (about 3.09M tokens in
2,792 units, one 4M pass).

## Contest

Built for the Subquadratic Contextmaxxing Competition. X post with `@subquadratic`,
`#BuiltWithSavant` and `#contest`, plus the entry form at subq.ai/contextmax.
