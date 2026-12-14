import { describe, expect, it } from "vitest";
import { sliceAtUnit, nextUnlockUnit, type Universe } from "../src/index.ts";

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
      name: "Sherlock Holmes",
      aliases: [],
      firstAppearanceUnit: 0,
      bioAtUnit: [
        { unlockUnit: 0, text: "A consulting detective." },
        { unlockUnit: 5, text: "Has a brother in the government." },
        { unlockUnit: 12, text: "Was once a drug user." },
      ],
      statusAtUnit: [{ unlockUnit: 0, status: "alive" as const }],
      milestones: [
        {
          unlockUnit: 0,
          teaseLabel: "A first case",
          text: "Meets Watson.",
          quote: "quote one",
          unitId: "u0",
        },
        {
          unlockUnit: 10,
          teaseLabel: "A family secret",
          text: "His brother Mycroft appears.",
          quote: "quote two",
          unitId: "u9",
        },
      ],
    },
    {
      id: "moriarty",
      name: "Moriarty",
      aliases: [],
      firstAppearanceUnit: 15,
      bioAtUnit: [{ unlockUnit: 15, text: "A professor." }],
      statusAtUnit: [{ unlockUnit: 15, status: "alive" as const }],
      milestones: [],
    },
  ],
  factions: [],
  edges: [
    {
      from: "holmes",
      to: "moriarty",
      type: "rival" as const,
      unlockUnit: 15,
      description: "Enemies.",
      quote: "q",
      unitId: "u15",
    },
  ],
  mysteries: [
    {
      id: "m1",
      title: "The red-headed league",
      question: "Why the bank?",
      openedUnit: 3,
      resolvedUnit: 8,
      quotes: [],
    },
  ],
  callbacks: [
    {
      id: "c1",
      fromUnit: 2,
      toUnit: 11,
      note: "The scar returns.",
      quotes: [{ unitId: "u2", quote: "a scar" }],
    },
  ],
};

describe("sliceAtUnit", () => {
  it("hides characters before first appearance", () => {
    const sliced = sliceAtUnit(universe, 10);
    expect(sliced.characters.map((c) => c.id)).toEqual(["holmes"]);
  });

  it("filters bio entries by unlock unit", () => {
    const sliced = sliceAtUnit(universe, 10);
    const holmes = sliced.characters[0];
    expect(holmes?.bio).toEqual(["A consulting detective.", "Has a brother in the government."]);
  });

  it("redacts future milestones instead of dropping them", () => {
    const sliced = sliceAtUnit(universe, 5);
    const holmes = sliced.characters[0];
    expect(holmes?.milestones).toEqual([
      { kind: "unlocked", unlockUnit: 0, text: "Meets Watson.", quote: "quote one", unitId: "u0" },
      { kind: "redacted", unlockUnit: 10 },
    ]);
  });

  it("filters edges until both ends exist and the edge unlocks", () => {
    expect(sliceAtUnit(universe, 14).edges).toHaveLength(0);
    expect(sliceAtUnit(universe, 15).edges).toHaveLength(1);
  });

  it("flips a mystery to solved only at its resolved unit", () => {
    expect(sliceAtUnit(universe, 7).mysteries[0]?.status).toBe("open");
    expect(sliceAtUnit(universe, 8).mysteries[0]?.status).toBe("solved");
  });

  it("hides callbacks until their target unit", () => {
    expect(sliceAtUnit(universe, 10).callbacks).toHaveLength(0);
    expect(sliceAtUnit(universe, 11).callbacks).toHaveLength(1);
  });

  it("reports the next unlock", () => {
    expect(nextUnlockUnit(universe, 0)).toBe(3);
    expect(nextUnlockUnit(universe, 19)).toBeNull();
  });
});

describe("alias unlocks", () => {
  it("hides an alias until its first mention", () => {
    const withAliases = JSON.parse(JSON.stringify(universe)) as Universe;
    const holmes = withAliases.characters[0];
    if (!holmes) throw new Error("missing holmes");
    holmes.aliasesAtUnit = [
      { alias: "The detective", unlockUnit: 0 },
      { alias: "Sigerson", unlockUnit: 9 },
    ];
    expect(sliceAtUnit(withAliases, 5).characters[0]?.aliases).toEqual(["The detective"]);
    expect(sliceAtUnit(withAliases, 9).characters[0]?.aliases).toEqual(["The detective", "Sigerson"]);
  });
});
