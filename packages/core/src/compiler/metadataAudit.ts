import type { StoredUnit, Universe } from "../schema/universe.ts";

export type MetadataFinding = {
  path: string;
  code:
    | "first-appearance-before-mention"
    | "appearance-after-mention"
    | "alias-after-appearance"
    | "status-before-appearance"
    | "edge-before-character"
    | "mystery-quote-after-resolution"
    | "callback-inverted"
    | "unknown-faction-member";
  detail: string;
  severity: "corrected" | "review";
  resolution?: string;
};

export type MetadataAuditReport = {
  corpusId: string;
  unitCount: number;
  corrected: MetadataFinding[];
  review: MetadataFinding[];
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function wordPattern(value: string): RegExp {
  return new RegExp(`\\b${escapeRegExp(value)}\\b`, "i");
}

export function firstMention(units: StoredUnit[], names: string[]): number | undefined {
  let earliest: number | undefined;
  for (const name of names) {
    if (name.trim().length < 3) continue;
    const pattern = wordPattern(name.trim());
    for (const unit of units) {
      if (!pattern.test(unit.text)) continue;
      if (earliest === undefined || unit.index < earliest) earliest = unit.index;
      break;
    }
  }
  return earliest;
}

export function correctUnlockMetadata(
  universe: Universe,
  units: StoredUnit[],
): { universe: Universe; report: MetadataAuditReport } {
  const next = JSON.parse(JSON.stringify(universe)) as Universe;
  const corrected: MetadataFinding[] = [];
  const review: MetadataFinding[] = [];

  next.characters.forEach((character, ci) => {
    const names = [character.name, ...character.aliases];
    const mention = firstMention(units, names);
    if (mention !== undefined && character.firstAppearanceUnit < mention) {
      corrected.push({
        path: `characters[${ci}].firstAppearanceUnit`,
        code: "first-appearance-before-mention",
        detail: `${character.firstAppearanceUnit} -> ${mention} (${character.name})`,
        severity: "corrected",
      });
      character.firstAppearanceUnit = mention;
    }
    character.aliasesAtUnit = character.aliases.map((alias) => ({
      alias,
      unlockUnit: Math.max(
        character.firstAppearanceUnit,
        firstMention(units, [alias]) ?? character.firstAppearanceUnit,
      ),
    }));
    for (const alias of character.aliases) {
      const aliasMention = firstMention(units, [alias]);
      if (aliasMention !== undefined && aliasMention > character.firstAppearanceUnit) {
        review.push({
          path: `characters[${ci}].aliases`,
          code: "alias-after-appearance",
          detail: `"${alias}" first appears at ${aliasMention}, after ${character.firstAppearanceUnit}`,
          severity: "review",
          resolution: "gated: the reader shows this alias only from its first mention (aliasesAtUnit)",
        });
      }
    }
    character.statusAtUnit = character.statusAtUnit.filter((entry) => {
      if (entry.unlockUnit >= character.firstAppearanceUnit) return true;
      corrected.push({
        path: `characters[${ci}].statusAtUnit`,
        code: "status-before-appearance",
        detail: `dropped ${entry.status} at ${entry.unlockUnit} < ${character.firstAppearanceUnit}`,
        severity: "corrected",
      });
      return false;
    });
  });

  const firstById = new Map(next.characters.map((character) => [character.id, character.firstAppearanceUnit]));

  next.edges = next.edges.filter((edge, ei) => {
    const from = firstById.get(edge.from);
    const to = firstById.get(edge.to);
    if (from === undefined || to === undefined) {
      corrected.push({
        path: `edges[${ei}]`,
        code: "edge-before-character",
        detail: `unknown endpoint ${edge.from} -> ${edge.to}`,
        severity: "corrected",
      });
      return false;
    }
    const floor = Math.max(from, to);
    if (edge.unlockUnit < floor) {
      corrected.push({
        path: `edges[${ei}]`,
        code: "edge-before-character",
        detail: `${edge.unlockUnit} -> ${floor} (${edge.from} -> ${edge.to})`,
        severity: "corrected",
      });
      edge.unlockUnit = floor;
    }
    return true;
  });

  next.mysteries = next.mysteries.filter((mystery, mi) => {
    if (mystery.resolvedUnit === null) return true;
    const quoteUnits = mystery.quotes
      .map((citation) => Number(citation.unitId.replace(/^u/, "")))
      .filter((unit) => Number.isFinite(unit));
    const latest = quoteUnits.length ? Math.max(...quoteUnits) : mystery.openedUnit;
    if (mystery.resolvedUnit < mystery.openedUnit || latest > mystery.resolvedUnit) {
      corrected.push({
        path: `mysteries[${mi}]`,
        code: "mystery-quote-after-resolution",
        detail: `resolved ${mystery.resolvedUnit} reopened to null (latest quote ${latest}, opened ${mystery.openedUnit})`,
        severity: "corrected",
      });
      mystery.resolvedUnit = null;
    }
    return true;
  });

  next.callbacks = next.callbacks.filter((callback, ci) => {
    if (callback.fromUnit <= callback.toUnit) return true;
    corrected.push({
      path: `callbacks[${ci}]`,
      code: "callback-inverted",
      detail: `dropped ${callback.fromUnit} -> ${callback.toUnit}`,
      severity: "corrected",
    });
    return false;
  });

  const characterIds = new Set(next.characters.map((character) => character.id));
  next.factions.forEach((faction, fi) => {
    faction.members = faction.members.filter((member) => {
      if (characterIds.has(member)) return true;
      corrected.push({
        path: `factions[${fi}].members`,
        code: "unknown-faction-member",
        detail: `dropped ${member}`,
        severity: "corrected",
      });
      return false;
    });
  });

  return {
    universe: next,
    report: {
      corpusId: next.meta.corpusId,
      unitCount: units.length,
      corrected,
      review,
    },
  };
}
