import type { StoredUnit, Universe } from "../schema/universe.ts";

export type ReaderSlice = { units: StoredUnit[]; currentUnit: number; tokens: number };

export function sliceUnitsForReader(units: StoredUnit[], currentUnit: number): ReaderSlice {
  if (units.length === 0) return { units: [], currentUnit: 0, tokens: 0 };
  const boundary = Math.max(0, Math.min(Math.floor(currentUnit), units.length - 1));
  const sliced = units.slice(0, boundary + 1);
  return {
    units: sliced,
    currentUnit: boundary,
    tokens: sliced.reduce((sum, unit) => sum + unit.tokens, 0),
  };
}

export type MilestoneView =
  | { kind: "unlocked"; unlockUnit: number; text: string; quote: string; unitId: string }
  | { kind: "redacted"; unlockUnit: number };

export type CharacterView = {
  id: string;
  name: string;
  aliases: string[];
  firstAppearanceUnit: number;
  present: boolean;
  status: "alive" | "dead" | "missing";
  bio: string[];
  milestones: MilestoneView[];
};

export type MysteryView = {
  id: string;
  title: string;
  question: string;
  openedUnit: number;
  status: "open" | "solved";
  resolvedUnit: number | null;
  quotes: { unitId: string; quote: string }[];
};

export type SlicedUniverse = {
  unitIndex: number;
  characters: CharacterView[];
  edges: Universe["edges"];
  mysteries: MysteryView[];
  callbacks: Universe["callbacks"];
  factions: Universe["factions"];
};

function latestStatus(
  entries: Universe["characters"][number]["statusAtUnit"],
  unitIndex: number,
): "alive" | "dead" | "missing" {
  let status: "alive" | "dead" | "missing" = "alive";
  for (const entry of [...entries].sort((a, b) => a.unlockUnit - b.unlockUnit)) {
    if (entry.unlockUnit <= unitIndex) status = entry.status;
  }
  return status;
}

export function sliceAtUnit(universe: Universe, unitIndex: number): SlicedUniverse {  const n = Math.max(0, unitIndex);

  const characters: CharacterView[] = universe.characters
    .filter((character) => character.firstAppearanceUnit <= n)
    .map((character) => ({
      id: character.id,
      name: character.name,
      aliases:
        (character.aliasesAtUnit?.length ?? 0) > 0
          ? (character.aliasesAtUnit ?? [])
              .filter((entry) => entry.unlockUnit <= n)
              .map((entry) => entry.alias)
          : character.aliases,
      firstAppearanceUnit: character.firstAppearanceUnit,
      present: true,
      status: latestStatus(character.statusAtUnit, n),
      bio: character.bioAtUnit
        .filter((entry) => entry.unlockUnit <= n)
        .sort((a, b) => a.unlockUnit - b.unlockUnit)
        .map((entry) => entry.text),
      milestones: [...character.milestones]
        .sort((a, b) => a.unlockUnit - b.unlockUnit)
        .map((milestone): MilestoneView =>
          milestone.unlockUnit <= n
            ? {
                kind: "unlocked",
                unlockUnit: milestone.unlockUnit,
                text: milestone.text,
                quote: milestone.quote,
                unitId: milestone.unitId,
              }
            : { kind: "redacted", unlockUnit: milestone.unlockUnit },
        ),
    }));

  const presentIds = new Set(characters.map((character) => character.id));

  const edges = universe.edges.filter(
    (edge) => edge.unlockUnit <= n && presentIds.has(edge.from) && presentIds.has(edge.to),
  );

  const mysteries: MysteryView[] = universe.mysteries
    .filter((mystery) => mystery.openedUnit <= n)
    .map((mystery) => ({
      id: mystery.id,
      title: mystery.title,
      question: mystery.question,
      openedUnit: mystery.openedUnit,
      status: mystery.resolvedUnit !== null && mystery.resolvedUnit <= n ? "solved" : "open",
      resolvedUnit: mystery.resolvedUnit !== null && mystery.resolvedUnit <= n ? mystery.resolvedUnit : null,
      quotes: mystery.quotes.filter((citation) => {
        const unitNumber = Number(citation.unitId.replace(/^u/, ""));
        return Number.isFinite(unitNumber) ? unitNumber <= n : true;
      }),
    }));

  const callbacks = universe.callbacks.filter((callback) => callback.toUnit <= n);

  return { unitIndex: n, characters, edges, mysteries, callbacks, factions: universe.factions };
}

export function nextUnlockUnit(universe: Universe, unitIndex: number): number | null {  const candidates: number[] = [];
  for (const character of universe.characters) {
    if (character.firstAppearanceUnit > unitIndex) candidates.push(character.firstAppearanceUnit);
    for (const milestone of character.milestones) {
      if (milestone.unlockUnit > unitIndex) candidates.push(milestone.unlockUnit);
    }
  }
  for (const edge of universe.edges) {
    if (edge.unlockUnit > unitIndex) candidates.push(edge.unlockUnit);
  }
  for (const mystery of universe.mysteries) {
    if (mystery.openedUnit > unitIndex) candidates.push(mystery.openedUnit);
    if (mystery.resolvedUnit !== null && mystery.resolvedUnit > unitIndex) {
      candidates.push(mystery.resolvedUnit);
    }
  }
  return candidates.length > 0 ? Math.min(...candidates) : null;
}
