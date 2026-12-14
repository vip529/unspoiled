import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  PROMPT_VERSION,
  SavantClient,
  StoredUnitSchema,
  UniverseSchema,
  buildReaderGuidance,
  correctUnlockMetadata,
  formatGuidance,
  qaMessages,
  readerAnswer,
  sliceUnitsForReader,
} from "@unspoiled/core";

const root = "examples/offline-sherlock/data/sherlock";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const rawUniverse = UniverseSchema.parse(
  JSON.parse(readFileSync(join(root, "universe.json"), "utf8")),
);
const units = readFileSync(join(root, "units.jsonl"), "utf8")
  .trim()
  .split("\n")
  .map((line) => StoredUnitSchema.parse(JSON.parse(line)));

const universe = correctUnlockMetadata(rawUniverse, units).universe;

const QUESTIONS: Array<[number, string]> = [
  [3, "How did Holmes know Watson had come from Afghanistan?"],
  [7, "How did Holmes know Watson had come from Afghanistan?"],
  [3, "What is Holmes's job?"],
  [7, "What is Holmes's job?"],
];

const client = SavantClient.fromEnv(process.env, {
  cacheDir: ".unspoiled/cache",
  promptVersion: PROMPT_VERSION,
});

const saved = [];
for (const [unit, question] of QUESTIONS) {
  const reader = sliceUnitsForReader(units, unit);
  const current = reader.units[reader.units.length - 1]!;
  const guidance = formatGuidance(
    buildReaderGuidance(universe, reader.currentUnit),
  );
  const result = await readerAnswer(
    client,
    qaMessages(reader.units, current, question, guidance),
    reader.units,
    reader.currentUnit,
    { question, guidance },
  );
  console.log(
    `\n[${current.label}] ${question}\n${result.status}: ${result.text}`,
  );
  saved.push({
    unit: reader.currentUnit,
    label: current.label,
    question,
    answer: result.text,
  });
}

writeFileSync(
  join(root, "saved-answers.json"),
  `${JSON.stringify(saved, null, 2)}\n`,
);
