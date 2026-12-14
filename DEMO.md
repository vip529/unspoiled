# Unspoiled: 90 Second Demo Storyboard

Corpus: Mahabharata (2,792 units, ~3.09M tokens, one Savant 4M compile pass).
All URLs are local: `http://localhost:5173/...`.

## Setup before recording

- `npm run dev`
- Universe loaded from `data/mahabharata/universe.json`
- Warm the cache by running every question once, so the recorded run is instant.

## Scenes

**1. Cold open, 0-8s.** `?corpus=mahabharata&tab=web&unit=116`
Reader shows the Kuru assembly. The graph is dense with characters present so far.
Narration: "The Mahabharata is 3 million tokens. This reader compiles it with one 4M pass, and
then refuses to tell you anything you have not reached."

**2. Scrub, 8-20s.** Drag the timeline from 116 to 117.
The mystery card "Draupadi in the assembly" flips OPEN to SOLVED at the exact reveal unit.
Narration: "Every fact is stamped with the unit where a reader first learns it. Scrubbing is a
filter, not a model call."

**3. Dossier redaction, 20-32s.** `?corpus=mahabharata&tab=dossier&unit=400&char=arjuna`
Select Arjuna. Show two blurred `[REDACTED]` bars for future milestones.
Narration: "Future milestones are not hidden with a prompt. They are not rendered at all."
Scrub past an unlock: the bar animates open.

**4. Karna's secret, 32-50s.** `?corpus=mahabharata&tab=ask&unit=400`
Ask: "Who is Karna, and what is his secret?"
Answer cites units up to 400 and does not reveal Kunti's disclosure at 413.
Then jump to unit 413 with the same question. The answer changes.
Narration: "Same model, same question. The only difference is where the book is cut."

**5. RAG vs Savant proof, 50-70s.** `?corpus=mahabharata&unit=900&proof=1`
Show the exact citation metrics from the historical Dec 10 run: BM25 RAG cited future units in
70% of answers and the gold callback in 20%; Savant cited future units in 0% and the gold
callback in 90%. The drawer keeps these separate from the judged semantic metrics.
Narration: "BM25 searches the whole book, so it can quote a chapter you have not reached.
Savant only receives the checkpoint slice."

**6. Close, 70-90s.** Scrub to unit 1200, full graph.
Narration: "One 4M request compiled 2,792 units. Zero units past your checkpoint in the input."

## Recording

Two recorders:

- `node scripts/record-demo-replay.mjs` (no model calls). Replays the compiled universes and the
  saved benchmark, captions every scene as a replay, and writes
  `artifacts/demo-video/unspoiled-replay.webm`. This is the proof to use when live calls are off
  limits.
- `node scripts/record-demo.mjs` (needs a key and a warm cache). The older live-UI capture, which
  asks a real question and writes `unspoiled-demo.webm`.

Convert with:
`ffmpeg -i unspoiled-replay.webm -c:v libx264 -crf 20 -pix_fmt yuv420p unspoiled-replay.mp4`

Current artifacts in `artifacts/demo-video/`:

- `unspoiled-replay.webm` / `unspoiled-replay.mp4`: captioned replay, Dec 14, no model calls.
- `unspoiled-demo.webm` / `unspoiled-demo.mp4`: live-UI capture, Dec 10.

## Notes

- Record at 1440x900, dark mode, font size default.
- Keep the mouse still while narrating; one action per scene.
- The one-shot compile is the moat: show the CLI line `world compile: 2792 units, ~3086358
  tokens` in a cutaway if there is time.
