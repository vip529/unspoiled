import { useEffect, useState } from "react";
import { api, type Benchmark, type BenchmarkRow, type SystemScores } from "../api.ts";

function percent(value: number | undefined): string {
  return value === undefined ? "n/a" : `${Math.round(value * 100)}%`;
}

function exactFuture(scores: SystemScores | undefined): number | undefined {
  return scores?.exact?.blockedFutureRate ?? scores?.exact?.futureCitationRate ?? scores?.futureCitationRate;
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

const isLegacy = (benchmark: Benchmark): boolean =>
  benchmark.bm25?.exact === undefined && benchmark.bm25?.futureCitationRate !== undefined;

export function Details({ corpus, onClose }: { corpus: string; onClose: () => void }) {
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

  const legacy = benchmark ? isLegacy(benchmark) : false;

  return (
    <div className="details-backdrop" onClick={onClose}>
      <div
        className="details"
        role="dialog"
        aria-modal="true"
        aria-label="Details"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="details-head">
          <h2>Details</h2>
          <button className="icon-button" onClick={onClose} aria-label="Close details">
            <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <p className="details-intro">How Unspoiled reads, and what the numbers mean.</p>

        <section className="details-section">
          <h3>The model</h3>
          <dl>
            <div className="detail-row">
              <dt>Model</dt>
              <dd>SubQ Savant 1.4, 4M-token context</dd>
            </div>
            <div className="detail-row">
              <dt>Compiling</dt>
              <dd>One pass over the whole saga per corpus, plus an optional thread pass.</dd>
            </div>
            <div className="detail-row">
              <dt>Reading time</dt>
              <dd>
                Only sections up to your position are sent. References past it are removed from
                answers.
              </dd>
            </div>
            <div className="detail-row">
              <dt>What that does not mean</dt>
              <dd>
                The source text can still foreshadow later events, and the compiled universe is
                audited, not certified. There is no spoiler-proofness guarantee.
              </dd>
            </div>
          </dl>
        </section>

        <section className="details-section">
          <h3>Evaluation</h3>
          {legacy && (
            <div className="notice">
              Historical run, Dec 10 2026, before the checkpoint-fairness fixes. Not regenerated.
            </div>
          )}

          {benchmark ? (
            <>
              {benchmark.results?.some(row => row.savantStatus) && (
                <p className="details-note">
                  Scores use displayed answers. Withheld answers count as misses.
                  {" "}Full text withheld {benchmark.results.filter(row => row.savantStatus !== "verified-quote").length}
                  {" "}of {benchmark.results.length}. Retrieval withheld {benchmark.results.filter(row => row.bm25Status !== "verified-quote").length}.
                </p>
              )}
              <table className="metric-table">
                <thead>
                  <tr>
                    <th>Exact citations</th>
                    <th>{benchmark.savant?.exact?.blockedFutureRate === undefined ? "Later citations" : "Future references blocked"}</th>
                    <th>Target cited</th>
                    <th>Multi-unit</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Retrieval</td>
                    <td>{percent(exactFuture(benchmark.bm25))}</td>
                    <td>{percent(exactGold(benchmark.bm25))}</td>
                    <td>{percent(exactMulti(benchmark.bm25))}</td>
                  </tr>
                  <tr>
                    <td>SubQ Savant</td>
                    <td>{percent(exactFuture(benchmark.savant))}</td>
                    <td>{percent(exactGold(benchmark.savant))}</td>
                    <td>{percent(exactMulti(benchmark.savant))}</td>
                  </tr>
                </tbody>
              </table>

              <table className="metric-table">
                <thead>
                  <tr>
                    <th>Model review</th>
                    <th>Possible spoilers</th>
                    <th>Connections found</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Retrieval</td>
                    <td>{percent(semanticAnticipation(benchmark.bm25))}</td>
                    <td>{percent(semanticRecall(benchmark.bm25))}</td>
                  </tr>
                  <tr>
                    <td>SubQ Savant</td>
                    <td>{percent(semanticAnticipation(benchmark.savant))}</td>
                    <td>{percent(semanticRecall(benchmark.savant))}</td>
                  </tr>
                </tbody>
              </table>
              <p className="details-note">
                Savant also judged these answers. It can mistake earlier clues for spoilers.
                {legacy ? " The original audit found that 8 of 10 answers were already visible." : null}
                {benchmark.ambiguousQuestions
                  ? ` ${benchmark.ambiguousQuestions} of ${benchmark.questions} questions had an ambiguous checkpoint.`
                  : null}
              </p>

              {benchmark.results && benchmark.results.length > 0 && (
                <>
                  <h3 style={{ marginTop: 26 }}>Per question</h3>
                  <table className="metric-table">
                    <thead>
                      <tr>
                        <th>Question</th>
                        <th>Retrieval</th>
                        <th>Savant</th>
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
                              {bm25?.futureCitations?.length ?? 0} future ·{" "}
                              {(bm25?.citedConnectionUnits?.length ?? 0) > 0 ? "target cited" : "miss"}
                            </td>
                            <td>
                              {savant?.futureCitations?.length ?? 0} future ·{" "}
                              {(savant?.citedConnectionUnits?.length ?? 0) > 0 ? "target cited" : "miss"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </>
              )}
            </>
          ) : (
            <p className="details-note">
              {error ?? "No evaluation has been recorded for this corpus yet."}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
