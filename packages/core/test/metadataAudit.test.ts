import { describe, expect, it } from "vitest";
import { correctUnlockMetadata, type StoredUnit, type Universe } from "../src/index.ts";

const units: StoredUnit[] = Array.from({ length: 12 }, (_, index) => ({
  index,
  id: `u${index}`,
  label: `Ch ${index}`,
  sourceFile: "a.txt",
  charStart: 0,
  charEnd: 20,
  tokens: 5,
  text:
    index === 5
      ? "Holmes entered the room."
      : index === 6
        ? "Moriarty waited there."
        : index === 8
          ? "The detective returned to Baker Street."
          : index === 9
            ? "The answer was the ring."
            : `Filler passage number ${index}.`,
}));

const universe: Universe = {
  meta: {
    title: "Test",
    corpusId: "test",
    unitCount: 12,
    corpusHash: "hash",
    model: "subq-savant-1.4",
    promptVersion: "test",
    compilerVersion: "0.1.0",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  characters: [
    {
      id: "holmes",
      name: "Holmes",
      aliases: ["The detective"],
      firstAppearanceUnit: 2,
      bioAtUnit: [],
      statusAtUnit: [{ unlockUnit: 1, status: "alive" }],
      milestones: [],
    },
    {
      id: "moriarty",
      name: "Moriarty",
      aliases: [],
      firstAppearanceUnit: 6,
      bioAtUnit: [],
      statusAtUnit: [],
      milestones: [],
    },
  ],
  factions: [{ id: "f1", name: "Faction", description: "", members: ["holmes", "ghost"] }],
  edges: [
    {
      from: "holmes",
      to: "moriarty",
      type: "rival",
      unlockUnit: 0,
      description: "Enemies.",
      quote: "q",
      unitId: "u0",
    },
  ],
  mysteries: [
    { id: "m1", title: "The ring", question: "?", openedUnit: 2, resolvedUnit: 3, quotes: [{ unitId: "u9", quote: "q" }] },
  ],
  callbacks: [{ id: "c1", fromUnit: 10, toUnit: 2, note: "Inverted.", quotes: [] }],
};

describe("correctUnlockMetadata", () => {
  it("clamps appearances to the first actual mention and drops impossible statuses", () => {
    const { universe: fixed, report } = correctUnlockMetadata(universe, units);
    expect(fixed.characters[0]?.firstAppearanceUnit).toBe(5);
    expect(fixed.characters[0]?.statusAtUnit).toEqual([]);
    expect(report.corrected.some((finding) => finding.code === "first-appearance-before-mention")).toBe(true);
  });

  it("clamps edges, reopens impossible mysteries, drops inverted callbacks and unknown members", () => {
    const { universe: fixed } = correctUnlockMetadata(universe, units);
    expect(fixed.edges[0]?.unlockUnit).toBe(6);
    expect(fixed.mysteries[0]?.resolvedUnit).toBeNull();
    expect(fixed.callbacks).toHaveLength(0);
    expect(fixed.factions[0]?.members).toEqual(["holmes"]);
  });

  it("gates late aliases at their first mention and accounts for the review item", () => {
    const { universe: fixed, report } = correctUnlockMetadata(universe, units);
    expect(fixed.characters[0]?.aliasesAtUnit).toEqual([{ alias: "The detective", unlockUnit: 8 }]);
    const finding = report.review.find((item) => item.code === "alias-after-appearance");
    expect(finding?.resolution).toContain("aliasesAtUnit");
  });
});
