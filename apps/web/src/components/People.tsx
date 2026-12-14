import type { CharacterView } from "@unspoiled/core/domain";

function unitOf(unitId: string): number {
  const parsed = Number(unitId.replace(/^u/, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function People({
  characters,
  selectedId,
  onSelect,
  sectionLabel,
  onJump,
}: {
  characters: CharacterView[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  sectionLabel: (index: number) => string;
  onJump: (index: number) => void;
}) {
  if (characters.length === 0) {
    return <div className="empty-state">No one has appeared yet.</div>;
  }
  const selected = characters.find((character) => character.id === selectedId) ?? characters[0];
  if (!selected) return null;

  const short = (index: number): string => {
    const label = sectionLabel(index);
    return label.length > 32 ? `${label.slice(0, 31)}…` : label;
  };
  const statusWord =
    selected.status === "alive" ? "Alive" : selected.status === "dead" ? "Dead" : "Missing";

  return (
    <div className="people">
      <label className="sr-only" htmlFor="person-picker">
        Choose a person
      </label>
      <select
        id="person-picker"
        className="person-select"
        value={selected.id}
        onChange={(event) => onSelect(event.target.value)}
      >
        {characters.map((character) => (
          <option key={character.id} value={character.id}>
            {character.name}
          </option>
        ))}
      </select>

      <div className="person-detail">
        <h2 className="person-name">{selected.name}</h2>
        <div className="person-status">
          <span className={`status-dot ${selected.status}`} aria-hidden="true" />
          {statusWord}
        </div>
        <div className="person-first">First seen at {sectionLabel(selected.firstAppearanceUnit)}</div>

        <div className="subhead">Known so far</div>
        {selected.bio.length === 0 && <p className="bio-entry">Nothing recorded yet.</p>}
        {selected.bio.map((entry, index) => (
          <p key={index} className="bio-entry">
            {entry}
          </p>
        ))}

        <div className="subhead">Moments</div>
        {selected.milestones.length === 0 && <p className="bio-entry">Nothing recorded yet.</p>}
        {selected.milestones.map((milestone, index) =>
          milestone.kind === "unlocked" ? (
            <div key={`unlocked-${index}`} className="milestone unlocked">
              <p>{milestone.text}</p>
              <blockquote>
                {milestone.quote}{" "}
                <button
                  className="section-ref"
                  onClick={() => onJump(unitOf(milestone.unitId))}
                >
                  {short(unitOf(milestone.unitId))}
                </button>
              </blockquote>
            </div>
          ) : (
            <div key={`locked-${index}`} className="milestone locked">
              <span className="lock-bar" aria-hidden="true" />
              <span className="lock-word">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <rect x="5" y="11" width="14" height="10" rx="2" />
                  <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                </svg>
                Still ahead
              </span>
            </div>
          ),
        )}
      </div>
    </div>
  );
}
