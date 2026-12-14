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
npm run cli -- ask --corpus mybook --unit 1 --question "Who have we met?"
npm run cli -- recap --corpus mybook --unit 1
```

## Local checks

```bash
npm test
npm run build:web
npm run demo:offline:walkthrough
```

See the [audit](../AUDIT.md) for limitations and the interpretation of earlier benchmark results.
