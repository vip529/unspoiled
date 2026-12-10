import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import {
  UniverseDraftSchema,
  UniverseSchema,
  type CorpusManifest,
  type StoredUnit,
  type Universe,
  type UniverseDraft,
} from "../schema/universe.ts";
import { JsonValidationError, parseWithSchema, SavantClient, type ChatMessage } from "../savant/client.ts";
import { groundingRepairMessages, PROMPT_VERSION, worldCompilerMessages } from "../savant/prompts.ts";
import { dropPaths, verifyUniverse } from "./grounding.ts";
import { applyLeakFixes, auditDeterministic } from "./audit.ts";

const COMPILER_VERSION = "0.1.0";
const MAX_REPAIR_LOOPS = 2;

export type CompileOptions = {
  title: string;
  corpusId: string;
  units: StoredUnit[];
  manifest: CorpusManifest;
  client: SavantClient;
  outFile: string;
  log?: (line: string) => void;
};

async function parseDraftWithRepair(
  client: SavantClient,
  messages: ChatMessage[],
  initialText: string,
  log: (line: string) => void,
): Promise<UniverseDraft> {
  let text = initialText;
  let conversation = messages;
  for (let attempt = 0; ; attempt += 1) {
    try {
      return parseWithSchema(UniverseDraftSchema, text);
    } catch (error) {
      if (!(error instanceof JsonValidationError) || attempt >= MAX_REPAIR_LOOPS) throw error;
      log(`schema repair ${attempt + 1}: ${error.issues.length} issues`);
      const issues = error.issues
        .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
        .join("\n");
      conversation = [
        ...conversation,
        { role: "assistant", content: text },
        {
          role: "user",
          content: `Your JSON failed validation. Fix these issues and return the complete JSON object:\n${issues}`,
        },
      ];
      text = (await client.chat({ messages: conversation, json: true })).text;
      log(`schema repair ${attempt + 1}: response received`);
    }
  }
}

export async function compileUniverse(options: CompileOptions): Promise<Universe> {
  const log = options.log ?? (() => {});
  const { client, units, title } = options;
  const messages = worldCompilerMessages(units, title);
  const totalTokens = units.reduce((sum, unit) => sum + unit.tokens, 0);
  log(`world compile: ${units.length} units, ~${totalTokens} tokens, model ${client.model}`);

  const first = await client.chat({ messages, json: true });
  log(`stage 1 response: ${first.text.length} chars${first.cached ? " (cache hit)" : ""}`);
  let draft = await parseDraftWithRepair(client, messages, first.text, log);

  let failures = verifyUniverse(draft, units);
  for (let loop = 0; failures.length > 0 && loop < MAX_REPAIR_LOOPS; loop += 1) {
    log(`grounding repair ${loop + 1}: ${failures.length} failures`);
    const repairMessages = groundingRepairMessages(title, failures, JSON.stringify(draft));
    const repaired = await client.chat({ messages: repairMessages, json: true });
    try {
      draft = parseWithSchema(UniverseDraftSchema, repaired.text);
    } catch (error) {
      log(`grounding repair ${loop + 1}: invalid output, keeping previous draft`);
      break;
    }
    failures = verifyUniverse(draft, units);
  }

  if (failures.length > 0) {
    log(`dropping ${failures.length} ungrounded entries`);
    draft = dropPaths(draft, failures.map((failure) => failure.path));
    const remaining = verifyUniverse(draft, units);
    if (remaining.length > 0) {
      throw new Error(`Ungrounded entries survived cleanup: ${remaining.map((f) => f.path).join(", ")}`);
    }
  }

  const leaks = auditDeterministic(draft, units);
  if (leaks.length > 0) {
    log(`spoiler audit: ${leaks.length} leaks, redacting`);
    draft = applyLeakFixes(draft, leaks);
  }

  const universe = UniverseSchema.parse({
    ...draft,
    meta: {
      title,
      corpusId: options.corpusId,
      unitCount: units.length,
      corpusHash: options.manifest.corpusHash,
      model: client.model,
      promptVersion: PROMPT_VERSION,
      compilerVersion: COMPILER_VERSION,
      createdAt: new Date().toISOString(),
    },
  });

  await mkdir(dirname(options.outFile), { recursive: true });
  await writeFile(options.outFile, JSON.stringify(universe, null, 2), "utf8");
  log(
    `universe written: ${universe.characters.length} characters, ${universe.edges.length} edges, ${universe.mysteries.length} mysteries, ${universe.callbacks.length} callbacks`,
  );
  return universe;
}
