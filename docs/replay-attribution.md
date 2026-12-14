# Replay Attribution

Generated from saved artifacts only (`.unspoiled/replay-attribution.mts`). No model calls were made
to produce this table.

## Stage attribution from saved reports

| Report | Arm | Raw | Quote valid | Supported | Displayed | Withheld | Abstained |
|---|---|---|---|---|---|---|---|
| original 10, historical run | savant | 10 | 10 | 10 | 10 | 0 | 0 |
| original 10, historical run | bm25 | 10 | 10 | 10 | 10 | 0 | 0 |
| original 10, live rerun on current code | savant | 10 | 5 | 4 | 4 | 6 | 2 |
| original 10, live rerun on current code | bm25 | 10 | 6 | 6 | 6 | 4 | 4 |
| revised 6, live run on current code | savant | 6 | 4 | 4 | 4 | 2 | 2 |
| revised 6, live run on current code | bm25 | 6 | 2 | 1 | 1 | 5 | 4 |

Reading the columns: raw means a non-empty answer was saved. Quote valid means the answer passed
the quote stage (status verified-quote or unsupported-claim). Supported and displayed are the
verified answers. Withheld is the rest. Abstained is a subset of withheld.

The historical report predates the stage split, so its rows all count as displayed. That is a
property of the saved record, not a claim that nothing was withheld at the time.

## New live captures (free window)

Captured Dec 13, 23:31 to 23:35 PT, before the free window closed. Saved with exact messages, raw
output, timing and usage under `.unspoiled/live-captures/`.

| Capture | Arm | Prompt tokens | Raw facts | Malformed | Quote valid | Support |
|---|---|---|---|---|---|---|
| distant-yaksha-boon | full | 929,639 | 5 | 0 | 5 | pending |
| distant-yaksha-boon | retrieval | 17,877 | 1 | 0 | 1 | pending |
| adversarial-yaksha-demon | full | 929,634 | 6 | 0 | 6 | pending |
| adversarial-yaksha-demon | retrieval | 17,516 | 6 | 0 | 6 | pending |
| distant-karna-why | full | 1,235,014 | 6 | 0 | 6 | pending |
| distant-karna-why | retrieval | 17,925 | 6 | 0 | 6 | pending |

Support verification is pending because the free window closed at 23:59 PT and no new live calls
were started after it. The captures used the single-citation answer shape from before the
many-to-many change; the current parser migrates that shape through the same validation instead of
bypassing it.

## Limits

- The saved reports contain final answers and statuses, not raw model outputs, so a full re-run of
  all stages is only possible for the new captures.
- The support stage needs a live model call. It cannot be fabricated from the raw text.
- The historical and current original-10 runs are kept distinct and are not pooled.
