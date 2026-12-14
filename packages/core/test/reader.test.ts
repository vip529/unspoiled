import { describe, expect, it } from "vitest";
import { checkReaderAnswer, readerAnswer, connectionCitationMetrics, type StoredUnit } from "../src/index.ts";

const source: StoredUnit = {
  index: 3, id: "u3", label: "Chapter 1", sourceFile: "test.txt", charStart: 0, charEnd: 33,
  tokens: 10, text: "Watson stepped into the laboratory.",
};
const fact = { unit: 3, claim: "Watson entered.", quote: "Watson stepped into" };
const parse = (...facts: unknown[]) => checkReaderAnswer(JSON.stringify({ facts }), [source], 3);

describe("reader evidence", () => {
  it("builds citations from matching text in supplied units", () => {
    expect(parse({ ...fact, quote: "Watson  stepped\ninto" }).text).toContain("“Watson stepped into” [UNIT 3]");
  });
  it("withholds the entire response even when one part is valid", () => {
    for (const change of [{unit:4}, {unit:2}, {quote:"a fabricated passage"}, {claim:"A hint [UNIT 7]"}]) {
      const result = parse(fact, { ...fact, ...change });
      expect(result.status).toBe(change.unit === 4 ? "future-reference" : "unverified");
      expect(result.text).not.toMatch(/Watson|UNIT|hint/);
    }
    expect(checkReaderAnswer(JSON.stringify({ facts: [fact] }), [source], 2).status).toBe("future-reference");
  });
  it("distinguishes abstention from malformed output", () => {
    expect(parse().status).toBe("abstained");
    expect(checkReaderAnswer("A future detail [UNIT 9]", [source], 3).status).toBe("unverified");
  });
  it("checks cached answers as well as live ones", async () => {
    const client = { chat: async () => ({ cached: true, text: JSON.stringify({facts:[fact]}) }) };
    expect((await readerAnswer(client, [], [], 3)).status).toBe("unverified");
  });
  it("does not count a single target as a connection", () => {
    expect(connectionCitationMetrics("[UNIT 3]", 3, [3]).multiUnitConnection).toBe(false);
  });
});

it("restores source quotation marks but rejects a changed word", () => {
  const passage = { ...source, text: "He said ‘come here’ twice." };
  const check = (quote: string) => checkReaderAnswer(JSON.stringify({ facts: [{ ...fact, quote }] }), [passage], 3);
  expect(check('said “come here”').text).toContain("said ‘come here’");
  expect(check('said “stay here”').status).toBe("unverified");
});
