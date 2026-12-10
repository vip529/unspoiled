import type { Universe } from "@unspoiled/core/schema";

export type UnitMeta = {
  index: number;
  id: string;
  label: string;
  tokens: number;
  sourceFile: string;
};

export type UnitText = {
  index: number;
  id: string;
  label: string;
  text: string;
  tokens: number;
};

export type AskResponse = {
  answer: string;
  cached: boolean;
  lock: { from: number; to: number; label: string };
  promptTokensEstimate: number;
  strippedCitations?: number[];
};

export type ScoreBlock = {
  leakRate?: number;
  callbackRecall?: number;
  futureCitationRate?: number;
  goldCitationRate?: number;
};

export type Benchmark = {
  generatedAt?: string;
  corpus?: string;
  questions?: number;
  savant?: ScoreBlock;
  bm25?: ScoreBlock;
  results?: {
    id?: string;
    question: string;
    currentUnit?: number;
    goldUnit?: number;
    bm25Answer?: string;
    savantAnswer?: string;
    bm25Leaked?: boolean;
    savantLeaked?: boolean;
    bm25Recalled?: boolean;
    savantRecalled?: boolean;
    bm25Citations?: { cited: number[]; futureCitations: number[]; citedGold: boolean };
    savantCitations?: { cited: number[]; futureCitations: number[]; citedGold: boolean };
  }[];
};

async function readError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: string };
    return data.error ?? response.statusText;
  } catch {
    return response.statusText;
  }
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(await readError(response));
  return (await response.json()) as T;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(await readError(response));
  return (await response.json()) as T;
}

export const api = {
  universe: (corpus: string) => fetchJson<Universe>(`/api/${corpus}/universe`),
  units: (corpus: string) => fetchJson<UnitMeta[]>(`/api/${corpus}/units`),
  unit: (corpus: string, index: number) => fetchJson<UnitText>(`/api/${corpus}/unit/${index}`),
  ask: (corpus: string, unit: number, question: string) =>
    postJson<AskResponse>(`/api/${corpus}/ask`, { unit, question }),
  recap: (corpus: string, unit: number) => postJson<AskResponse>(`/api/${corpus}/recap`, { unit }),
  benchmark: (corpus: string) => fetchJson<Benchmark>(`/api/${corpus}/benchmark`),
};
