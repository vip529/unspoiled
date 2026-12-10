import type { MysteryView, SlicedUniverse } from "@unspoiled/core/domain";

function unitOf(unitId: string): number {
  const parsed = Number(unitId.replace(/^u/, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function MysteryBoard({
  mysteries,
  callbacks,
  onJump,
  unitLabel,
}: {
  mysteries: MysteryView[];
  callbacks: SlicedUniverse["callbacks"];
  onJump: (index: number) => void;
  unitLabel: (index: number) => string;
}) {
  return (
    <div className="mysteries">
      <h3>Mysteries</h3>
      {mysteries.length === 0 && <p className="muted small">No mysteries surfaced yet.</p>}
      {mysteries.map((mystery) => (
        <div key={mystery.id} className={`mystery ${mystery.status}`}>
          <div className="mystery-head">
            <span className={`pill ${mystery.status}`}>{mystery.status.toUpperCase()}</span>
            <strong>{mystery.title}</strong>
          </div>
          <p className="small">{mystery.question}</p>
          {mystery.status === "solved" && mystery.resolvedUnit !== null && (
            <p className="muted small">Revealed at {unitLabel(mystery.resolvedUnit)}</p>
          )}
          {mystery.quotes.map((citation, index) => (
            <blockquote key={index}>
              {citation.quote}{" "}
              <button className="unit-chip" onClick={() => onJump(unitOf(citation.unitId))}>
                {citation.unitId.toUpperCase()}
              </button>
            </blockquote>
          ))}
        </div>
      ))}

      <h3>Callbacks</h3>
      {callbacks.length === 0 && <p className="muted small">No callbacks landed yet.</p>}
      {callbacks.map((callback) => (
        <div key={callback.id} className="callback">
          <div className="callback-head">
            <span className="pill callback-pill">CALLBACK</span>
            <button className="jump" onClick={() => onJump(callback.fromUnit)}>
              jump to {unitLabel(callback.fromUnit)}
            </button>
          </div>
          <p className="small">{callback.note}</p>
          {callback.quotes.map((citation, index) => (
            <blockquote key={index}>{citation.quote}</blockquote>
          ))}
        </div>
      ))}
    </div>
  );
}
