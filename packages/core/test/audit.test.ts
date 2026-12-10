import { describe, expect, it } from "vitest";
import {
  applyLeakFixes,
  auditDeterministic,
  type StoredUnit,
  type Universe,
} from "../src/index.ts";

function unit(index: number): StoredUnit {
  return {
    index,
    id: `u${index}`,
    label: `Ch ${index}`,
    sourceFile: "a.txt",
    charStart: 0,
    charEnd: 10,
    tokens: 5,
    text: `text of unit ${index}`,
  };
}

const units = Array.from({ length: 20 }, (_, index) => unit(index));

const universe: Universe = {
  meta: {
    title: "Test",
    corpusId: "test",
    unitCount: 20,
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
      aliases: [],
      firstAppearanceUnit: 5,
      bioAtUnit: [
        { unlockUnit: 2, text: "Too early." },
        { unlockUnit: 6, text: "Fine." },
      ],
      statusAtUnit: [],
      milestones: [
        {
          unlockUnit: 3,
          teaseLabel: "A secret",
          text: "This leaks early.",
          quote: "q",
          unitId: "u1",
        },
        {
          unlockUnit: 7,
          teaseLabel: "Another secret",
          text: "This is fine.",
          quote: "q",
          unitId: "u6",
        },
      ],
    },
  ],
  factions: [],
  edges: [
    {
      from: "holmes",
      to: "moriarty",
      type: "rival",
      unlockUnit: 2,
      description: "Too early.",
      quote: "q",
      unitId: "u1",
    },
  ],
  mysteries: [
    { id: "m1", title: "Bad", question: "?", openedUnit: 10, resolvedUnit: 4, quotes: [] },
  ],
  callbacks: [
    { id: "c1", fromUnit: 12, toUnit: 3, note: "Backwards.", quotes: [] },
  ],
};

describe("auditDeterministic", () => {
  it("flags facts before first appearance, early edges and inverted ranges", () => {
    const leaks = auditDeterministic(universe, units);
    const paths = leaks.map((leak) => leak.path);
    expect(paths).toContain("characters[0].bioAtUnit[0]");
    expect(paths).toContain("characters[0].milestones[0]");
    expect(paths).toContain("edges[0]");
    expect(paths).toContain("mysteries[0]");
    expect(paths).toContain("callbacks[0]");
    expect(paths).not.toContain("characters[0].bioAtUnit[1]");
  });
});

describe("applyLeakFixes", () => {
  it("redacts leaked milestones to their tease label and removes other leaks", () => {
    const leaks = auditDeterministic(universe, units);
    const fixed = applyLeakFixes(universe, leaks);
    expect(fixed.characters[0]?.milestones[0]?.text).toBe("A secret");
    expect(fixed.characters[0]?.bioAtUnit.map((entry) => entry.text)).toEqual(["Fine."]);
    expect(fixed.edges).toHaveLength(0);
    expect(fixed.mysteries).toHaveLength(0);
    expect(fixed.callbacks).toHaveLength(0);
    expect(auditDeterministic(fixed, units)).toEqual([]);
  });
});
