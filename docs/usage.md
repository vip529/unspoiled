# Read your own book

Use Node.js 24 and run `npm ci` from the repository root. Put plain text files in reading order under `corpora/mybook/`. Set `SUBQ_API_KEY` in `.env.local` at the repository root. Compilation and live questions send text to SubQ and can incur charges. Only use material you have permission to share.

```bash
npm run cli -- ingest --corpus mybook --title "My Book" --input corpora/mybook
npm run cli -- compile --corpus mybook
npm run dev
```

Open the printed URL with `?corpus=mybook` appended. Use this server for **Ask** and recaps. The offline demo always opens the bundled Sherlock example.

## Other commands

Run these after compiling. Replace the section number and question as needed.

```bash
npm run cli -- enrich --corpus mybook
npm run cli -- audit --corpus mybook
npm run cli -- audit-meta --corpus mybook
npm run cli -- ask --corpus mybook --unit 1 --question "Who have we met?"
npm run cli -- recap --corpus mybook --unit 1
npm run cli -- bench --corpus mybook --questions data/mybook/bench-valid.json
```

`audit-meta` writes a metadata report and a corrected universe copy to `.unspoiled/audits/<corpus>/` without overwriting your compiled data.

## When something fails

Errors are grouped as payment (402), access (401/403), rate limit (429), timeout (408/504 or an aborted request), oversized input (413), or outage (5xx and network failures). The CLI prints one actionable line and exits. A 429 is never reported as a zero balance. Successful calls are cached by model, prompt version and input, so rerunning a benchmark resumes per question instead of paying again. Benchmarks run one request at a time and back off when rate limited.

## Local checks

```bash
npm test
npm run build:web
npm run demo:offline:walkthrough
node scripts/ui-flow.mjs
```

See the [audit](../AUDIT.md) and the [valid evaluation set](../docs/bench-valid.md) for limitations and metric definitions.
