# Metadata Audit

Command: `npm run cli -- audit-meta --corpus <id>` (also `--write` to replace a universe, which was
not used). Reports live in `.unspoiled/audits/<corpus>/metadata-audit.json` and
`universe.audited.json`.

The saved universes are never modified. The web API applies the corrections in memory when it
loads a universe, so the running reader gets them and the historical files stay intact.

## What is checked and corrected

- Character first appearance earlier than the first word-boundary mention of the name or an alias.
- Status entries before first appearance.
- Edges before either endpoint appears, or with unknown endpoints.
- Mysteries resolved before they open, or with quotes after the resolution.
- Callbacks whose from-unit is after their to-unit.
- Faction members that are not characters.

## Results (Dec 14, saved artifacts)

| Corpus | Corrected | Review | Review accounted for |
|---|---|---|---|
| Mahabharata | 2 | 79 | 79 |
| Sherlock | 8 | 21 | 21 |

Examples of corrections: Dussasana 3 to 6, four Sherlock first appearances moved forward, and
eight status entries dropped because they unlocked before the character appeared.

## Late aliases

All 100 review items are aliases whose first corpus mention comes after the character's first
appearance. Each is accounted for: `aliasesAtUnit` records the alias's first mention, and the UI
only treats an alias as known from that unit onward. The audit finding carries the resolution text
"gated: the reader shows this alias only from its first mention (aliasesAtUnit)".

## Limits

- First-mention indexing is word-boundary and case-insensitive over normalized text. It cannot
  tell an epithet used by a narrator from one used in dialogue about someone else.
- Gating prevents an alias from being recognized before the text uses it. It does not prevent the
  alias itself, once used, from hinting at an identity. That is a property of the source text.
- Corrections are mechanical and conservative. Items that need judgment stay in the review list.
