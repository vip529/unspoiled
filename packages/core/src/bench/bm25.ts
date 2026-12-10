import MiniSearch from "minisearch";
import type { StoredUnit } from "../schema/universe.ts";

type Bm25Document = { id: string; text: string };

export type Bm25Hit = { unit: StoredUnit; score: number };

export function buildBm25(units: StoredUnit[]): MiniSearch<Bm25Document> {
  const index = new MiniSearch<Bm25Document>({ fields: ["text"], storeFields: ["text"] });
  index.addAll(units.map((unit) => ({ id: unit.id, text: unit.text })));
  return index;
}

export function searchBm25(
  index: MiniSearch<Bm25Document>,
  units: StoredUnit[],
  question: string,
  limit = 5,
): Bm25Hit[] {
  const byId = new Map(units.map((unit) => [unit.id, unit]));
  const hits: Bm25Hit[] = [];
  for (const hit of index.search(question)) {
    const unit = byId.get(String(hit.id));
    if (unit) hits.push({ unit, score: hit.score });
    if (hits.length >= limit) break;
  }
  return hits;
}
