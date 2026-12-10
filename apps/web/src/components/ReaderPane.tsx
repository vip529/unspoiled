import type { CharacterView } from "@unspoiled/core/domain";
import type { UnitText } from "../api.ts";

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function ReaderPane({
  unit,
  characters,
  onSelect,
}: {
  unit: UnitText | null;
  characters: CharacterView[];
  onSelect: (id: string) => void;
}) {
  if (!unit) return <div className="reader-empty">Loading unit...</div>;

  const names = characters
    .flatMap((character) => [
      { name: character.name, id: character.id },
      ...character.aliases.map((alias) => ({ name: alias, id: character.id })),
    ])
    .filter((entry) => entry.name.length >= 3);
  const unique = [...new Map(names.map((entry) => [entry.name.toLowerCase(), entry])).values()];
  const pattern =
    unique.length > 0
      ? new RegExp(
          `(${unique
            .map((entry) => escapeRegExp(entry.name))
            .sort((a, b) => b.length - a.length)
            .join("|")})`,
          "gi",
        )
      : null;
  const byName = new Map(unique.map((entry) => [entry.name.toLowerCase(), entry.id]));
  const parts = pattern ? unit.text.split(pattern) : [unit.text];

  return (
    <article className="reader">
      <div className="reader-kicker">
        UNIT {unit.index} · {unit.tokens} TOKENS · SPOILER-LOCKED
      </div>
      <h1>{unit.label}</h1>
      <div className="reader-text">
        {parts.map((part, index) => {
          const id = byName.get(part.toLowerCase());
          if (pattern && index % 2 === 1 && id) {
            return (
              <button key={index} className="hl" onClick={() => onSelect(id)}>
                {part}
              </button>
            );
          }
          return <span key={index}>{part}</span>;
        })}
      </div>
    </article>
  );
}
