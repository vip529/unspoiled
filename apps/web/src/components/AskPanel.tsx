import { useState } from "react";
import { api, type AskResponse } from "../api.ts";

export function AskPanel({
  corpus,
  currentUnit,
  onJump,
}: {
  corpus: string;
  currentUnit: number;
  onJump: (index: number) => void;
}) {
  const [question, setQuestion] = useState("Who is the suspect so far?");
  const [response, setResponse] = useState<AskResponse | null>(null);
  const [loading, setLoading] = useState<"ask" | "recap" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (mode: "ask" | "recap") => {
    setLoading(mode);
    setError(null);
    try {
      const result =
        mode === "ask" ? await api.ask(corpus, currentUnit, question) : await api.recap(corpus, currentUnit);
      setResponse(result);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setLoading(null);
    }
  };

  const renderAnswer = (text: string) =>
    text.split(/(\[UNIT \d+\])/g).map((part, index) => {
      const match = part.match(/^\[UNIT (\d+)\]$/);
      if (match?.[1]) {
        return (
          <button key={index} className="unit-chip" onClick={() => onJump(Number(match[1]))}>
            {part}
          </button>
        );
      }
      return <span key={index}>{part}</span>;
    });

  return (
    <div className="ask">
      <div className="ask-lock">
        Reader checkpoint: input limited to units 0 to {currentUnit}. Citations past it are
        stripped.
      </div>
      <textarea
        value={question}
        onChange={(event) => setQuestion(event.target.value)}
        rows={3}
        placeholder="Ask anything about the story so far..."
      />
      <div className="ask-actions">
        <button
          className="primary-button"
          onClick={() => run("ask")}
          disabled={loading !== null || question.trim().length === 0}
        >
          {loading === "ask" ? "Thinking..." : "Ask"}
        </button>
        <button className="ghost-button" onClick={() => run("recap")} disabled={loading !== null}>
          {loading === "recap" ? "Recapping..." : "Previously on"}
        </button>
      </div>
      {error && <div className="error-box">{error}</div>}
      {response && (
        <div className="answer">
          <div className="answer-meta">
            LOCKED TO {response.lock.label} · ~{response.promptTokensEstimate.toLocaleString()} prompt
            tokens{response.cached ? " · cache hit" : ""}
            {response.strippedCitations && response.strippedCitations.length > 0
              ? ` · ${response.strippedCitations.length} future citation(s) removed`
              : ""}
          </div>
          <div className="answer-text">{renderAnswer(response.answer)}</div>
        </div>
      )}
    </div>
  );
}
