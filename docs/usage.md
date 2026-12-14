# Read your own book

Use Node.js 24 and run `npm ci` from the repository root. Put plain text files in reading order under `corpora/mybook/`. Set `SUBQ_API_KEY` in `.env.local` at the repository root. Compilation and live questions send text to SubQ and can incur charges. Only use material you have permission to share.

```bash
npm run cli -- ingest --corpus mybook --title "My Book" --input corpora/mybook
npm run cli -- compile --corpus mybook
npm run dev
```

Open the printed URL and pick your book from the title menu. Use this server for **Ask** and recaps. The offline demo always opens the bundled Sherlock example.

You can also skip the commands above: with `npm run dev` running and a key set, choose **Add a book…** from the title menu and upload a `.txt` file. The app runs `ingest` and `compile` for you and opens the book when it is ready.

The offline example answers a few saved questions. To regenerate them with your key, run `npx tsx scripts/save-offline-answers.ts`.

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

The CLI and web reader apply the same metadata corrections in memory before filtering story guidance at each checkpoint. Both benchmark arms receive the same guidance. The retrieval arm can cite only the passages returned by search.

Use `--out .unspoiled/my-run.json` for local evaluation. Reports contain per-claim quote checks, support decisions, cache flags and rejected claims that can reveal later events. The web reader shows numbered benchmark rows and omits those claims, the original questions and the answers.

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
