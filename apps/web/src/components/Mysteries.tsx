import type { MysteryView, SlicedUniverse } from "@unspoiled/core/domain";

function unitOf(unitId: string): number {
  const parsed = Number(unitId.replace(/^u/, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function Mysteries({
  mysteries,
  callbacks,
  onJump,
  sectionLabel,
}: {
  mysteries: MysteryView[];
  callbacks: SlicedUniverse["callbacks"];
  onJump: (index: number) => void;
  sectionLabel: (index: number) => string;
}) {
  const short = (index: number): string => {
    const label = sectionLabel(index);
    return label.length > 28 ? `${label.slice(0, 27)}…` : label;
  };

  return (
    <div className="mysteries">
      <div className="subhead" style={{ marginTop: 0 }}>
        Mysteries
      </div>
      {mysteries.length === 0 && <p className="bio-entry">No mysteries have surfaced yet.</p>}
      {mysteries.map((mystery) => (
        <div key={mystery.id} className="mystery-item">
          <p className="mystery-title">{mystery.title}</p>
          <p className="mystery-question">{mystery.question}</p>
          {mystery.status === "solved" ? (
            <div className="status-word solved">
              <span className="status-mark" aria-hidden="true">
                ✓
              </span>
              Solved{mystery.resolvedUnit !== null ? ` at ${short(mystery.resolvedUnit)}` : ""}
            </div>
          ) : (
            <div className="status-word open">
              <span className="status-mark" aria-hidden="true">
                ○
              </span>
              Open
            </div>
          )}
          {mystery.quotes.map((citation, index) => (
            <blockquote key={index} className="quote">
              {citation.quote}
              <button className="section-ref" onClick={() => onJump(unitOf(citation.unitId))}>
                {short(unitOf(citation.unitId))}
              </button>
            </blockquote>
          ))}
        </div>
      ))}

      <div className="subhead">Echoes</div>
      {callbacks.length === 0 && <p className="bio-entry">Nothing has echoed back yet.</p>}
      {callbacks.map((callback) => (
        <div key={callback.id} className="echo-item">
          <p className="echo-note">{callback.note}</p>
          {callback.quotes.map((citation, index) => (
            <blockquote key={index} className="quote">
              {citation.quote}
            </blockquote>
          ))}
          <button className="section-ref" onClick={() => onJump(callback.fromUnit)}>
            Go to {short(callback.fromUnit)}
          </button>
        </div>
      ))}
    </div>
  );
}
