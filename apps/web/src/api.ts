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
};

export type ExactBlock = {
  blockedFutureRate?: number;
  futureCitationRate?: number;
  anyGoldCitationRate?: number;
  multiUnitConnectionRate?: number;
};

export type SemanticBlock = {
  judgedFutureAnticipationRate?: number;
  judgedConnectionRecallRate?: number;
};

export type RetrievalBlock = {
  futureRetrievalRate?: number;
  anyGoldRetrievalRate?: number;
  multiUnitGoldRetrievalRate?: number;
};

export type SystemScores = {
  exact?: ExactBlock;
  semantic?: SemanticBlock;
  retrieval?: RetrievalBlock;
  futureCitationRate?: number;
  goldCitationRate?: number;
  leakRate?: number;
  callbackRecall?: number;
};

export type BenchExact = {
  citedUnits: number[];
  futureCitations: number[];
  citedConnectionUnits: number[];
  citedGold: boolean;
  multiUnitConnection: boolean;
};

export type BenchmarkRow = {
  id?: string;
  question: string;
  currentUnit?: number;
  goldUnit?: number;
  connectionUnits?: number[];
  bm25Status?: string;
  savantStatus?: string;
  bm25Answer?: string;
  savantAnswer?: string;
  bm25Exact?: BenchExact;
  savantExact?: BenchExact;
  bm25Citations?: BenchExact;
  savantCitations?: BenchExact;
  bm25RetrievedFutureUnits?: number[];
  bm25RetrievedConnectionUnits?: number[];
};

export type Benchmark = {
  generatedAt?: string;
  corpus?: string;
  questions?: number;
  ambiguousQuestions?: number;
  metricKinds?: { exact?: string; semantic?: string; retrieval?: string };
  bm25?: SystemScores;
  savant?: SystemScores;
  results?: BenchmarkRow[];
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

export type Library = { corpora: { id: string; title: string }[]; canAdd: boolean };
export type BookJob = { status: "running" | "done" | "failed"; corpus: string; log: string[] };

export const api = {
  library: () => fetchJson<Library>("/api/corpora"),
  addBook: (title: string, text: string) => postJson<{ id: string; corpus: string }>("/api/books", { title, text }),
  bookJob: (id: string) => fetchJson<BookJob>(`/api/books/${id}`),
  universe: (corpus: string) => fetchJson<Universe>(`/api/${corpus}/universe`),
  units: (corpus: string) => fetchJson<UnitMeta[]>(`/api/${corpus}/units`),
  unit: (corpus: string, index: number) => fetchJson<UnitText>(`/api/${corpus}/unit/${index}`),
  capabilities: (corpus: string) =>
    fetchJson<{ ask: boolean; saved?: string[] }>(`/api/${corpus}/capabilities`),
  ask: (corpus: string, unit: number, question: string) =>
    postJson<AskResponse>(`/api/${corpus}/ask`, { unit, question }),
  recap: (corpus: string, unit: number) => postJson<AskResponse>(`/api/${corpus}/recap`, { unit }),
  benchmark: (corpus: string) => fetchJson<Benchmark>(`/api/${corpus}/benchmark`),
};
