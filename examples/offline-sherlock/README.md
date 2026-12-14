# Offline example: A Study in Scarlet (opening excerpt)

A tiny self-contained universe that runs from a clean checkout with no API key and no network.

## What is here

- `data/sherlock/units.jsonl`: the first 8 ingested units.
- `data/sherlock/universe.json`: the saved universe from the 8-unit SubQ Savant compile on
  Dec 10, 2026, re-labeled with a subset manifest. Model output is unchanged.
- `data/sherlock/corpus.json`: the subset manifest (its `corpusHash` covers the 8 units, not the
  full canon).

## Attribution

- Text: *A Study in Scarlet* by Arthur Conan Doyle, 1887, public domain, via Project Gutenberg.
- Universe: compiled with SubQ Savant (`subq-savant-1.4`) through the SubQ API.
- The "future" fields are the model's own output and may be imperfect. This is a demo fixture,
  not a benchmark.

## Run

```bash
npm install
npm run demo:offline:walkthrough   # CLI walkthrough, no key
npm run demo:offline               # UI at http://localhost:5173, no key for browsing
```

Ask and Recap in the UI need `SUBQ_API_KEY`; reading, scrubbing, the graph, the dossier and the
mystery board do not.
