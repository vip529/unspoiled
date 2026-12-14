import type { Universe } from "../schema/universe.ts";
import { sliceAtUnit } from "./slice.ts";

export type ReaderGuidance = {
  checkpoint: number;
  people: { name: string; aliases: string[]; status: string }[];
  connections: { from: string; to: string; type: string }[];
  mysteries: { title: string; question: string; status: "open" | "solved" }[];
};

const MAX_PEOPLE = 20;
const MAX_CONNECTIONS = 30;
const MAX_MYSTERIES = 15;

export function buildReaderGuidance(universe: Universe, checkpoint: number): ReaderGuidance {
  const sliced = sliceAtUnit(universe, checkpoint);
  const nameById = new Map(sliced.characters.map((character) => [character.id, character.name]));
  return {
    checkpoint: sliced.unitIndex,
    people: sliced.characters.slice(0, MAX_PEOPLE).map((character) => ({
      name: character.name,
      aliases: character.aliases.slice(0, 4),
      status: character.status,
    })),
    connections: sliced.edges.slice(0, MAX_CONNECTIONS).map((edge) => ({
      from: nameById.get(edge.from) ?? edge.from,
      to: nameById.get(edge.to) ?? edge.to,
      type: edge.type,
    })),
    mysteries: sliced.mysteries.slice(0, MAX_MYSTERIES).map((mystery) => ({
      title: mystery.title,
      question: mystery.question,
      status: mystery.status,
    })),
  };
}

export function formatGuidance(guidance: ReaderGuidance): string {
  const people = guidance.people
    .map(
      (person) =>
        `${person.name}${person.aliases.length ? ` (${person.aliases.join(", ")})` : ""}, ${person.status}`,
    )
    .join("; ");
  const connections = guidance.connections
    .map((connection) => `${connection.from} ${connection.type} ${connection.to}`)
    .join("; ");
  const mysteries = guidance.mysteries
    .map((mystery) => `${mystery.title} [${mystery.status}]: ${mystery.question}`)
    .join("; ");
  return [
    `people: ${people || "none"}`,
    `connections: ${connections || "none"}`,
    `mysteries: ${mysteries || "none"}`,
  ].join("\n");
}
