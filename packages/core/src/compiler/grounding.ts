import type { StoredUnit, UniverseDraft } from "../schema/universe.ts";

export type GroundingFailure = {
  path: string;
  reason: string;
  detail: string;
};

export function normalizeForMatch(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function quoteExistsInUnit(quote: string, unit: StoredUnit): boolean {
  return normalizeForMatch(unit.text).includes(normalizeForMatch(quote));
}

export function verifyUniverse(draft: UniverseDraft, units: StoredUnit[]): GroundingFailure[] {
  const byId = new Map(units.map((unit) => [unit.id, unit]));
  const characterIds = new Set(draft.characters.map((character) => character.id));
  const failures: GroundingFailure[] = [];

  const checkCitation = (
    path: string,
    unitId: string,
    quote: string,
    unlockUnit?: number,
    maxUnitIndex?: number,
  ) => {
    const unit = byId.get(unitId);
    if (!unit) {
      failures.push({ path, reason: "unknown-unit", detail: unitId });
      return;
    }
    if (!quoteExistsInUnit(quote, unit)) {
      failures.push({
        path,
        reason: "quote-not-verbatim",
        detail: `${unitId}: ${quote.slice(0, 120)}`,
      });
    }
    if (unlockUnit !== undefined && unlockUnit < unit.index) {
      failures.push({
        path,
        reason: "unlock-before-evidence",
        detail: `unlock ${unlockUnit} < evidence ${unit.index}`,
      });
    }
    if (maxUnitIndex !== undefined && unit.index > maxUnitIndex) {
      failures.push({
        path,
        reason: "citation-after-event",
        detail: `evidence ${unit.index} > ${maxUnitIndex}`,
      });
    }
  };

  const checkUnitRange = (path: string, value: number) => {
    if (value < 0 || value >= units.length) {
      failures.push({ path, reason: "unit-out-of-range", detail: String(value) });
    }
  };

  draft.characters.forEach((character, ci) => {
    checkUnitRange(`characters[${ci}]`, character.firstAppearanceUnit);
    character.bioAtUnit.forEach((entry, bi) => {
      checkUnitRange(`characters[${ci}].bioAtUnit[${bi}]`, entry.unlockUnit);
    });
    character.statusAtUnit.forEach((entry, si) => {
      checkUnitRange(`characters[${ci}].statusAtUnit[${si}]`, entry.unlockUnit);
    });
    character.milestones.forEach((milestone, mi) => {
      checkCitation(
        `characters[${ci}].milestones[${mi}]`,
        milestone.unitId,
        milestone.quote,
        milestone.unlockUnit,
      );
    });
  });

  draft.edges.forEach((edge, ei) => {
    if (!characterIds.has(edge.from)) {
      failures.push({ path: `edges[${ei}]`, reason: "unknown-character", detail: edge.from });
    }
    if (!characterIds.has(edge.to)) {
      failures.push({ path: `edges[${ei}]`, reason: "unknown-character", detail: edge.to });
    }
    checkCitation(`edges[${ei}]`, edge.unitId, edge.quote, edge.unlockUnit);
  });

  draft.mysteries.forEach((mystery, mi) => {
    checkUnitRange(`mysteries[${mi}]`, mystery.openedUnit);
    if (mystery.resolvedUnit !== null) {
      checkUnitRange(`mysteries[${mi}]`, mystery.resolvedUnit);
      if (mystery.resolvedUnit < mystery.openedUnit) {
        failures.push({
          path: `mysteries[${mi}]`,
          reason: "resolved-before-opened",
          detail: `${mystery.resolvedUnit} < ${mystery.openedUnit}`,
        });
      }
    }
    mystery.quotes.forEach((citation, qi) => {
      checkCitation(
        `mysteries[${mi}].quotes[${qi}]`,
        citation.unitId,
        citation.quote,
        undefined,
        mystery.resolvedUnit ?? undefined,
      );
    });
  });

  draft.callbacks.forEach((callback, ci) => {
    checkUnitRange(`callbacks[${ci}]`, callback.fromUnit);
    checkUnitRange(`callbacks[${ci}]`, callback.toUnit);
    if (callback.fromUnit > callback.toUnit) {
      failures.push({
        path: `callbacks[${ci}]`,
        reason: "callback-from-after-to",
        detail: `${callback.fromUnit} > ${callback.toUnit}`,
      });
    }
    callback.quotes.forEach((citation, qi) => {
      checkCitation(
        `callbacks[${ci}].quotes[${qi}]`,
        citation.unitId,
        citation.quote,
        undefined,
        callback.toUnit,
      );
    });
  });

  return failures;
}

type Segment = { key: string; index: number };

function parsePath(path: string): Segment[] {
  return [...path.matchAll(/([A-Za-z]+)\[(\d+)\]/g)].map((match) => ({
    key: match[1] ?? "",
    index: Number(match[2] ?? 0),
  }));
}

function comparePathsDescending(a: string, b: string): number {
  const left = parsePath(a);
  const right = parsePath(b);
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i += 1) {
    const l = left[i];
    const r = right[i];
    if (!l) return 1;
    if (!r) return -1;
    if (l.index !== r.index) return r.index - l.index;
  }
  return 0;
}

export function removeAtPath(root: unknown, path: string): void {
  const segments = parsePath(path);
  if (segments.length === 0) return;
  let cursor: unknown = root;
  for (let i = 0; i < segments.length - 1; i += 1) {
    const segment = segments[i];
    if (!segment || typeof cursor !== "object" || cursor === null) return;
    const container = (cursor as Record<string, unknown>)[segment.key];
    if (!Array.isArray(container)) return;
    cursor = container[segment.index];
  }
  const last = segments[segments.length - 1];
  if (!last || typeof cursor !== "object" || cursor === null) return;
  const finalContainer = (cursor as Record<string, unknown>)[last.key];
  if (Array.isArray(finalContainer)) finalContainer.splice(last.index, 1);
}

export function dropPaths<T>(draft: T, paths: string[]): T {
  const clone = JSON.parse(JSON.stringify(draft)) as T;
  const unique = [...new Set(paths)].sort(comparePathsDescending);
  for (const path of unique) removeAtPath(clone, path);
  return clone;
}
