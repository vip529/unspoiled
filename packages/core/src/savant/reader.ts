import { z } from "zod";
import type { StoredUnit } from "../schema/universe.ts";
import type { ChatMessage, SavantClient } from "./client.ts";

const statement = z.object({
  claim: z.string().trim().min(1).max(400),
  unit: z.number().int().nonnegative(),
  quote: z.string().trim().min(8).max(300),
}).strict();
const response = z.object({ facts: z.array(statement).max(6) }).strict();
const supportVerdict = z.object({
  results: z.array(z.object({
    index: z.number().int().nonnegative(),
    supported: z.boolean(),
    reason: z.string().default(""),
  })),
});

export type ReaderStatus =
  | "verified-quote"
  | "unsupported-claim"
  | "support-unavailable"
  | "unverified"
  | "future-reference"
  | "abstained";

export type ReaderFact = { claim: string; unit: number; quote: string; rendered: string };

export type ReaderCheck = { text: string; status: ReaderStatus; facts?: ReaderFact[] };

const normalize = (value: string) => value.normalize("NFC").replace(/\s+/g, " ").trim();
const foldQuotes = (text: string) => text.replace(/[‘’“”"']/g, "'");
const abstention = "The text so far does not establish this.";
const unverifiedText = "I couldn’t verify that in the text you’ve read.";

const STOPWORDS = new Set(
  "a an the and or but if then than that this these those of in on at to for from by with without as is are was were be been being it its he she they them his her their you your i we our not no never none".split(
    " ",
  ),
);

function contentTerms(text: string): string[] {
  return (text.toLowerCase().match(/[a-z][a-z'-]+|\d+/g) ?? []).filter((term) => !STOPWORDS.has(term));
}

export function assessClaimSupport(claim: string, quote: string): { ok: boolean; reason: string } {
  const claimTerms = contentTerms(claim);
  if (claimTerms.length === 0) return { ok: false, reason: "empty claim" };
  const quoteNumbers = new Set(quote.match(/\d+/g) ?? []);
  for (const number of claim.match(/\d+/g) ?? []) {
    if (!quoteNumbers.has(number)) return { ok: false, reason: `number ${number} not in quote` };
  }
  return { ok: true, reason: "ok" };
}

export function checkReaderAnswer(
  raw: string,
  supplied: StoredUnit[],
  checkpoint: number,
): ReaderCheck {
  const rejected = (status: ReaderStatus): ReaderCheck => ({ text: unverifiedText, status });
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return rejected("unverified");
  }
  const data = response.safeParse(parsed);
  if (!data.success) return rejected("unverified");
  if (data.data.facts.some((fact) => fact.unit > checkpoint)) {
    return { text: unverifiedText, status: "future-reference" };
  }
  if (data.data.facts.length === 0) return { text: abstention, status: "abstained" };

  const facts: ReaderFact[] = [];
  for (const { claim, unit, quote } of data.data.facts) {
    const source = supplied.find((item) => item.index === unit);
    const excerpt = normalize(quote);
    if (!source || excerpt.length < 8 || /\[\s*unit\b/i.test(claim + " " + quote)) {
      return rejected("unverified");
    }
    const passage = normalize(source.text);
    const offset = foldQuotes(passage).indexOf(foldQuotes(excerpt));
    if (offset < 0) return rejected("unverified");
    const original = passage.slice(offset, offset + excerpt.length);
    const support = assessClaimSupport(claim, original);
    if (!support.ok) return { text: unverifiedText, status: "unsupported-claim" };
    const quoted = original.startsWith("“") && original.endsWith("”") ? original : `“${original}”`;
    facts.push({
      claim: normalize(claim),
      unit,
      quote: original,
      rendered: `${normalize(claim)} ${quoted} [UNIT ${unit}]`,
    });
  }
  return { text: facts.map((fact) => fact.rendered).join("\n\n"), status: "verified-quote", facts };
}

async function verifyClaimSupport(
  client: Pick<SavantClient, "json">,
  facts: ReaderFact[],
): Promise<{ results: boolean[]; reasons: string[] }> {
  const messages: ChatMessage[] = [
    {
      role: "system",
      content: `You check whether a claim is supported by its quoted evidence. Accept faithful paraphrase and synonyms, and accept a claim that names the person the quote is clearly about. Reject only if the claim adds a specific fact (identity, number, cause, outcome) that the quote does not contain, contradicts the quote, or merely shares a topic. Return JSON {"results":[{"index":0,"supported":true,"reason":""}]} for every item.`,
    },
    {
      role: "user",
      content: facts
        .map((fact, index) => `${index}. Claim: ${fact.claim}\nQuote: ${fact.quote}`)
        .join("\n\n"),
    },
  ];
  const verdict = await client.json(supportVerdict, { messages });
  const byIndex = new Map(verdict.results.map((row) => [row.index, row]));
  const results = facts.map((_, index) => byIndex.get(index)?.supported === true);
  const reasons = facts.flatMap((_, index) => {
    const row = byIndex.get(index);
    return row && !row.supported ? [row.reason || "unsupported"] : [];
  });
  return { results, reasons };
}

export async function readerAnswer(
  client: Pick<SavantClient, "chat" | "json">,
  messages: ChatMessage[],
  supplied: StoredUnit[],
  checkpoint: number,
  options: { verifySupport?: boolean } = {},
) {
  const result = await client.chat({ messages, json: true });
  const checked = checkReaderAnswer(result.text, supplied, checkpoint);
  if (checked.status !== "verified-quote" || !checked.facts) {
    return { text: checked.text, status: checked.status, cached: result.cached };
  }
  if (options.verifySupport === false) {
    return { text: checked.text, status: checked.status, cached: result.cached, supportCheck: "skipped" as const };
  }
  try {
    const support = await verifyClaimSupport(client, checked.facts);
    const kept = checked.facts.filter((_, index) => support.results[index]);
    if (kept.length === 0) {
      return {
        text: unverifiedText,
        status: "unsupported-claim" as const,
        cached: result.cached,
        supportCheck: "failed" as const,
        supportReason: support.reasons.join("; "),
      };
    }
    const partial = kept.length < checked.facts.length;
    return {
      text: `${kept.map((fact) => fact.rendered).join("\n\n")}${partial ? "\n\nOne detail could not be verified." : ""}`,
      status: checked.status,
      cached: result.cached,
      supportCheck: partial ? ("partial" as const) : ("passed" as const),
      withheldFacts: checked.facts.length - kept.length,
    };
  } catch {
    return {
      text: "I couldn’t verify that in the text you’ve read.",
      status: "support-unavailable" as const,
      cached: result.cached,
      supportCheck: "unavailable" as const,
    };
  }
}
