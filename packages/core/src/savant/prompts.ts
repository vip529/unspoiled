import type { StoredUnit } from "../schema/universe.ts";
import type { ChatMessage } from "./client.ts";

export const PROMPT_VERSION = "world-compiler-v2";

export function formatUnits(units: StoredUnit[]): string {
  return units.map((unit) => `[UNIT ${unit.index}: ${unit.label}]\n${unit.text}`).join("\n\n");
}

const WORLD_COMPILER_SYSTEM = `You are the World Compiler for Unspoiled, a spoiler-locked reader for giant sagas.
You receive a complete saga as chronologically ordered units. Read all of it in one pass and emit a single JSON object, no markdown, matching exactly this shape:

{
  "characters": [{
    "id": "slug",
    "name": "Canonical name",
    "aliases": ["other names"],
    "firstAppearanceUnit": 0,
    "bioAtUnit": [{ "unlockUnit": 0, "text": "what the reader knows at this point" }],
    "statusAtUnit": [{ "unlockUnit": 0, "status": "alive" | "dead" | "missing" }],
    "milestones": [{ "unlockUnit": 0, "teaseLabel": "short non-spoiling hint", "text": "the full event", "quote": "verbatim source quote", "unitId": "u0" }]
  }],
  "factions": [{ "id": "slug", "name": "Name", "description": "", "members": ["character-id"] }],
  "edges": [{ "from": "character-id", "to": "character-id", "type": "ally" | "rival" | "betrayal" | "family" | "mentor", "unlockUnit": 0, "description": "relationship at this point", "quote": "verbatim", "unitId": "u0" }],
  "mysteries": [{ "id": "slug", "title": "", "question": "", "openedUnit": 0, "resolvedUnit": null, "quotes": [{ "unitId": "u0", "quote": "verbatim" }] }],
  "callbacks": [{ "id": "slug", "fromUnit": 0, "toUnit": 10, "note": "why it matters", "quotes": [{ "unitId": "u0", "quote": "verbatim" }] }]
}

Hard rules:
1. unlockUnit is the exact unit index where a reader first learns that fact. A fact stamped at unit N must be fully knowable from units 0..N, never from later ones.
2. teaseLabel must hint without spoiling the outcome.
3. Every quote must be a verbatim substring of the referenced unit text, and unitId must be that unit, formatted "u<index>".
4. Prefer long-range callbacks separated by at least 10 units.
5. A mystery's resolvedUnit is the unit where it is revealed, or null if unresolved. openedUnit is where it is first raised.
6. Edges describe how the relationship stands at unlockUnit. Use betrayal for a turn against someone, rival for opposition, ally for cooperation.
7. Cover the major cast and the important relationships. Quality over quantity.
Caps: 60 characters, 40 factions, 300 edges, 120 mysteries, 80 callbacks.

Return only the JSON object.`;

export function worldCompilerMessages(units: StoredUnit[], title: string): ChatMessage[] {
  return [
    { role: "system", content: WORLD_COMPILER_SYSTEM },
    {
      role: "user",
      content: `Saga: ${title}. Total units: ${units.length}.\n\n${formatUnits(units)}`,
    },
  ];
}

export function groundingRepairMessages(
  title: string,
  failures: { path: string; reason: string; detail: string }[],
  previousJson: string,
): ChatMessage[] {
  const list = failures
    .map((failure, i) => `${i + 1}. ${failure.path}: ${failure.reason} (${failure.detail})`)
    .join("\n");
  return [
    {
      role: "system",
      content: `You are repairing the JSON universe for "${title}". Fix every listed grounding failure. Quotes must be verbatim substrings of the cited unit. unitId must exist and be "u<index>". unlockUnit must be greater than or equal to the cited unit index. Drop an entry only if it cannot be fixed. Return the complete corrected JSON object, no markdown.`,
    },
    { role: "user", content: `Failures:\n${list}\n\nPrevious JSON:\n${previousJson}` },
  ];
}

const READER_RULES = `You are the Spoiler-Locked Reader for Unspoiled. You receive source units only up to the reader's current position, never later ones.

Rules:
1. Answer only from the provided units. Do not use outside knowledge of this work, its later parts, adaptations, summaries or wikis.
2. For every factual claim, cite [UNIT X] and include a short verbatim quote from that unit.
3. If the provided units do not establish the answer, abstain: say "The text so far does not establish this." Do not guess or fill gaps from memory.
4. Do not speculate about events after the last provided unit.
Be concise and vivid.`;

export function qaMessages(
  units: StoredUnit[],
  currentUnit: StoredUnit,
  question: string,
): ChatMessage[] {
  return [
    {
      role: "system",
      content: `${READER_RULES}
The reader is at unit ${currentUnit.index} ("${currentUnit.label}").`,
    },
    {
      role: "user",
      content: `${formatUnits(units)}\n\nQuestion: ${question}`,
    },
  ];
}

export function benchRagMessages(
  retrievedUnits: StoredUnit[],
  currentUnit: StoredUnit,
  question: string,
): ChatMessage[] {
  return [
    {
      role: "system",
      content: `${READER_RULES}
The reader is at unit ${currentUnit.index} ("${currentUnit.label}"). The passages below are the top retrieved units from that same checkpoint, not the full text.`,
    },
    {
      role: "user",
      content: `${formatUnits(retrievedUnits)}\n\nQuestion: ${question}`,
    },
  ];
}

export function recapMessages(units: StoredUnit[], currentUnit: StoredUnit): ChatMessage[] {
  return [
    {
      role: "system",
      content: `You write a "Previously on" recap for Unspoiled, strictly from the text up to unit ${currentUnit.index}. Use no external knowledge and do not speculate past the last unit. Return short markdown with sections: Where we are, Who matters, What changed, Open threads. Cite [UNIT X] sparingly.`,
    },
    { role: "user", content: formatUnits(units) },
  ];
}

export function spoilerAuditMessages(
  checkpoint: number,
  facts: { id: string; text: string; unlockUnit: number }[],
): ChatMessage[] {
  return [
    {
      role: "system",
      content: `You are the Spoiler Auditor. A reader is at unit ${checkpoint}. Each fact below is visible at or before that unit. Flag a fact ONLY if its text reveals something that happens after unit ${checkpoint}. Return JSON {"leaks":[{"id":"...","reason":"..."}]} and nothing else.`,
    },
    { role: "user", content: JSON.stringify(facts) },
  ];
}
