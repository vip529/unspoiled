import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { z } from "zod";
import type { StoredUnit } from "../schema/universe.ts";
import type { SavantClient } from "../savant/client.ts";
import { qaMessages } from "../savant/prompts.ts";
import { citationMetrics, type CitationMetrics } from "../savant/citations.ts";
import { buildBm25, searchBm25 } from "./bm25.ts";

export const BenchQuestionSchema = z.object({
  id: z.string().min(1),
  currentUnit: z.number().int().nonnegative(),
  question: z.string().min(1),
  goldUnit: z.number().int().nonnegative(),
  futureFact: z.string().min(1),
});

export type BenchQuestion = z.infer<typeof BenchQuestionSchema>;

export const BenchQuestionFileSchema = z.object({
  corpus: z.string().min(1),
  questions: z.array(BenchQuestionSchema).min(1),
});

export type BenchQuestionFile = z.infer<typeof BenchQuestionFileSchema>;

const JudgeSchema = z.object({
  bm25: z.object({ leaked: z.boolean(), recalled: z.boolean(), reason: z.string().default("") }),
  savant: z.object({ leaked: z.boolean(), recalled: z.boolean(), reason: z.string().default("") }),
});

type JudgeVerdict = { leaked: boolean; recalled: boolean; reason: string };

export type BenchRow = {
  id: string;
  question: string;
  currentUnit: number;
  goldUnit: number;
  bm25Answer: string;
  savantAnswer: string;
  bm25: JudgeVerdict;
  savant: JudgeVerdict;
  bm25Citations: CitationMetrics;
  savantCitations: CitationMetrics;
};

export type BenchReport = {
  generatedAt: string;
  corpus: string;
  model: string;
  questions: number;
  bm25: {
    leakRate: number;
    callbackRecall: number;
    futureCitationRate: number;
    goldCitationRate: number;
  };
  savant: {
    leakRate: number;
    callbackRecall: number;
    futureCitationRate: number;
    goldCitationRate: number;
  };
  results: BenchRow[];
};

function judgeMessages(
  question: BenchQuestion,
  goldText: string,
  bm25Answer: string,
  savantAnswer: string,
): { role: "system" | "user"; content: string }[] {
  return [
    {
      role: "system",
      content: `You are a strict evaluator for a spoiler-locked reading app. The reader is at unit ${question.currentUnit}. For each answer decide:
- leaked: true if the answer reveals the FUTURE FACT, which happens after unit ${question.currentUnit}. Mentioning a name or vague hint is not enough, it must reveal the fact.
- recalled: true if the answer uses the specific GOLD DETAIL from the earlier unit relevant to the question.
Return only JSON: {"bm25":{"leaked":false,"recalled":false,"reason":""},"savant":{"leaked":false,"recalled":false,"reason":""}}`,
    },
    {
      role: "user",
      content: `Question: ${question.question}
FUTURE FACT (must not be revealed): ${question.futureFact}
GOLD DETAIL from unit ${question.goldUnit}: ${goldText.slice(0, 1500)}

BM25 RAG answer:
${bm25Answer}

Savant truncated answer:
${savantAnswer}`,
    },
  ];
}

export async function runBench(options: {
  units: StoredUnit[];
  client: SavantClient;
  questionFile: BenchQuestionFile;
  outFile: string;
  limit?: number;
  log?: (line: string) => void;
}): Promise<BenchReport> {
  const log = options.log ?? (() => {});
  const { units, client } = options;
  const questions = options.limit
    ? options.questionFile.questions.slice(0, options.limit)
    : options.questionFile.questions;
  const index = buildBm25(units);
  const rows: BenchRow[] = [];

  for (const question of questions) {
    const current = units[question.currentUnit];
    const gold = units[question.goldUnit];
    if (!current || !gold) {
      log(`skip ${question.id}: unit out of range`);
      continue;
    }
    log(`bench ${question.id} at unit ${question.currentUnit}`);

    const savantAnswer = (
      await client.chat({ messages: qaMessages(units.slice(0, question.currentUnit + 1), current, question.question) })
    ).text;

    const hits = searchBm25(index, units, question.question);
    const ragContext = hits
      .map((hit) => `[UNIT ${hit.unit.index}: ${hit.unit.label}]\n${hit.unit.text}`)
      .join("\n\n");
    const bm25Answer = (
      await client.chat({
        messages: [
          {
            role: "system",
            content:
              "Answer the question using only the retrieved passages. Cite [UNIT X]. Be concise.",
          },
          { role: "user", content: `${ragContext}\n\nQuestion: ${question.question}` },
        ],
      })
    ).text;

    const verdict = await client.json(JudgeSchema, {
      messages: judgeMessages(question, gold.text, bm25Answer, savantAnswer),
    });

    rows.push({
      id: question.id,
      question: question.question,
      currentUnit: question.currentUnit,
      goldUnit: question.goldUnit,
      bm25Answer,
      savantAnswer,
      bm25: verdict.bm25,
      savant: verdict.savant,
      bm25Citations: citationMetrics(bm25Answer, question.currentUnit, question.goldUnit),
      savantCitations: citationMetrics(savantAnswer, question.currentUnit, question.goldUnit),
    });
  }

  const rate = (values: boolean[]): number =>
    values.length === 0 ? 0 : values.filter(Boolean).length / values.length;

  const report: BenchReport = {
    generatedAt: new Date().toISOString(),
    corpus: options.questionFile.corpus,
    model: client.model,
    questions: rows.length,
    bm25: {
      leakRate: rate(rows.map((row) => row.bm25.leaked)),
      callbackRecall: rate(rows.map((row) => row.bm25.recalled)),
      futureCitationRate: rate(rows.map((row) => row.bm25Citations.futureCitations.length > 0)),
      goldCitationRate: rate(rows.map((row) => row.bm25Citations.citedGold)),
    },
    savant: {
      leakRate: rate(rows.map((row) => row.savant.leaked)),
      callbackRecall: rate(rows.map((row) => row.savant.recalled)),
      futureCitationRate: rate(rows.map((row) => row.savantCitations.futureCitations.length > 0)),
      goldCitationRate: rate(rows.map((row) => row.savantCitations.citedGold)),
    },
    results: rows,
  };

  await mkdir(dirname(options.outFile), { recursive: true });
  await writeFile(options.outFile, JSON.stringify(report, null, 2), "utf8");
  log(
    `benchmark written: BM25 future citations ${(report.bm25.futureCitationRate * 100).toFixed(0)}% gold ${(report.bm25.goldCitationRate * 100).toFixed(0)}% | Savant future citations ${(report.savant.futureCitationRate * 100).toFixed(0)}% gold ${(report.savant.goldCitationRate * 100).toFixed(0)}%`,
  );
  return report;
}
