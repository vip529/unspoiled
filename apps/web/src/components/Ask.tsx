import { useEffect, useRef, useState } from "react";
import { api, type AskResponse } from "../api.ts";

function renderAnswer(
  text: string,
  sectionLabel: (index: number) => string,
  onJump: (index: number) => void,
) {
  const short = (index: number): string => {
    const label = sectionLabel(index);
    return label.length > 22 ? `${label.slice(0, 21)}…` : label;
  };
  return text.split(/(\[UNIT \d+(?::[^\]]*)?\])/g).map((part, index) => {
    const match = part.match(/^\[UNIT (\d+)(?::([\s\S]*))?\]$/);
    if (!match?.[1]) return <span key={index}>{part}</span>;
    const unit = Number(match[1]);
    return (
      <span key={index}>
        <button className="citation" onClick={() => onJump(unit)} title={sectionLabel(unit)}>
          {short(unit)}
        </button>
        {match[2] ? <span className="cite-aside">{match[2]}</span> : null}
      </span>
    );
  });
}

export function Ask({
  corpus,
  currentUnit,
  sectionLabel,
  onJump,
}: {
  corpus: string;
  currentUnit: number;
  sectionLabel: (index: number) => string;
  onJump: (index: number) => void;
}) {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [saved, setSaved] = useState<string[]>([]);
  const [question, setQuestion] = useState("");
  const [response, setResponse] = useState<AskResponse | null>(null);
  const [loading, setLoading] = useState<"ask" | "recap" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    api
      .capabilities(corpus)
      .then((capabilities) => {
        if (cancelled) return;
        setAvailable(capabilities.ask);
        setSaved(capabilities.saved ?? []);
      })
      .catch(() => {
        if (!cancelled) setAvailable(false);
      });
    return () => {
      cancelled = true;
    };
  }, [corpus]);

  useEffect(() => {
    requestRef.current += 1;
    setResponse(null);
    setError(null);
    setLoading(null);
  }, [currentUnit, corpus]);

  const run = async (mode: "ask" | "recap", asked: string = question) => {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    setLoading(mode);
    setError(null);
    try {
      const result =
        mode === "ask" ? await api.ask(corpus, currentUnit, asked) : await api.recap(corpus, currentUnit);
      if (requestId === requestRef.current) setResponse(result);
    } catch (caught) {
      if (requestId === requestRef.current) {
        setError(caught instanceof Error ? caught.message : String(caught));
      }
    } finally {
      if (requestId === requestRef.current) setLoading(null);
    }
  };

  return (
    <div className="ask">
      <p className="ask-intro">Ask about what you have read.</p>
      <div className="ask-checkpoint">At {sectionLabel(currentUnit)}</div>

      {available === false && saved.length > 0 ? (
        <div className="ask-saved">
          <div className="ask-checkpoint">This offline copy has saved answers. Try one, then move ahead and ask again.</div>
          {saved.map((entry) => (
            <button
              key={entry}
              className="quiet-button ask-suggestion"
              onClick={() => {
                setQuestion(entry);
                void run("ask", entry);
              }}
              disabled={loading !== null}
            >
              {entry}
            </button>
          ))}
        </div>
      ) : available === false ? (
        <div className="ask-unavailable">
          <strong>Ask is unavailable here.</strong>
          This copy runs offline without a model connection. Reading, People, Connections and
          Mysteries still work.
        </div>
      ) : available === null ? (
        <div className="ask-checkpoint">Checking availability…</div>
      ) : (
        <>
          <label className="sr-only" htmlFor="ask-question">
            Your question
          </label>
          <textarea
            id="ask-question"
            className="ask-field"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder={corpus === "mahabharata" ? "Who is Karna, really?" : "How did Holmes know about Afghanistan?"}
            rows={3}
          />
          <div className="ask-actions">
            <button
              className="primary-button"
              onClick={() => run("ask")}
              disabled={loading !== null || question.trim().length === 0}
            >
              {loading === "ask" ? "Reading…" : "Ask"}
            </button>
            <button className="quiet-button" onClick={() => run("recap")} disabled={loading !== null}>
              {loading === "recap" ? "Recapping…" : "Recap"}
            </button>
          </div>
        </>
      )}

      {error && <div className="ask-error">{error}</div>}

      {response && (
        <div className="answer">
          <div className="answer-meta">
            Up to {response.lock.label}
            {response.cached ? " · saved answer" : ""}
          </div>
          <div className="answer-text">{renderAnswer(response.answer, sectionLabel, onJump)}</div>
        </div>
      )}
    </div>
  );
}
