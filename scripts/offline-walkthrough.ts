import { readFileSync } from "node:fs";
import { join } from "node:path";
import { StoredUnitSchema, UniverseSchema, sliceAtUnit } from "@unspoiled/core";

const root = "examples/offline-sherlock/data/sherlock";
const universe = UniverseSchema.parse(
  JSON.parse(readFileSync(join(root, "universe.json"), "utf8")),
);
const units = readFileSync(join(root, "units.jsonl"), "utf8")
  .trim()
  .split("\n")
  .map((line) => StoredUnitSchema.parse(JSON.parse(line)));

console.log(`Unspoiled offline example: ${universe.meta.title}`);
console.log(
  `${units.length} units, ${units.reduce((sum, unit) => sum + unit.tokens, 0)} tokens, compiled with ${universe.meta.model}\n`,
);

for (const checkpoint of [0, 3, 5, 7]) {
  const sliced = sliceAtUnit(universe, checkpoint);
  console.log(`checkpoint ${checkpoint}: ${units[checkpoint]?.label ?? ""}`);
  console.log(
    `  characters present: ${sliced.characters.map((character) => character.name).join(", ") || "(none)"}`,
  );
  console.log(`  relationship edges: ${sliced.edges.length}`);
  console.log(
    `  mysteries: ${sliced.mysteries.map((mystery) => `${mystery.title} [${mystery.status}]`).join(" | ") || "(none)"}`,
  );
  console.log(`  callbacks: ${sliced.callbacks.length}`);
  for (const character of sliced.characters.slice(0, 2)) {
    const redacted = character.milestones.filter((milestone) => milestone.kind === "redacted").length;
    console.log(
      `    ${character.name}: ${character.bio.length} bio entries, ${redacted} redacted milestone(s)`,
    );
  }
  console.log();
}

console.log("No API key was used. This is the pure spoiler filter over a saved universe.");
