import { z } from "zod";
import {
  CallbackSchema,
  EdgeSchema,
  MysterySchema,
  UniverseSchema,
  type StoredUnit,
  type Universe,
} from "../schema/universe.ts";
import {
  JsonValidationError,
  parseWithSchema,
  type ChatMessage,
  type SavantClient,
} from "../savant/client.ts";
import { formatUnits } from "../savant/prompts.ts";
import { dropPaths, verifyUniverse } from "./grounding.ts";

export const ENRICH_PROMPT_VERSION = "thread-enricher-v1";

export const EnrichmentSchema = z.object({
  edges: z.array(EdgeSchema).default([]),
  mysteries: z.array(MysterySchema).default([]),
  callbacks: z.array(CallbackSchema).default([]),
});

export type Enrichment = z.infer<typeof EnrichmentSchema>;

export function enrichmentMessages(units: StoredUnit[], universe: Universe): ChatMessage[] {
  const cast = universe.characters.map((character) => `${character.id}: ${character.name}`).join("\n");
  return [
    {
      role: "system",
      content: `You are the Thread Enricher for Unspoiled, a spoiler-locked reader. You receive a complete saga and the known cast of an already compiled universe. Find the narrative threads a reader experiences as open questions, payoffs and long-range echoes, plus relationship moments that matter.

Return one JSON object:
{"edges":[{"from":"id","to":"id","type":"ally|rival|betrayal|family|mentor","unlockUnit":0,"description":"...","quote":"verbatim","unitId":"u0"}],"mysteries":[{"id":"slug","title":"...","question":"...","openedUnit":0,"resolvedUnit":null,"quotes":[{"unitId":"u0","quote":"verbatim"}]}],"callbacks":[{"id":"slug","fromUnit":0,"toUnit":10,"note":"...","quotes":[{"unitId":"u0","quote":"verbatim"}]}]}

Rules:
- Edge endpoints must be ids from the known cast list, never new names.
- Every unit number is a global unit index from the labels in the text.
- Every quote must be a verbatim substring of the referenced unit, and unitId must be "u<index>".
- A mystery opens when the question first arises and resolves at the unit where the answer is revealed, or null.
- A callback links fromUnit (earlier moment) to toUnit (later payoff), with fromUnit <= toUnit.
- Prefer threads spanning at least 10 units. Do not duplicate obvious entries.
- Caps: 60 edges, 80 mysteries, 60 callbacks.

Return only the JSON object.`,
    },
    {
      role: "user",
      content: `Known cast:\n${cast}\n\nSaga:\n${formatUnits(units)}`,
    },
  ];
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function mergeEnrichment(universe: Universe, enrichment: Enrichment): Universe {
  const characterIds = new Set(universe.characters.map((character) => character.id));
  const edgeKeys = new Set(universe.edges.map((edge) => `${edge.from}-${edge.to}-${edge.unlockUnit}`));
  const mysteryKeys = new Set(universe.mysteries.map((mystery) => normalize(mystery.title)));
  const callbackKeys = new Set(universe.callbacks.map((callback) => `${callback.fromUnit}-${callback.toUnit}`));

  const edges = [...universe.edges];
  for (const edge of enrichment.edges) {
    const key = `${edge.from}-${edge.to}-${edge.unlockUnit}`;
    if (!characterIds.has(edge.from) || !characterIds.has(edge.to) || edgeKeys.has(key)) continue;
    edgeKeys.add(key);
    edges.push(edge);
  }

  const mysteries = [...universe.mysteries];
  for (const mystery of enrichment.mysteries) {
    const key = normalize(mystery.title);
    if (mysteryKeys.has(key)) continue;
    mysteryKeys.add(key);
    mysteries.push(mystery);
  }

  const callbacks = [...universe.callbacks];
  for (const callback of enrichment.callbacks) {
    const key = `${callback.fromUnit}-${callback.toUnit}`;
    if (callbackKeys.has(key)) continue;
    callbackKeys.add(key);
    callbacks.push(callback);
  }

  return { ...universe, edges, mysteries, callbacks };
}

export async function enrichUniverse(options: {
  universe: Universe;
  units: StoredUnit[];
  client: SavantClient;
  log?: (line: string) => void;
}): Promise<Universe> {
  const log = options.log ?? (() => {});
  const messages = enrichmentMessages(options.units, options.universe);
  log(`thread enrichment over ${options.units.length} units`);
  let text = (await options.client.chat({ messages, json: true })).text;

  let enrichment: Enrichment | null = null;
  for (let attempt = 0; attempt <= 2; attempt += 1) {
    try {
      enrichment = parseWithSchema(EnrichmentSchema, text);
      break;
    } catch (error) {
      if (!(error instanceof JsonValidationError) || attempt === 2) throw error;
      const issues = error.issues
        .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
        .join("\n");
      log(`enrichment schema repair ${attempt + 1}: ${error.issues.length} issues`);
      text = (
        await options.client.chat({
          messages: [
            ...messages,
            { role: "assistant", content: text },
            {
              role: "user",
              content: `Your JSON failed validation. Fix these issues and return the complete JSON object:\n${issues}`,
            },
          ],
          json: true,
        })
      ).text;
    }
  }
  if (!enrichment) throw new Error("Enrichment failed");

  log(
    `enrichment: +${enrichment.edges.length} edges, +${enrichment.mysteries.length} mysteries, +${enrichment.callbacks.length} callbacks proposed`,
  );

  const merged = mergeEnrichment(options.universe, enrichment);
  const failures = verifyUniverse(merged, options.units);
  const cleaned = failures.length > 0 ? dropPaths(merged, failures.map((failure) => failure.path)) : merged;
  const remaining = verifyUniverse(cleaned, options.units);
  if (remaining.length > 0) {
    throw new Error(`Enrichment left ungrounded entries: ${remaining.map((f) => f.path).join(", ")}`);
  }

  const result = UniverseSchema.parse({
    ...cleaned,
    meta: { ...options.universe.meta, createdAt: new Date().toISOString() },
  });
  log(
    `enriched universe: ${result.characters.length} characters, ${result.edges.length} edges, ${result.mysteries.length} mysteries, ${result.callbacks.length} callbacks`,
  );
  return result;
}
