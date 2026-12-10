import { describe, expect, it } from "vitest";
import { buildBm25, searchBm25, type StoredUnit } from "../src/index.ts";

const units: StoredUnit[] = [
  {
    index: 0,
    id: "u0",
    label: "Ch 1",
    sourceFile: "a.txt",
    charStart: 0,
    charEnd: 10,
    tokens: 6,
    text: "Holmes investigates the red-headed league and a bank vault.",
  },
  {
    index: 1,
    id: "u1",
    label: "Ch 2",
    sourceFile: "a.txt",
    charStart: 0,
    charEnd: 10,
    tokens: 5,
    text: "Watson marries Mary Morstan and returns to Baker Street.",
  },
];

describe("bm25", () => {
  it("ranks the matching unit first", () => {
    const index = buildBm25(units);
    const hits = searchBm25(index, units, "red-headed league");
    expect(hits[0]?.unit.id).toBe("u0");
  });

  it("respects the hit limit", () => {
    const index = buildBm25(units);
    expect(searchBm25(index, units, "Holmes Watson", 1)).toHaveLength(1);
  });
});
