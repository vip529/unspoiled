import { useEffect, useState } from "react";
import { api, type Benchmark, type BenchmarkRow, type SystemScores } from "../api.ts";

function percent(value: number | undefined): string {
  return value === undefined ? "n/a" : `${Math.round(value * 100)}%`;
}

function exactFuture(scores: SystemScores | undefined): number | undefined {
  return scores?.exact?.futureCitationRate ?? scores?.futureCitationRate;
}

function exactGold(scores: SystemScores | undefined): number | undefined {
  return scores?.exact?.anyGoldCitationRate ?? scores?.goldCitationRate;
}

function exactMulti(scores: SystemScores | undefined): number | undefined {
  return scores?.exact?.multiUnitConnectionRate;
}

function semanticAnticipation(scores: SystemScores | undefined): number | undefined {
  return scores?.semantic?.judgedFutureAnticipationRate ?? scores?.leakRate;
}

function semanticRecall(scores: SystemScores | undefined): number | undefined {
  return scores?.semantic?.judgedConnectionRecallRate ?? scores?.callbackRecall;
}

function rowExact(row: BenchmarkRow, which: "bm25" | "savant") {
  return which === "bm25" ? (row.bm25Exact ?? row.bm25Citations) : (row.savantExact ?? row.savantCitations);
}

const LEGACY = (benchmark: Benchmark): boolean =>
  benchmark.bm25?.exact === undefined && benchmark.bm25?.futureCitationRate !== undefined;

export function ProofDrawer({ corpus, onClose }: { corpus: string; onClose: () => void }) {
  const [benchmark, setBenchmark] = useState<Benchmark | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .benchmark(corpus)
      .then((data) => {
        if (!cancelled) setBenchmark(data);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : String(caught));
      });
    return () => {
      cancelled = true;
    };
  }, [corpus]);

  const legacy = benchmark ? LEGACY(benchmark) : false;

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer" onClick={(event) => event.stopPropagation()}>
        <div className="drawer-head">
          <div>
            <div className="drawer-kicker">THE PROOF</div>
            <h2>RAG vs SubQ Savant</h2>
          </div>
          <button className="ghost-button" onClick={onClose}>
            close
          </button>
        </div>

        {legacy && (
          <div className="notice">
            Historical run, Dec 10 2026, before the checkpoint-fairness fixes. Not regenerated.
          </div>
        )}

        {benchmark && (
          <>
            <div className="metric-group-title">Exact citation metrics (deterministic)</div>
            <div className="scorecards">
              <div className="scorecard">
                <div className="scorecard-title">BM25 RAG</div>
                <div className="scorecard-row">
                  <span>Future units cited</span>
                  <strong className="bad">{percent(exactFuture(benchmark.bm25))}</strong>
                </div>
                <div className="scorecard-row">
                  <span>Gold callback cited</span>
                  <strong>{percent(exactGold(benchmark.bm25))}</strong>
                </div>
                <div className="scorecard-row">
                  <span>Multi-unit connection</span>
                  <strong>{percent(exactMulti(benchmark.bm25))}</strong>
                </div>
              </div>
              <div className="scorecard highlight">
                <div className="scorecard-title">SubQ Savant 4M</div>
                <div className="scorecard-row">
                  <span>Future units cited</span>
                  <strong className="good">{percent(exactFuture(benchmark.savant))}</strong>
                </div>
                <div className="scorecard-row">
                  <span>Gold callback cited</span>
                  <strong className="good">{percent(exactGold(benchmark.savant))}</strong>
                </div>
                <div className="scorecard-row">
                  <span>Multi-unit connection</span>
                  <strong className="good">{percent(exactMulti(benchmark.savant))}</strong>
                </div>
              </div>
            </div>

            <div className="metric-group-title">Semantic judged metrics (secondary, noisy)</div>
            <table className="bench-table compact">
              <thead>
                <tr>
                  <th>System</th>
                  <th>Future anticipation</th>
                  <th>Connection recall</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>BM25 RAG</td>
                  <td>{percent(semanticAnticipation(benchmark.bm25))}</td>
                  <td>{percent(semanticRecall(benchmark.bm25))}</td>
                </tr>
                <tr>
                  <td>Savant 4M</td>
                  <td>{percent(semanticAnticipation(benchmark.savant))}</td>
                  <td>{percent(semanticRecall(benchmark.savant))}</td>
                </tr>
              </tbody>
            </table>
            <p className="muted small">
              Judge labels are about whether an answer anticipates later events, not whether the
              system crossed the reader boundary. The label audit found 8 of 10 questions were
              already disclosed before their checkpoint (AUDIT.md).
            </p>
          </>
        )}

        {benchmark?.results && benchmark.results.length > 0 && (
          <table className="bench-table">
            <thead>
              <tr>
                <th>Question</th>
                <th>BM25 RAG</th>
                <th>Savant 4M</th>
              </tr>
            </thead>
            <tbody>
              {benchmark.results.map((row, index) => {
                const bm25 = rowExact(row, "bm25");
                const savant = rowExact(row, "savant");
                return (
                  <tr key={index}>
                    <td>{row.question}</td>
                    <td>
                      <span className={(bm25?.futureCitations?.length ?? 0) > 0 ? "bad" : "good"}>
                        future cites {bm25?.futureCitations?.length ?? 0}
                      </span>
                      {" · "}
                      {(bm25?.citedConnectionUnits?.length ?? 0) > 0 ? "gold hit" : "gold miss"}
                    </td>
                    <td>
                      <span className={(savant?.futureCitations?.length ?? 0) > 0 ? "bad" : "good"}>
                        future cites {savant?.futureCitations?.length ?? 0}
                      </span>
                      {" · "}
                      {(savant?.citedConnectionUnits?.length ?? 0) > 0 ? "gold hit" : "gold miss"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {!benchmark && (
          <div className="drawer-empty">
            <p>
              No benchmark yet for this corpus. Run{" "}
              <code>npm run cli -- bench --corpus {corpus}</code> to compare BM25 retrieval against
              the Savant 4M reader.
            </p>
            {error && <p className="muted small">{error}</p>}
          </div>
        )}

        <div className="drawer-notes">
          <p>
            <strong>What the comparison means:</strong> BM25 searches the whole corpus, so it can
            retrieve a chapter the reader has not reached. Savant receives only the checkpoint
            slice. The source text itself can still foreshadow later events, so this is not a
            spoiler-proofness certificate.
          </p>
          <p>
            <strong>Why 4M matters:</strong> the same window compiles the entire saga in one pass,
            keeping cross-book connections that chunked retrieval can lose.
          </p>
        </div>
      </div>
    </div>
  );
}
