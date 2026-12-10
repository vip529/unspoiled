# Unspoiled

A spoiler-locked, live-evolving reader for giant sagas, built on SubQ Savant's 4M-token context
window.

Unspoiled reads an entire book series (or TV subtitle archive) in one pass, compiles it into a
structured story universe, and then guarantees spoiler-free answers by **physically truncating**
the source text at the reader's current chapter or episode. The future is never in the prompt.

## How it uses SubQ Savant

Two distinct uses of the 4M window:

1. **Compile time, one request.** The whole saga (about 1M to 3.5M tokens) is sent as
   chronologically labeled units (`[UNIT 12: Sabha Parva, Section 45]`). Savant maps characters,
   relationship edges, mysteries and long-range callbacks, and stamps every fact with the exact
   unit where the reader first learns it. A grounding pass then verifies every quote against the
   source text.
2. **Runtime, physical truncation.** Q&A and recap build their input exclusively from
   `corpus.units.slice(0, currentUnit + 1)`. A short-context model with RAG would search the whole
   corpus and could retrieve a future twist. Unspoiled cannot leak what it never sends.

The UI is a pure filter over the compiled universe (`unlockUnit <= currentUnit`), so scrubbing is
instant and never calls a model.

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
        |-- ask:      POST /api/<corpus>/ask  ->  server slices 0..n  ->  Savant 4M
```

## Repo layout

```
packages/core   schemas, ingest, Savant client, compiler, grounding, domain slice, benchmark
packages/cli    ingest / compile / ask / recap / bench commands
apps/web        Cinema UI (React, React Flow) + local API plugin
corpora/        raw public-domain texts (gitignored)
data/           compiled units and universes per corpus
```

## Quickstart

```bash
npm install
cp .env.example .env.local        # then set SUBQ_API_KEY
npm run cli -- ingest --corpus sherlock --title "The Complete Sherlock Holmes" --input corpora/sherlock
npm run cli -- compile --corpus sherlock
npm run dev                      # http://localhost:5173
```

The app reads `data/<corpus>/universe.json` (or `universe.small.json` for a quick dev universe).
Add `?corpus=mahabharata` to the URL to switch universes.

## CLI

```bash
unspoiled ingest  --corpus <id> [--input corpora/<id>] [--out data/<id>] [--max-unit-chars N]
unspoiled compile --corpus <id> [--data data/<id>] [--max-units N] [--out <file>]
unspoiled ask     --corpus <id> --unit N --question "..." [--data data/<id>]
unspoiled recap   --corpus <id> --unit N [--data data/<id>]
unspoiled bench   --corpus <id> [--questions <file>] [--limit N] [--out <file>]
```

## The universe model

Every visible element carries an `unlockUnit`: characters with timestamped bios and milestones,
relationship edges with a type and an unlock unit, mysteries with an open and resolve unit, and
callbacks linking distant units. Future milestones render as `[REDACTED, unlocks at ...]` bars
that animate open as the scrubber crosses them.

## RAG vs Savant benchmark

`unspoiled bench` answers the same curated questions two ways: local BM25 retrieval over the whole
corpus (a fair RAG) and Savant on the truncated slice. Metrics are exact, computed from the
citations in each answer:

- **Future citations:** does the answer cite a unit after the reader's position? BM25 RAG: 70%.
  Savant: 0%, impossible by construction because those units are never sent.
- **Gold callback cited:** does the answer reach the earlier unit that set the thread up?
  BM25 RAG: 20%. Savant: 90%.

On the Mahabharata question set (10 questions across 2,792 units), the result feeds the Proof
drawer in the UI.

## Corpora

Both corpora are public domain and stay out of git: the Complete Sherlock Holmes and the
Mahabharata (Ganguli translation), from Project Gutenberg. Sherlock is the development corpus
(fast iteration); the Mahabharata is the demo corpus (about 3.1M tokens in 2,792 units, one 4M
pass).

## Contest

Built for the Subquadratic Contextmaxxing Competition. X post with `@subquadratic`,
`#BuiltWithSavant` and `#contest`, plus the entry form at subq.ai/contextmax.
