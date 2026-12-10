import { describe, expect, it } from "vitest";
import {
  dropPaths,
  normalizeForMatch,
  verifyUniverse,
  type StoredUnit,
  type UniverseDraft,
} from "../src/index.ts";

const units: StoredUnit[] = [
  {
    index: 0,
    id: "u0",
    label: "Ch 1",
    sourceFile: "a.txt",
    charStart: 0,
    charEnd: 60,
    tokens: 12,
    text: "Holmes met Watson at the lab. A Study in Scarlet began.",
  },
  {
    index: 1,
    id: "u1",
    label: "Ch 2",
    sourceFile: "a.txt",
    charStart: 0,
    charEnd: 50,
    tokens: 10,
    text: "Moriarty was a professor in London.",
  },
];

function makeDraft(): UniverseDraft {
  return {
    characters: [
      {
        id: "holmes",
        name: "Holmes",
        aliases: [],
        firstAppearanceUnit: 0,
        bioAtUnit: [{ unlockUnit: 0, text: "Detective." }],
        statusAtUnit: [{ unlockUnit: 0, status: "alive" }],
        milestones: [
          {
            unlockUnit: 0,
            teaseLabel: "A meeting",
            text: "Meets Watson.",
            quote: "Holmes met Watson",
            unitId: "u0",
          },
          {
            unlockUnit: 0,
            teaseLabel: "A rival",
            text: "Moriarty appears.",
            quote: "Moriarty was a professor",
            unitId: "u1",
          },
          {
            unlockUnit: 1,
            teaseLabel: "A fake",
            text: "Unsupported.",
            quote: "this quote does not exist",
            unitId: "u1",
          },
        ],
      },
    ],
    factions: [],
    edges: [],
    mysteries: [],
    callbacks: [],
  };
}

describe("normalizeForMatch", () => {
  it("ignores curly quotes and whitespace noise", () => {
    expect(normalizeForMatch("  Holmes\u2019s   \u201cvoice\u201d ")).toBe("holmes's \"voice\"");
  });
});

describe("verifyUniverse", () => {
  it("flags a quote cited before its unit and a missing quote", () => {
    const failures = verifyUniverse(makeDraft(), units);
    const reasons = failures.map((failure) => failure.reason);
    expect(reasons).toContain("unlock-before-evidence");
    expect(reasons).toContain("quote-not-verbatim");
  });

  it("accepts a fully grounded draft", () => {
    const draft = makeDraft();
    const character = draft.characters[0];
    if (character) character.milestones = character.milestones.slice(0, 1);
    expect(verifyUniverse(draft, units)).toEqual([]);
  });
});

describe("dropPaths", () => {
  it("removes nested failing entries without touching siblings", () => {
    const draft = makeDraft();
    const cleaned = dropPaths(draft, ["characters[0].milestones[1]", "characters[0].milestones[2]"]);
    expect(cleaned.characters[0]?.milestones).toHaveLength(1);
    expect(verifyUniverse(cleaned, units)).toEqual([]);
  });
});
