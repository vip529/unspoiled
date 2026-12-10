import type { CharacterView } from "@unspoiled/core/domain";

export function Dossier({
  characters,
  selectedId,
  onSelect,
  unitLabel,
}: {
  characters: CharacterView[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  unitLabel: (index: number) => string;
}) {
  if (characters.length === 0) {
    return <div className="empty-state">No one has walked on stage yet.</div>;
  }
  const selected = characters.find((character) => character.id === selectedId) ?? characters[0];
  if (!selected) return null;

  return (
    <div className="dossier">
      <div className="dossier-head">
        <select
          className="character-select"
          value={selected.id}
          onChange={(event) => onSelect(event.target.value)}
        >
          {characters.map((character) => (
            <option key={character.id} value={character.id}>
              {character.name}
            </option>
          ))}
        </select>
        <span className={`status status-${selected.status}`}>{selected.status}</span>
      </div>
      <p className="muted small">First appearance: {unitLabel(selected.firstAppearanceUnit)}</p>

      <h3>Known so far</h3>
      {selected.bio.length === 0 && <p className="muted small">Nothing established yet.</p>}
      {selected.bio.map((entry, index) => (
        <p key={index} className="bio-entry">
          {entry}
        </p>
      ))}

      <h3>Milestones</h3>
      {selected.milestones.length === 0 && <p className="muted small">Nothing recorded yet.</p>}
      {selected.milestones.map((milestone, index) =>
        milestone.kind === "unlocked" ? (
          <div key={`unlocked-${index}`} className="milestone unlocked">
            <p>{milestone.text}</p>
            <blockquote>
              {milestone.quote} <span className="unit-chip static">{milestone.unitId.toUpperCase()}</span>
            </blockquote>
          </div>
        ) : (
          <div key={`redacted-${index}`} className="milestone redacted">
            <span className="redacted-bar" />
            <span className="redacted-label">REDACTED · unlocks at {unitLabel(milestone.unlockUnit)}</span>
          </div>
        ),
      )}
    </div>
  );
}
