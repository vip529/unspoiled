import { z } from "zod";
import type { StoredUnit, Universe, UniverseDraft } from "../schema/universe.ts";
import type { SavantClient } from "../savant/client.ts";
import { spoilerAuditMessages } from "../savant/prompts.ts";
import { removeAtPath } from "./grounding.ts";

export type Leak = {
  path: string;
  reason: string;
  detail: string;
};

export function auditDeterministic(universe: UniverseDraft, units: StoredUnit[]): Leak[] {
  const leaks: Leak[] = [];
  const maxUnit = units.length - 1;
  const firstByCharacter = new Map(
    universe.characters.map((character) => [character.id, character.firstAppearanceUnit]),
  );

  universe.characters.forEach((character, ci) => {
    const check = (path: string, unlockUnit: number) => {
      if (unlockUnit < character.firstAppearanceUnit) {
        leaks.push({
          path,
          reason: "before-first-appearance",
          detail: `${unlockUnit} < ${character.firstAppearanceUnit}`,
        });
      }
      if (unlockUnit > maxUnit) {
        leaks.push({ path, reason: "unit-out-of-range", detail: String(unlockUnit) });
      }
    };
    character.bioAtUnit.forEach((entry, bi) => {
      check(`characters[${ci}].bioAtUnit[${bi}]`, entry.unlockUnit);
    });
    character.statusAtUnit.forEach((entry, si) => {
      check(`characters[${ci}].statusAtUnit[${si}]`, entry.unlockUnit);
    });
    character.milestones.forEach((milestone, mi) => {
      check(`characters[${ci}].milestones[${mi}]`, milestone.unlockUnit);
    });
  });

  universe.edges.forEach((edge, ei) => {
    const fromFirst = firstByCharacter.get(edge.from);
    const toFirst = firstByCharacter.get(edge.to);
    if (fromFirst !== undefined && edge.unlockUnit < fromFirst) {
      leaks.push({ path: `edges[${ei}]`, reason: "edge-before-character", detail: `${edge.unlockUnit} < ${fromFirst}` });
    }
    if (toFirst !== undefined && edge.unlockUnit < toFirst) {
      leaks.push({ path: `edges[${ei}]`, reason: "edge-before-character", detail: `${edge.unlockUnit} < ${toFirst}` });
    }
  });

  universe.mysteries.forEach((mystery, mi) => {
    if (mystery.resolvedUnit !== null && mystery.resolvedUnit < mystery.openedUnit) {
      leaks.push({ path: `mysteries[${mi}]`, reason: "resolved-before-opened", detail: "" });
    }
  });

  universe.callbacks.forEach((callback, ci) => {
    if (callback.fromUnit > callback.toUnit) {
      leaks.push({ path: `callbacks[${ci}]`, reason: "from-after-to", detail: "" });
    }
  });

  return leaks;
}

const AuditResponseSchema = z.object({
  leaks: z.array(z.object({ id: z.string(), reason: z.string().default("") })),
});

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

export async function auditWithSavant(options: {
  universe: UniverseDraft;
  units: StoredUnit[];
  client: SavantClient;
  checkpoints?: number[];
  log?: (line: string) => void;
}): Promise<Leak[]> {
  const { universe, units, client } = options;
  const log = options.log ?? (() => {});
  const maxUnit = units.length - 1;
  const checkpoints =
    options.checkpoints ??
    [0.25, 0.5, 0.75].map((fraction) => Math.floor(maxUnit * fraction));
  const leaks: Leak[] = [];

  for (const checkpoint of checkpoints) {
    const facts: { id: string; text: string; unlockUnit: number }[] = [];
    universe.characters.forEach((character, ci) => {
      if (character.firstAppearanceUnit > checkpoint) return;
      character.bioAtUnit.forEach((entry, bi) => {
        if (entry.unlockUnit <= checkpoint) {
          facts.push({ id: `characters[${ci}].bioAtUnit[${bi}]`, text: entry.text, unlockUnit: entry.unlockUnit });
        }
      });
      character.milestones.forEach((milestone, mi) => {
        if (milestone.unlockUnit <= checkpoint) {
          facts.push({
            id: `characters[${ci}].milestones[${mi}]`,
            text: milestone.text,
            unlockUnit: milestone.unlockUnit,
          });
        }
      });
    });
    universe.edges.forEach((edge, ei) => {
      if (edge.unlockUnit <= checkpoint) {
        facts.push({ id: `edges[${ei}]`, text: edge.description, unlockUnit: edge.unlockUnit });
      }
    });

    log(`spoiler audit at unit ${checkpoint}: ${facts.length} visible facts`);
    for (const batch of chunk(facts, 120)) {
      const verdict = await client.json(AuditResponseSchema, {
        messages: spoilerAuditMessages(checkpoint, batch),
      });
      for (const leak of verdict.leaks) {
        leaks.push({ path: leak.id, reason: "llm-leak", detail: leak.reason });
      }
    }
  }

  return leaks;
}

type PathSegment = { key: string; index: number };

function parsePath(path: string): PathSegment[] {
  return [...path.matchAll(/([A-Za-z]+)\[(\d+)\]/g)].map((match) => ({
    key: match[1] ?? "",
    index: Number(match[2] ?? 0),
  }));
}

function getAtPath(root: unknown, segments: PathSegment[]): unknown {
  let cursor: unknown = root;
  for (const segment of segments) {
    if (typeof cursor !== "object" || cursor === null) return undefined;
    const container = (cursor as Record<string, unknown>)[segment.key];
    if (!Array.isArray(container)) return undefined;
    cursor = container[segment.index];
  }
  return cursor;
}

export function applyLeakFixes<T extends UniverseDraft>(universe: T, leaks: Leak[]): T {
  const next = JSON.parse(JSON.stringify(universe)) as T;
  const paths = [...new Set(leaks.map((leak) => leak.path))];
  for (const path of paths) {
    const reasons = leaks.filter((leak) => leak.path === path).map((leak) => leak.reason);
    const segments = parsePath(path);
    const target = getAtPath(next, segments);
    const isMilestone =
      target !== null &&
      typeof target === "object" &&
      "teaseLabel" in target &&
      "text" in target &&
      "unlockUnit" in target;
    if (isMilestone) {
      const milestone = target as { text: string; teaseLabel: string; unlockUnit: number };
      if (reasons.includes("before-first-appearance")) {
        const character = next.characters[segments[0]?.index ?? -1];
        if (character) milestone.unlockUnit = Math.max(milestone.unlockUnit, character.firstAppearanceUnit);
      }
      milestone.text = milestone.teaseLabel;
      continue;
    }
    removeAtPath(next, path);
  }
  return next;
}
