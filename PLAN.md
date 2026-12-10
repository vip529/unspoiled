# Unspoiled: Build Plan

Agent-ready plan for the SubQ contest build. Track: Best Document Intelligence + Grand Prize.
Deadline: Tuesday Dec 15, 2026, 11:59 PM PT (Dec 16, 1:29 PM IST). Today: Dec 10, 2026.
That is roughly 5.5 working days. Rules confirmed against subq.ai/contextmax and /contextmax/rules.

## 1. Feasibility Read

The brief is sound and the core differentiator is real: physical truncation at runtime plus a
compile-time 4M pass. The build is achievable in the window only if we keep scope disciplined:

- Demo corpus must be public domain and already local. Recommended: Complete Sherlock Holmes
  (Project Gutenberg, about 1M tokens). Fallback flex: The Mahabharata (about 2.5M tokens) if the
  4M compile finishes comfortably and budget allows.
- Ship `.txt` ingestion first. `.epub` and `.srt` are stretch goals for the final day.
- Every Savant call goes through the disk cache so the demo can run with zero network calls.

## 2. Blockers To Clear Today

1. `SUBQ_API_KEY` is not set in this shell. Export it (or add to `.env.local`, gitignored).
2. Confirm API base `https://api.subq.ai/v1` and model id `subq-savant-1.4` respond with a
   one-line smoke test.
3. Confirm eligibility: 18+, not in Quebec, Italy, Brazil or a sanctioned region, public X account.
4. Pick the demo corpus (default: Sherlock Holmes).
5. Note the free window: Savant is free on the API until Dec 13, so run the expensive 4M compile
   by Dec 12.

## 2a. Confirmed Contest Rules (from subq.ai/contextmax and /contextmax/rules)

An entry is complete only with all three parts:

1. Build: a project using SubQ Savant via the SubQ API, OpenCode or Vercel.
2. X post from a public account containing: (a) public repo link, (b) demo video or screenshots,
   (c) tag `@subquadratic`, (d) hashtags `#BuiltWithSavant` and `#contest`.
3. Entry form at `https://subq.ai/contextmax` with full name, email, X handle, country of
   residence, X post link, repo link, team member names, and 18+ / rules agreement.

Entry requirements:

- Public repo under any license, kept public until winners are announced (week of Dec 21).
- README must explain how the project uses Savant.
- Savant must do the core long-context work. Other models are allowed alongside it.
- Original work. Third-party open-source code must be credited and license-compatible.
- No confidential data, personal data without consent, malware, or infringing content.
- Up to 3 entries per person or team, each a different project with its own post and form.
- Teams of any size; the prize is paid in full to the lead entrant only.

Judging (tie broken by long-context score first):

- Use of long context: does it depend on Savant seeing a large context in one request, in a way a
  short-context model with retrieval could not match?
- Technical execution, usefulness, originality.

Timeline and prize notes:

- Contest period: Dec 9, 8:00 AM PT to Dec 15, 11:59 PM PT.
- Savant free on the API, OpenCode and Vercel until Dec 13.
- Winners contacted week of Dec 21, must reply within 5 days, paperwork within 10.
- Most Viral reach is counted Dec 18, 11:59 PM PT, so post early and keep promoting.

Plan implication: the 4M single-pass compile is not just a feature, it is the winning criterion.
The demo and README must make the "no RAG, one 4M request" story impossible to miss.

## 3. Stack Decisions

- Node 24, npm workspaces, TypeScript strict everywhere (`strict`, `noUncheckedIndexedAccess`).
- Validation: Zod for every Savant JSON response.
- CLI: TypeScript entry under `packages/cli`.
- Web: Vite + React + React Flow, Vitest for pure domain logic.
- Local API: small Express server (or Vite middleware) for `/api/ask` and `/api/recap`.
- No database. `universe.json` on disk, raw corpus on disk, cache on disk.

## 4. Repo Layout

```
unspoiled/
  package.json                 npm workspaces
  tsconfig.base.json
  README.md
  packages/
    core/
      src/
        schema/                zod: Unit, Universe, Benchmark
        ingest/                txt.ts, epub.ts (stretch), srt.ts (stretch),
                               tokenizer.ts, cache.ts
        savant/                client.ts, prompts/, repair.ts
        compiler/              worldExtractor.ts, groundingVerifier.ts,
                               spoilerAuditor.ts, compile.ts
        domain/                sliceAtUnit.ts, graph.ts, dossier.ts
        bench/                 bm25.ts, questions.ts, runBench.ts
      test/
    cli/
      src/index.ts             commands: ingest, compile, verify, bench, serve, demo
  apps/
    web/
      src/                     Cinema UI
      server/                  /api/ask, /api/recap, /api/unit
  corpora/                     raw books, gitignored
  .unspoiled/cache/            content-addressed cache, gitignored
```

## 5. Core Data Model (v1)

```ts
type Unit = {
  index: number;
  id: string;
  label: string;          // "Book 1 Ch 3" or "S01E02"
  sourceFile: string;
  charStart: number;
  charEnd: number;
  tokens: number;
};

type BioEntry = { unlockUnit: number; text: string };

type Milestone = {
  unlockUnit: number;
  teaseLabel: string;     // never spoils the outcome
  text: string;           // full fact, only visible after unlock
  quote: string;
  unitId: string;
};

type Character = {
  id: string;
  name: string;
  aliases: string[];
  firstAppearanceUnit: number;
  bioAtUnit: BioEntry[];
  statusAtUnit: { unlockUnit: number; status: "alive" | "dead" | "missing" }[];
  milestones: Milestone[];
};

type Edge = {
  from: string;
  to: string;
  type: "ally" | "rival" | "betrayal" | "family" | "mentor";
  unlockUnit: number;
  description: string;
  quote: string;
  unitId: string;
};

type Mystery = {
  id: string;
  title: string;
  openedUnit: number;
  resolvedUnit?: number;
  status: "open" | "solved";
  question: string;
  quotes: { unitId: string; quote: string }[];
};

type Callback = {
  id: string;
  fromUnit: number;
  toUnit: number;
  note: string;
  quotes: { unitId: string; quote: string }[];
};

type Universe = {
  meta: { title: string; unitCount: number; corpusHash: string; model: string; compilerVersion: string };
  characters: Character[];
  factions: { id: string; name: string; members: string[] }[];
  edges: Edge[];
  mysteries: Mystery[];
  callbacks: Callback[];
};
```

Invariant that makes the UI cheap: every visible fact carries `unlockUnit`. Scrubbing is a pure
filter, never an LLM call.

## 6. Architecture Contracts

1. Physical spoiler boundary:
```ts
function spoilerSafeInput(corpus: Unit[], currentUnitIndex: number): string {
  return corpus
    .slice(0, currentUnitIndex + 1)
    .map((u) => `[UNIT ${u.index}: ${u.label}]\n${u.text}`)
    .join("\n\n");
}
```
Guard: if the sliced input plus prompt exceeds 3.6M tokens, refuse and summarize older units
(chunked Savant summaries, cached).

2. Content-addressed cache: key = sha256(model, promptVersion, inputHash), stored at
   `.unspoiled/cache/<sha256>.json`. Repeated compiles and demos cost zero API calls.

3. Zod repair loop: on schema failure, resend with `zodError.issues` verbatim, max 2 retries,
   then fail loudly with the raw response saved for inspection.

4. Grounding gate: normalize whitespace and quotes, then require every `quote` to be a verbatim
   substring of its referenced unit text, and every `unitId` to exist with `index <= unlockUnit`.
   Failures go back to Savant as an exact list, max 2 repair loops, then the entry is dropped.

5. Spoiler audit: deterministic checks first (future-unit citations, bio entries referencing
   later milestones), then checkpoint sampling with Savant at roughly every 10% of the timeline.
   Leaks are rewritten or redacted before `universe.json` is written.

## 7. Day-By-Day Schedule

### Thu Dec 10 (today): foundation
- Scaffold workspaces, tsconfig strict, Vitest, ESLint.
- `ingest` for `.txt` with chapter splitting and deterministic token counts.
- Savant client with cache and smoke test.
- Zod schemas for Unit and Universe.
- A small fixture corpus (first 10 chapters of Sherlock) for fast iteration.

### Fri Dec 11: compile pipeline
- Stage 1 world extractor over the full Sherlock corpus (one 4M pass).
- Stage 2 grounding verifier plus repair loop.
- Stage 3 spoiler auditor.
- Write `universe.json` v1 and inspect manually. Acceptance: zero ungrounded quotes, zero
  future-unit citations.

### Sat Dec 12: cinema shell
- Vite + React split screen, dark cinema theme.
- Reader pane with unit text and character highlights.
- Timeline scrubber with `sliceAtUnit` pure domain logic and Vitest coverage.
- Acceptance: scrubbing across all units stays smooth, no network calls.

### Sun Dec 13: right pane
- React Flow relationship web that mutates per unit.
- Character dossier with `[REDACTED]` bars and unlock animation.
- Mystery and callback board with OPEN to SOLVED flips.
- Acceptance: every tab is strictly spoiler-locked at any scrub position.

### Mon Dec 14: live Q&A, bench, proof drawer
- `/api/ask` and `/api/recap` on physically truncated input, with citations.
- BM25 benchmark (minisearch) vs Savant on 10 curated questions, output `benchmark.json`.
- Proof drawer UI comparing Spoiler Leak Rate and Cross-Book Callback Recall.
- Acceptance: Q&A at unit N cannot mention unit N+1 content, verified by spot checks.

### Tue Dec 15: polish, post, submit
- README with architecture diagram and Savant 4M explanation.
- 90 second demo recording (script in section 9).
- Post on X with repo link, demo, `@subquadratic`, `#BuiltWithSavant`, `#contest`.
- Fill the entry form at `https://subq.ai/contextmax` with the X post link and repo link.
- `.epub` and `.srt` ingestors only if the core is green.

### Wed Dec 16: buffer until 1:29 PM IST (Dec 15, 11:59 PM PT)
- Re-run the demo from cache on a clean checkout.
- Final leak audit on the recorded flow.
- Verify the form confirmation and the live X post.

## 8. Risks And Cuts

| Risk | Mitigation |
|---|---|
| One 4M call emits invalid or oversized JSON | Zod repair, save raw output, fallback to per-book passes merged deterministically |
| Compile latency eats a day | Cache aggressively, run overnight, keep fixture corpus for UI work |
| API key or network unavailable | Demo runs fully from cache; compile done once |
| Scope creep on `.epub` / `.srt` | They are Day 6 stretch goals, not demo critical path |
| RAG comparison looks weak | Curate 10 questions with known distant callbacks and spoiler bait, show raw BM25 chunks |
| Copyright on TV subtitles | Local demo only, never committed; Sherlock and Mahabharata are public domain |

## 9. 90 Second Demo Script

1. 0-10s: Cinema view, Sherlock Book 1 Ch 3. Scrub slowly, left reader updates.
2. 10-25s: Graph mutates on a betrayal chapter, edge turns red. Open dossier, show blurred
   `[REDACTED · unlocks at Ch. 42]` bars, scrub past 42, bars animate open.
3. 25-40s: Mystery board flips OPEN to SOLVED at the exact reveal chapter. Click a callback card,
   jump to the earlier verbatim quote.
4. 40-60s: Ask "Who is the suspect so far?" The answer cites only `[UNIT X]` labels up to the
   current position. Then open the RAG drawer: BM25 answer leaks a future twist or misses the
   cross-book callback.
5. 60-75s: Scrub to the final chapter, full graph, full dossier.
6. 75-90s: Architecture card: compile-time 4M pass, runtime physical truncation, numbers from
   `benchmark.json`.

## 10. Submission Checklist (confirmed against Official Rules)

- Public GitHub repo, MIT license, stays public until winners are announced.
- README explains how Savant does the core long-context work (4M compile pass, physical
  truncation at runtime).
- 90s demo video (or screenshots) included in the X post.
- X post from a public account with repo link, demo, `@subquadratic`, `#BuiltWithSavant`,
  `#contest`, posted before Dec 15, 11:59 PM PT.
- Entry form at `https://subq.ai/contextmax` with name, email, X handle, country, X post link,
  repo link, and 18+ / rules agreement, submitted before Dec 15, 2026, 11:59 PM PT
  (Dec 16, 1:29 PM IST).
- Claim both categories: Best Document Intelligence and Grand Prize.
- Post early (Dec 14-15) so the Most Viral count on Dec 18 has time to grow.

## 11. Open Questions

1. Demo corpus: Sherlock Holmes (fast, recommended) or Mahabharata (bigger flex)?
2. Do you have the `SUBQ_API_KEY` available now, and is there a budget cap for compile calls?
3. Repo owner/name and X handle to use in the submission?
