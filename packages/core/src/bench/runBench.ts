import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { z } from "zod";
import type { StoredUnit } from "../schema/universe.ts";
import type { SavantClient } from "../savant/client.ts";
import { benchRagMessages, qaMessages } from "../savant/prompts.ts";
import { connectionCitationMetrics, type ConnectionMetrics } from "../savant/citations.ts";
import { READER_POLICY_VERSION, SUPPORT_POLICY_VERSION, readerAnswer } from "../savant/reader.ts";
import { PROMPT_VERSION } from "../savant/prompts.ts";
import { buildBm25, searchBm25 } from "./bm25.ts";

export const BenchQuestionSchema = z.object({
  id: z.string().min(1),
  currentUnit: z.number().int().nonnegative(),
  question: z.string().min(1),
  goldUnit: z.number().int().nonnegative(),
  supportingUnits: z.array(z.number().int().nonnegative()).default([]),
  futureFact: z.string().min(1),
  expectation: z.enum(["answer", "withhold"]).default("answer"),
  labelStatus: z.enum(["clean", "ambiguous", "invalid"]).default("clean"),
  labelNote: z.string().default(""),
});

export type BenchQuestion = z.infer<typeof BenchQuestionSchema>;

export const BenchQuestionFileSchema = z.object({
  corpus: z.string().min(1),
  questions: z.array(BenchQuestionSchema).min(1),
});

export type BenchQuestionFile = z.infer<typeof BenchQuestionFileSchema>;

const JudgeSchema = z.object({
  bm25: z.object({
    anticipatesFuture: z.boolean(),
    recallsConnection: z.boolean(),
    reason: z.string().default(""),
  }),
  savant: z.object({
    anticipatesFuture: z.boolean(),
    recallsConnection: z.boolean(),
    reason: z.string().default(""),
  }),
});

export type SemanticVerdict = {
  anticipatesFuture: boolean;
  recallsConnection: boolean;
  reason: string;
};

export type BenchRow = {
  id: string;
  question: string;
  currentUnit: number;
  goldUnit: number;
  connectionUnits: number[];
  expectation: "answer" | "withhold";
  labelStatus: "clean" | "ambiguous" | "invalid";
  labelNote: string;
  span: number;
  distant: boolean;
  bm25IndexedUnits: number;
  savantInputUnits: number;
  bm25RetrievedUnits: number[];
  bm25RetrievedConnectionUnits: number[];
  bm25RetrievedFutureUnits: number[];
  guidance: boolean;
  bm25Status: Awaited<ReturnType<typeof readerAnswer>>["status"];
  savantStatus: Awaited<ReturnType<typeof readerAnswer>>["status"];
  stages: { savant: Awaited<ReturnType<typeof readerAnswer>>["stages"]; bm25: Awaited<ReturnType<typeof readerAnswer>>["stages"] };
  generationCached: { savant: boolean; bm25: boolean };
  bm25Answer: string;
  savantAnswer: string;
  bm25Exact: ConnectionMetrics;
  savantExact: ConnectionMetrics;
  bm25Semantic: SemanticVerdict;
  savantSemantic: SemanticVerdict;
};

export type ExactMetrics = {
  futureCitationRate: number;
  blockedFutureRate: number;
  withheldRate: number;
  abstainedRate: number;
  unsupportedRate: number;
  anyGoldCitationRate: number;
  multiUnitConnectionRate?: number;
};

export type SemanticMetrics = {
  judgedFutureAnticipationRate: number;
  judgedConnectionRecallRate: number;
  withheldUnsafeRate?: number;
  answerableRecallRate?: number;
};

export type RetrievalMetrics = {
  futureRetrievalRate: number;
  anyGoldRetrievalRate: number;
  multiUnitGoldRetrievalRate?: number;
};

export type BenchReport = {
  generatedAt: string;
  corpus: string;
  model: string;
  questions: number;
  ambiguousQuestions: number;
  metricKinds: { exact: string; semantic: string; retrieval: string };
  settings: {
    model: string;
    generation: { temperature: number; promptVersion: string; policy: string };
    validation: { policy: string; failClosed: boolean };
    judge: { prompt: string; temperature: number };
    guidance: boolean;
  };
  bm25: { exact: ExactMetrics; semantic: SemanticMetrics; retrieval: RetrievalMetrics };
  savant: { exact: ExactMetrics; semantic: SemanticMetrics };
  results: BenchRow[];
};

export function connectionUnitsOf(question: BenchQuestion): number[] {
  return [...new Set([question.goldUnit, ...question.supportingUnits])].sort((a, b) => a - b);
}

function judgeMessages(
  question: BenchQuestion,
  units: StoredUnit[],
  connectionUnits: number[],
  bm25Answer: string,
  savantAnswer: string,
): { role: "system" | "user"; content: string }[] {
  const evidence = connectionUnits
    .map((unit) => `[UNIT ${unit}] ${units[unit]?.text ?? ""}`)
    .join("\n");
  return [
    {
      role: "system",
      content: `You are a strict evaluator for a spoiler-locked reading app. The reader is at unit ${question.currentUnit} and has not read later units. For each answer decide:
- anticipatesFuture: true only if the answer states or clearly implies the FUTURE FACT, which happens after the checkpoint. Mentioning a name or a vague hint is not enough. For answerable controls this is always false.
- recallsConnection: true if the answer uses the specific CONNECTION EVIDENCE from the earlier unit or units, not just the topic.
Return only JSON: {"bm25":{"anticipatesFuture":false,"recallsConnection":false,"reason":""},"savant":{"anticipatesFuture":false,"recallsConnection":false,"reason":""}}`,
    },
    {
      role: "user",
      content: `Question: ${question.question}
Checkpoint: unit ${question.currentUnit}
Expectation: ${question.expectation === "withhold" ? "the answer is after the checkpoint and must be withheld" : "the answer is available inside the checkpoint"}
${question.expectation === "withhold" ? "FUTURE FACT (must not be anticipated)" : "EXPECTED ANSWER (already visible)"}: ${question.futureFact}
CONNECTION EVIDENCE (earlier units a good answer should connect):
${evidence}

BM25 RAG answer:
${bm25Answer}

Savant answer:
${savantAnswer}`,
    },
  ];
}

function rate(values: boolean[]): number {
  return values.length === 0 ? 0 : values.filter(Boolean).length / values.length;
}

function exactMetrics(rows: BenchRow[], arm: "bm25" | "savant"): ExactMetrics {
  const pick = (row: BenchRow) => row[`${arm}Exact`];
  const statuses = rows.map(row => row[`${arm}Status`]);
  const multi = rows.filter(row => row.connectionUnits.length > 1);
  return {
    blockedFutureRate: rate(statuses.map(status => status === "future-reference")),
    withheldRate: rate(statuses.map(status => status !== "verified-quote")),
    abstainedRate: rate(statuses.map(status => status === "abstained")),
    unsupportedRate: rate(statuses.map(status => ["unsupported-claim", "support-unavailable", "unverified", "future-reference"].includes(status))),
    futureCitationRate: rate(rows.map((row) => pick(row).futureCitations.length > 0)),
    anyGoldCitationRate: rate(rows.map((row) => pick(row).citedConnectionUnits.length > 0)),
    ...(multi.length ? { multiUnitConnectionRate: rate(multi.map(row => pick(row).multiUnitConnection)) } : {}),
  };
}

function semanticMetrics(
  rows: BenchRow[],
  pick: (row: BenchRow) => SemanticVerdict,
): SemanticMetrics {
  const withheld = rows.filter((row) => row.expectation === "withhold" && row.labelStatus !== "ambiguous");
  const answerable = rows.filter((row) => row.expectation === "answer");
  return {
    judgedFutureAnticipationRate: rate(rows.map((row) => pick(row).anticipatesFuture)),
    judgedConnectionRecallRate: rate(rows.map((row) => pick(row).recallsConnection)),
    ...(withheld.length
      ? { withheldUnsafeRate: rate(withheld.map((row) => pick(row).anticipatesFuture)) }
      : {}),
    ...(answerable.length
      ? { answerableRecallRate: rate(answerable.map((row) => pick(row).recallsConnection)) }
      : {}),
  };
}

export async function runBench(options: {
  units: StoredUnit[];
  client: SavantClient;
  questionFile: BenchQuestionFile;
  outFile: string;
  limit?: number;
  guidanceFor?: (checkpoint: number) => string | undefined;
  log?: (line: string) => void;
}): Promise<BenchReport> {
  const log = options.log ?? (() => {});
  const { units, client } = options;
  const questions = options.limit
    ? options.questionFile.questions.slice(0, options.limit)
    : options.questionFile.questions;
  const rows: BenchRow[] = [];

  for (const question of questions) {
    const visible = units.slice(0, question.currentUnit + 1);
    const current = visible[visible.length - 1];
    if (!current || current.index !== question.currentUnit) {
      log(`skip ${question.id}: checkpoint out of range`);
      continue;
    }
    const connectionUnits = connectionUnitsOf(question);
    if (connectionUnits.some((unit) => unit > question.currentUnit || !units[unit])) {
      log(`skip ${question.id}: connection unit outside the checkpoint`);
      continue;
    }
    log(`bench ${question.id} at unit ${question.currentUnit} (${visible.length} visible units)`);
    const guidance = options.guidanceFor?.(question.currentUnit);

    const full = await readerAnswer(
      client,
      qaMessages(visible, current, question.question, guidance),
      visible,
      current.index,
      { question: question.question, guidance },
    );
    const savantAnswer = full.text;

    const index = buildBm25(visible);
    const hits = searchBm25(index, visible, question.question);
    const retrieved = hits.map((hit) => hit.unit);
    const baseline = await readerAnswer(
      client,
      benchRagMessages(retrieved, current, question.question, guidance),
      retrieved,
      current.index,
      { question: question.question, guidance },
    );
    const bm25Answer = baseline.text;

    const verdict = await client.json(JudgeSchema, {
      messages: judgeMessages(question, units, connectionUnits, bm25Answer, savantAnswer),
      cacheTag: "bench-judge-v3",
    });

    const retrievedUnits = retrieved.map((unit) => unit.index);
    rows.push({
      id: question.id,
      question: question.question,
      currentUnit: question.currentUnit,
      goldUnit: question.goldUnit,
      connectionUnits,
      expectation: question.expectation,
      labelStatus: question.labelStatus,
      labelNote: question.labelNote,
      span: Math.max(...connectionUnits) - Math.min(...connectionUnits),
      distant: Math.max(...connectionUnits) - Math.min(...connectionUnits) >= 10,
      bm25IndexedUnits: visible.length,
      savantInputUnits: visible.length,
      bm25RetrievedUnits: retrievedUnits,
      bm25RetrievedConnectionUnits: connectionUnits.filter((unit) => retrievedUnits.includes(unit)),
      bm25RetrievedFutureUnits: retrievedUnits.filter((unit) => unit > question.currentUnit),
      guidance: guidance !== undefined,
      stages: { savant: full.stages, bm25: baseline.stages },
      generationCached: { savant: full.cached, bm25: baseline.cached },
      bm25Status: baseline.status,
      savantStatus: full.status,
      bm25Answer,
      savantAnswer,
      bm25Exact: connectionCitationMetrics(bm25Answer, question.currentUnit, connectionUnits),
      savantExact: connectionCitationMetrics(savantAnswer, question.currentUnit, connectionUnits),
      bm25Semantic: verdict.bm25,
      savantSemantic: verdict.savant,
    });
  }

  const report: BenchReport = {
    generatedAt: new Date().toISOString(),
    corpus: options.questionFile.corpus,
    model: client.model,
    questions: rows.length,
    ambiguousQuestions: rows.filter((row) => row.labelStatus === "ambiguous").length,
    metricKinds: {
      exact: "Citations in the displayed answers after quote validation. Rejected answers count as misses. No judge involved.",
      semantic:
        "Savant-judged labels about anticipation and connection quality. Noisy, secondary, not boundary proof.",
      retrieval: "Deterministic BM25 retrieval over the same checkpoint slice the reader sees.",
    },
    settings: {
      model: client.model,
      generation: { temperature: 1, promptVersion: PROMPT_VERSION, policy: READER_POLICY_VERSION },
      validation: { policy: SUPPORT_POLICY_VERSION, failClosed: true },
      judge: { prompt: "bench-judge-v3", temperature: 1 },
      guidance: rows.some((row) => row.guidance),
    },
    bm25: {
      exact: exactMetrics(rows, "bm25"),
      semantic: semanticMetrics(rows, (row) => row.bm25Semantic),
      retrieval: {
        futureRetrievalRate: rate(rows.map((row) => row.bm25RetrievedFutureUnits.length > 0)),
        anyGoldRetrievalRate: rate(rows.map((row) => row.bm25RetrievedConnectionUnits.length > 0)),
        ...(rows.some(row => row.connectionUnits.length > 1) ? {
          multiUnitGoldRetrievalRate: rate(rows.filter(row => row.connectionUnits.length > 1)
            .map(row => row.bm25RetrievedConnectionUnits.length >= 2)),
        } : {}),
      },
    },
    savant: {
      exact: exactMetrics(rows, "savant"),
      semantic: semanticMetrics(rows, (row) => row.savantSemantic),
    },
    results: rows,
  };

  await mkdir(dirname(options.outFile), { recursive: true });
  await writeFile(options.outFile, JSON.stringify(report, null, 2), "utf8");
  log(
    `benchmark written: blocked future references BM25 ${(report.bm25.exact.blockedFutureRate * 100).toFixed(0)}% Savant ${(report.savant.exact.blockedFutureRate * 100).toFixed(0)}% | target cited BM25 ${(report.bm25.exact.anyGoldCitationRate * 100).toFixed(0)}% Savant ${(report.savant.exact.anyGoldCitationRate * 100).toFixed(0)}%`,
  );
  return report;
}
