import { z } from "zod";
import type { StoredUnit } from "../schema/universe.ts";
import type { ChatMessage, SavantClient } from "./client.ts";

const statement = z.object({
  claim: z.string().trim().min(1).max(400),
  unit: z.number().int().nonnegative(),
  quote: z.string().trim().min(8).max(300),
}).strict();
const response = z.object({ facts: z.array(statement).max(6) }).strict();
const normalize = (value: string) => value.normalize("NFC").replace(/\s+/g, " ").trim();
// One character in, one out, so a match points back to the original typography.
const foldQuotes = (text: string) => text.replace(/[‘’“”"']/g, "'");
const abstention = "The text so far does not establish this.";

// Never return raw model output. A failed citation invalidates its surrounding prose too.
export function checkReaderAnswer(raw: string, supplied: StoredUnit[], checkpoint: number) {
  const rejected = { text: "I couldn’t verify that in the text you’ve read.", status: "unverified" as const };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return rejected;
  }
  const data = response.safeParse(parsed);
  if (!data.success) return rejected;
  if (data.data.facts.some(fact => fact.unit > checkpoint)) {
    return { text: rejected.text, status: "future-reference" as const };
  }
  if (!data.data.facts.length) return { text: abstention, status: "abstained" as const };
  const lines: string[] = [];
  for (const { claim, unit, quote } of data.data.facts) {
    const source = supplied.find(item => item.index === unit);
    const excerpt = normalize(quote);
    if (!source || excerpt.length < 8 ||
        /\[\s*unit\b/i.test(claim + " " + quote)) {
      return rejected;
    }
    const passage = normalize(source.text);
    const offset = foldQuotes(passage).indexOf(foldQuotes(excerpt));
    if (offset < 0) return rejected;
    const original = passage.slice(offset, offset + excerpt.length);
    const quoted = original.startsWith("“") && original.endsWith("”") ? original : `“${original}”`;
    lines.push(`${normalize(claim)} ${quoted} [UNIT ${unit}]`);
  }
  return { text: lines.join("\n\n"), status: "verified-quote" as const };
}

export async function readerAnswer(client: Pick<SavantClient, "chat">, messages: ChatMessage[],
  supplied: StoredUnit[], checkpoint: number) {
  const result = await client.chat({ messages, json: true });
  return { ...checkReaderAnswer(result.text, supplied, checkpoint), cached: result.cached };
}
