import { useEffect, useState } from "react";
import { api, type Benchmark } from "../api.ts";

function percent(value: number | undefined): string {
  return value === undefined ? "n/a" : `${Math.round(value * 100)}%`;
}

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

        {benchmark && (
          <div className="scorecards">
            <div className="scorecard">
              <div className="scorecard-title">BM25 RAG</div>
              <div className="scorecard-row">
                <span>Future citations</span>
                <strong className="bad">{percent(benchmark.bm25?.futureCitationRate)}</strong>
              </div>
              <div className="scorecard-row">
                <span>Gold callback cited</span>
                <strong>{percent(benchmark.bm25?.goldCitationRate)}</strong>
              </div>
            </div>
            <div className="scorecard highlight">
              <div className="scorecard-title">SubQ Savant 4M</div>
              <div className="scorecard-row">
                <span>Future citations</span>
                <strong className="good">{percent(benchmark.savant?.futureCitationRate)}</strong>
              </div>
              <div className="scorecard-row">
                <span>Gold callback cited</span>
                <strong className="good">{percent(benchmark.savant?.goldCitationRate)}</strong>
              </div>
            </div>
          </div>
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
              {benchmark.results.map((row, index) => (
                <tr key={index}>
                  <td>{row.question}</td>
                  <td>
                    <span className={(row.bm25Citations?.futureCitations.length ?? 0) > 0 ? "bad" : "good"}>
                      future cites {row.bm25Citations?.futureCitations.length ?? 0}
                    </span>
                    {" · "}
                    {row.bm25Citations?.citedGold ? "gold hit" : "gold miss"}
                  </td>
                  <td>
                    <span className={(row.savantCitations?.futureCitations.length ?? 0) > 0 ? "bad" : "good"}>
                      future cites {row.savantCitations?.futureCitations.length ?? 0}
                    </span>
                    {" · "}
                    {row.savantCitations?.citedGold ? "gold hit" : "gold miss"}
                  </td>
                </tr>
              ))}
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
            <strong>Why this matters:</strong> RAG retrieves the most similar chunks from the whole
            corpus, so it can surface a twist from a chapter you have not reached. Savant answers
            from a physically truncated slice, so it cannot.
          </p>
          <p>
            <strong>Why 4M matters:</strong> the same window compiles the entire saga in one pass,
            keeping cross-book callbacks that chunked retrieval loses.
          </p>
        </div>
      </div>
    </div>
  );
}
