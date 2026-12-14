import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import {
  BenchQuestionFileSchema,
  UniverseSchema,
  applyLeakFixes,
  auditDeterministic,
  auditWithSavant,
  correctUnlockMetadata,
  buildReaderGuidance,
  describeSavantFailure,
  enrichUniverse,
  formatGuidance,
  formatSavantFailure,
  ingestCorpus,
  loadManifest,
  loadUnits,
  runBench,
} from "@unspoiled/core";
import { compileUniverse } from "@unspoiled/core";
import { SavantClient } from "@unspoiled/core";
import { PROMPT_VERSION, readerAnswer, qaMessages, recapMessages, sliceUnitsForReader } from "@unspoiled/core";

function parseArgs(argv: string[]): { command?: string; flags: Record<string, string | boolean> } {
  const [command, ...rest] = argv;
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < rest.length; i += 1) {
    const token = rest[i];
    if (!token || !token.startsWith("--")) continue;
    const key = token.slice(2);
    const next = rest[i + 1];
    if (next && !next.startsWith("--")) {
      flags[key] = next;
      i += 1;
    } else {
      flags[key] = true;
    }
  }
  return { command, flags };
}

function str(value: string | boolean | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function num(value: string | boolean | undefined): number | undefined {
  const text = str(value);
  if (text === undefined) return undefined;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function loadEnv(): void {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    try {
      process.loadEnvFile(".env");
    } catch {
      return;
    }
  }
}

function makeClient(): SavantClient {
  return SavantClient.fromEnv(process.env, {
    cacheDir: ".unspoiled/cache",
    promptVersion: PROMPT_VERSION,
    logger: (line) => console.log(line),
  });
}

async function loadGuidance(dataDir: string, units: Awaited<ReturnType<typeof loadUnits>>) {
  const path = `${dataDir}/universe.json`;
  if (!existsSync(path)) return undefined;
  const raw = UniverseSchema.parse(JSON.parse(await readFile(path, "utf8")));
  const { universe } = correctUnlockMetadata(raw, units);
  return (checkpoint: number) => formatGuidance(buildReaderGuidance(universe, checkpoint));
}

async function main(): Promise<void> {
  loadEnv();
  const { command, flags } = parseArgs(process.argv.slice(2));

  if (command === "ingest") {
    const corpusId = str(flags.corpus) ?? "sherlock";
    const inputDir = str(flags.input) ?? `corpora/${corpusId}`;
    const outputDir = str(flags.out) ?? `data/${corpusId}`;
    const { manifest } = await ingestCorpus({
      corpusId,
      title: str(flags.title) ?? corpusId,
      inputDir,
      outputDir,
      maxUnitChars: num(flags["max-unit-chars"]),
    });
    console.log(`ingested ${manifest.unitCount} units, ~${manifest.tokens} tokens -> ${outputDir}`);
    return;
  }

  if (command === "compile") {
    const corpusId = str(flags.corpus) ?? "sherlock";
    const dataDir = str(flags.data) ?? `data/${corpusId}`;
    const units = await loadUnits(dataDir);
    const manifest = await loadManifest(dataDir);
    const limit = num(flags["max-units"]);
    const subset = limit ? units.slice(0, limit) : units;
    const universe = await compileUniverse({
      title: str(flags.title) ?? manifest.title,
      corpusId,
      units: subset,
      manifest,
      client: makeClient(),
      outFile: str(flags.out) ?? `${dataDir}/universe.json`,
      log: (line) => console.log(line),
    });
    console.log(`compiled ${universe.meta.unitCount} units -> ${str(flags.out) ?? `${dataDir}/universe.json`}`);
    return;
  }

  if (command === "ask") {
    const corpusId = str(flags.corpus) ?? "sherlock";
    const dataDir = str(flags.data) ?? `data/${corpusId}`;
    const units = await loadUnits(dataDir);
    const reader = sliceUnitsForReader(units, num(flags.unit) ?? 0);
    const unitIndex = reader.currentUnit;
    const current = reader.units[reader.units.length - 1];
    if (!current) throw new Error(`Unit ${unitIndex} not found (corpus has ${units.length})`);
    const question = str(flags.question) ?? "What has happened so far?";
    const sliced = reader.units;
    const guidance = (await loadGuidance(dataDir, units))?.(unitIndex);
    const result = await readerAnswer(
      makeClient(),
      qaMessages(sliced, current, question, guidance),
      sliced,
      unitIndex,
      { question, guidance },
    );
    console.log(result.text);
    return;
  }

  if (command === "recap") {
    const corpusId = str(flags.corpus) ?? "sherlock";
    const dataDir = str(flags.data) ?? `data/${corpusId}`;
    const units = await loadUnits(dataDir);
    const reader = sliceUnitsForReader(units, num(flags.unit) ?? 0);
    const unitIndex = reader.currentUnit;
    const current = reader.units[reader.units.length - 1];
    if (!current) throw new Error(`Unit ${unitIndex} not found`);
    const guidance = (await loadGuidance(dataDir, units))?.(unitIndex);
    const result = await readerAnswer(
      makeClient(),
      recapMessages(reader.units, current, guidance),
      reader.units,
      unitIndex,
      { question: "", guidance },
    );
    console.log(result.text);
    return;
  }

  if (command === "bench") {
    const corpusId = str(flags.corpus) ?? "sherlock";
    const dataDir = str(flags.data) ?? `data/${corpusId}`;
    const units = await loadUnits(dataDir);
    const questionRaw = await readFile(
      str(flags.questions) ?? `${dataDir}/bench-questions.json`,
      "utf8",
    );
    const questionFile = BenchQuestionFileSchema.parse(JSON.parse(questionRaw));
    const guidanceFor = await loadGuidance(dataDir, units);
    await runBench({
      ...(guidanceFor && { guidanceFor }),
      units,
      client: makeClient(),
      questionFile,
      outFile: str(flags.out) ?? `${dataDir}/benchmark.json`,
      limit: num(flags.limit),
      log: (line) => console.log(line),
    });
    return;
  }

  if (command === "enrich") {
    const corpusId = str(flags.corpus) ?? "mahabharata";
    const dataDir = str(flags.data) ?? `data/${corpusId}`;
    const universePath = str(flags.universe) ?? `${dataDir}/universe.json`;
    const universe = UniverseSchema.parse(JSON.parse(await readFile(universePath, "utf8")));
    const units = await loadUnits(dataDir);
    const enriched = await enrichUniverse({
      universe,
      units,
      client: makeClient(),
      log: (line) => console.log(line),
    });
    const outPath = str(flags.out) ?? universePath;
    await writeFile(outPath, JSON.stringify(enriched, null, 2), "utf8");
    console.log(`enriched universe written -> ${outPath}`);
    return;
  }


  if (command === "audit-meta") {
    const corpusId = str(flags.corpus) ?? "sherlock";
    const dataDir = str(flags.data) ?? `data/${corpusId}`;
    const universePath = str(flags.universe) ?? `${dataDir}/universe.json`;
    const universe = UniverseSchema.parse(JSON.parse(await readFile(universePath, "utf8")));
    const units = await loadUnits(dataDir);
    const { universe: corrected, report } = correctUnlockMetadata(universe, units);
    const outDir = `.unspoiled/audits/${corpusId}`;
    await mkdir(outDir, { recursive: true });
    await writeFile(`${outDir}/metadata-audit.json`, JSON.stringify(report, null, 2), "utf8");
    await writeFile(`${outDir}/universe.audited.json`, JSON.stringify(corrected, null, 2), "utf8");
    console.log(
      `metadata audit: ${report.corrected.length} corrected, ${report.review.length} for review -> ${outDir}`,
    );
    if (flags.write) {
      await writeFile(universePath, JSON.stringify(corrected, null, 2), "utf8");
      console.log(`wrote corrected universe -> ${universePath}`);
    }
    return;
  }

  if (command === "audit") {
    const corpusId = str(flags.corpus) ?? "sherlock";
    const dataDir = str(flags.data) ?? `data/${corpusId}`;
    const universePath = str(flags.universe) ?? `${dataDir}/universe.json`;
    const universe = UniverseSchema.parse(JSON.parse(await readFile(universePath, "utf8")));
    const units = await loadUnits(dataDir);
    let leaks = auditDeterministic(universe, units);
    console.log(`deterministic audit: ${leaks.length} leaks`);
    if (flags.llm) {
      const llmLeaks = await auditWithSavant({
        universe,
        units,
        client: makeClient(),
        log: (line) => console.log(line),
      });
      console.log(`savant audit: ${llmLeaks.length} leaks`);
      leaks = leaks.concat(llmLeaks);
    }
    const fixed = applyLeakFixes(universe, leaks);
    const outPath = str(flags.out) ?? universePath;
    await writeFile(outPath, JSON.stringify(fixed, null, 2), "utf8");
    console.log(`audited universe written -> ${outPath} (${leaks.length} fixed)`);
    return;
  }

  console.log(`Unspoiled CLI

Usage:
  unspoiled ingest  --corpus <id> [--input corpora/<id>] [--out data/<id>] [--max-unit-chars N]
  unspoiled compile --corpus <id> [--data data/<id>] [--max-units N] [--out <file>]
  unspoiled enrich  --corpus <id> [--universe <file>] [--out <file>]
  unspoiled audit   --corpus <id> [--llm] [--universe <file>] [--out <file>]
  unspoiled audit-meta --corpus <id> [--universe <file>] [--write]
  unspoiled ask     --corpus <id> --unit N --question "..." [--data data/<id>]
  unspoiled recap   --corpus <id> --unit N [--data data/<id>]
  unspoiled bench   --corpus <id> [--questions <file>] [--limit N] [--out <file>]
`);
}

main().catch((error) => {
  const failure = describeSavantFailure(error);
  console.error(formatSavantFailure(failure));
  process.exit(failure.kind === "billing" ? 2 : 1);
});
