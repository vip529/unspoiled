import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite";
import { readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  PROMPT_VERSION,
  SavantClient,
  UniverseSchema,
  buildReaderGuidance,
  correctUnlockMetadata,
  formatGuidance,
  describeSavantFailure,
  readerAnswer,
  qaMessages,
  recapMessages,
  sliceUnitsForReader,
  type StoredUnit,
  type Universe,
} from "@unspoiled/core";

const repoRoot = resolve(process.cwd(), "../..");
const dataRoot = process.env.UNSPOILED_DATA_DIR
  ? resolve(repoRoot, process.env.UNSPOILED_DATA_DIR)
  : join(repoRoot, "data");

const envPath = join(repoRoot, ".env.local");
if (!process.env.UNSPOILED_OFFLINE && existsSync(envPath)) process.loadEnvFile(envPath);

const unitsCache = new Map<string, StoredUnit[]>();
const universeCache = new Map<string, Universe>();

function sendJson(res: ServerResponse, status: number, data: unknown): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(data));
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk as Buffer));
  return Buffer.concat(chunks).toString("utf8");
}

function validCorpus(corpus: string): boolean {
  return /^[a-zA-Z0-9_-]+$/.test(corpus);
}

function universeFile(corpus: string): string | null {
  const full = join(dataRoot, corpus, "universe.json");
  if (existsSync(full)) return full;
  const small = join(dataRoot, corpus, "universe.small.json");
  if (existsSync(small)) return small;
  return null;
}

async function loadUniverseCached(corpus: string): Promise<Universe | null> {
  const cached = universeCache.get(corpus);
  if (cached) return cached;
  const file = universeFile(corpus);
  if (!file) return null;
  const raw = UniverseSchema.parse(JSON.parse(await readFile(file, "utf8")));
  const units = await loadUnitsCached(corpus);
  const corrected = correctUnlockMetadata(raw, units).universe;
  universeCache.set(corpus, corrected);
  return corrected;
}

async function loadUnitsCached(corpus: string): Promise<StoredUnit[]> {
  const cached = unitsCache.get(corpus);
  if (cached) return cached;
  const raw = await readFile(join(dataRoot, corpus, "units.jsonl"), "utf8");
  const units = raw
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as StoredUnit);
  unitsCache.set(corpus, units);
  return units;
}

function corpusUnits(units: StoredUnit[]) {
  return units.map((unit) => ({
    index: unit.index,
    id: unit.id,
    label: unit.label,
    tokens: unit.tokens,
    sourceFile: unit.sourceFile,
  }));
}

async function handleApi(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts[0] !== "api") return;
  const rest = parts.slice(1);

  if (rest.length === 1 && rest[0] === "corpora") {
    const entries = await readdir(dataRoot, { withFileTypes: true });
    const corpora = entries
      .filter((entry) => entry.isDirectory() && universeFile(entry.name))
      .map((entry) => ({ id: entry.name }));
    sendJson(res, 200, corpora);
    return;
  }

  const corpus = rest[0];
  if (!corpus || !validCorpus(corpus)) {
    sendJson(res, 400, { error: "Invalid corpus" });
    return;
  }

  if (rest.length === 2 && rest[1] === "capabilities") {
    sendJson(res, 200, { ask: Boolean(process.env.SUBQ_API_KEY) });
    return;
  }

  if (rest.length === 2 && rest[1] === "universe") {
    const universe = await loadUniverseCached(corpus);
    if (!universe) {
      sendJson(res, 404, { error: `No universe for ${corpus}` });
      return;
    }
    sendJson(res, 200, universe);
    return;
  }

  if (rest.length === 2 && rest[1] === "units") {
    const units = await loadUnitsCached(corpus);
    sendJson(res, 200, corpusUnits(units));
    return;
  }

  if (rest.length === 3 && rest[1] === "unit") {
    const index = Number(rest[2]);
    const units = await loadUnitsCached(corpus);
    const unit = units[index];
    if (!unit) {
      sendJson(res, 404, { error: `Unit ${index} not found` });
      return;
    }
    sendJson(res, 200, { index: unit.index, id: unit.id, label: unit.label, text: unit.text, tokens: unit.tokens });
    return;
  }

  if (rest.length === 2 && rest[1] === "benchmark") {
    const files = ["benchmark.json", "benchmark-reader.json"]
      .map(name => join(dataRoot, corpus, name)).filter(file => existsSync(file));
    if (!files.length) {
      sendJson(res, 404, { error: "No benchmark yet" });
      return;
    }
    const reports = await Promise.all(files.map(async file => JSON.parse(await readFile(file, "utf8"))));
    const report = reports.sort((a, b) => String(b.generatedAt ?? "").localeCompare(String(a.generatedAt ?? "")))[0];
    // Evaluation prompts, answers and rejected claims may contain later events.
    // Only return the numeric results and statuses used by the reader.
    const results = report.results?.map((row: Record<string, unknown>, index: number) => ({
      question: `Question ${index + 1}`,
      bm25Status: row.bm25Status, savantStatus: row.savantStatus,
      bm25Exact: row.bm25Exact ?? row.bm25Citations,
      savantExact: row.savantExact ?? row.savantCitations,
    }));
    sendJson(res, 200, { ...report, results });
    return;
  }

  if (rest.length === 2 && (rest[1] === "ask" || rest[1] === "recap")) {
    if (req.method !== "POST") {
      sendJson(res, 405, { error: "Use POST" });
      return;
    }
    const body = JSON.parse((await readBody(req)) || "{}") as { unit?: number; question?: string };
    const units = await loadUnitsCached(corpus);
    const reader = sliceUnitsForReader(units, Number(body.unit ?? 0));
    const unitIndex = reader.currentUnit;
    const current = reader.units[reader.units.length - 1];
    if (!current) {
      sendJson(res, 400, { error: "Unit out of range" });
      return;
    }
    const sliced = reader.units;
    const slicedTokens = reader.tokens;
    if (slicedTokens > 3_600_000) {
      sendJson(res, 413, {
        error: `Spoiler-safe slice is ~${slicedTokens} tokens, over the 4M safety margin`,
      });
      return;
    }
    const question = (body.question ?? "").trim();
    if (rest[1] === "ask" && question.length === 0) {
      sendJson(res, 400, { error: "Empty question" });
      return;
    }
    let client: SavantClient;
    try {
      client = SavantClient.fromEnv(process.env, {
        cacheDir: join(repoRoot, ".unspoiled/cache"),
        promptVersion: PROMPT_VERSION,
      });
    } catch {
      sendJson(res, 503, { error: "SUBQ_API_KEY is not set on the server" });
      return;
    }
    const universe = await loadUniverseCached(corpus);
    const guidance = universe
      ? formatGuidance(buildReaderGuidance(universe, unitIndex))
      : undefined;
    const messages =
      rest[1] === "ask"
        ? qaMessages(sliced, current, question, guidance)
        : recapMessages(sliced, current, guidance);
    let result: Awaited<ReturnType<typeof readerAnswer>>;
    try {
      result = await readerAnswer(
        client,
        messages,
        sliced,
        unitIndex,
        { question: rest[1] === "ask" ? question : "", guidance },
      );
    } catch (error) {
      const failure = describeSavantFailure(error);
      const status =
        failure.kind === "billing"
          ? 402
          : failure.kind === "access"
            ? 401
            : failure.kind === "rate-limit"
              ? 429
              : failure.kind === "timeout"
                ? 504
                : failure.kind === "unavailable"
                  ? 503
                  : failure.kind === "invalid-request"
                    ? 400
                    : 500;
      sendJson(res, status, {
        error: failure.message,
        kind: failure.kind,
        title: failure.title,
        retryable: failure.retryable,
      });
      return;
    }
    sendJson(res, 200, {
      answer: result.text,
      cached: result.cached,
      lock: { from: 0, to: unitIndex, label: current.label },
      promptTokensEstimate: sliced.reduce((sum, unit) => sum + unit.tokens, 0),
    });
    return;
  }

  sendJson(res, 404, { error: "Unknown endpoint" });
}

export function apiPlugin(): Plugin {
  return {
    name: "unspoiled-api",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        if (!url.pathname.startsWith("/api/")) {
          next();
          return;
        }
        handleApi(req, res, url).catch((error: unknown) => {
          sendJson(res, 500, { error: error instanceof Error ? error.message : String(error) });
        });
      });
    },
  };
}
