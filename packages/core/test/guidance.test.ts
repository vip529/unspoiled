import { describe, expect, it } from "vitest";
import { buildReaderGuidance, formatGuidance, type Universe } from "../src/index.ts";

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
      aliases: ["The detective"],
      aliasesAtUnit: [
        { alias: "The detective", unlockUnit: 0 },
        { alias: "Sigerson", unlockUnit: 12 },
      ],
      firstAppearanceUnit: 2,
      bioAtUnit: [
        { unlockUnit: 2, text: "A detective." },
        { unlockUnit: 12, text: "Travels under a false name." },
      ],
      statusAtUnit: [
        { unlockUnit: 2, status: "alive" },
        { unlockUnit: 15, status: "dead" },
      ],
      milestones: [
        { unlockUnit: 12, teaseLabel: "A secret", text: "He is Sigerson.", quote: "q", unitId: "u11" },
      ],
    },
  ],
  factions: [],
  edges: [
    {
      from: "holmes",
      to: "watson",
      type: "ally",
      unlockUnit: 5,
      description: "Friends.",
      quote: "q",
      unitId: "u4",
    },
  ],
  mysteries: [
    { id: "m1", title: "The ring", question: "Whose?", openedUnit: 4, resolvedUnit: 14, quotes: [] },
    { id: "m2", title: "Late", question: "Later?", openedUnit: 18, resolvedUnit: null, quotes: [] },
  ],
  callbacks: [],
};

describe("reader guidance", () => {
  it("includes only checkpoint-safe allowlisted fields", () => {
    const guidance = buildReaderGuidance(universe, 6);
    expect(guidance.people).toHaveLength(1);
    expect(guidance.people[0]?.status).toBe("alive");
    expect(guidance.people[0]?.aliases).toEqual(["The detective"]);
    expect(guidance.mysteries.map((mystery) => mystery.title)).toEqual(["The ring"]);
    expect(guidance.mysteries[0]?.status).toBe("open");
    const text = formatGuidance(guidance);
    expect(text).not.toContain("Sigerson");
    expect(text).not.toContain("dead");
    expect(text).not.toContain("Later?");
  });

  it("unlocks aliases, status and mysteries as the checkpoint advances", () => {
    const guidance = buildReaderGuidance(universe, 18);
    expect(guidance.people[0]?.aliases).toContain("Sigerson");
    expect(guidance.people[0]?.status).toBe("dead");
    expect(guidance.mysteries.map((mystery) => mystery.status)).toEqual(["solved", "open"]);
  });

  it("excludes characters who have not appeared", () => {
    expect(buildReaderGuidance(universe, 1).people).toHaveLength(0);
  });
});
