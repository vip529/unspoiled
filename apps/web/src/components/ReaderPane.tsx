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
  if (!unit) return <div className="reader-empty">Opening this section…</div>;

  const body = unit.text.startsWith(unit.label)
    ? unit.text.slice(unit.label.length).trimStart()
    : unit.text;
  const paragraphs = body
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s*\n\s*/g, " ").replace(/\s{2,}/g, " ").trim())
    .filter((paragraph) => paragraph.length > 0);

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

  const renderLine = (line: string, key: number) => {
    if (!pattern) return <span key={key}>{line}</span>;
    const parts = line.split(pattern);
    return (
      <span key={key}>
        {parts.map((part, index) => {
          const id = index % 2 === 1 ? byName.get(part.toLowerCase()) : undefined;
          if (id) {
            return (
              <button key={index} className="hl" onClick={() => onSelect(id)}>
                {part}
              </button>
            );
          }
          return <span key={index}>{part}</span>;
        })}
      </span>
    );
  };

  return (
    <article className="reader" data-unit={unit.index}>
      <div className="reader-kicker">Section {unit.index + 1}</div>
      <h1>{unit.label}</h1>
      <div className="reader-ornament" aria-hidden="true">
        <svg width="26" height="14" viewBox="0 0 26 14" fill="none" stroke="currentColor" strokeWidth="1.1">
          <path d="M1 7c4-6 8-6 12 0 4-6 8-6 12 0-4 6-8 6-12 0-4 6-8 6-12 0Z" />
        </svg>
      </div>
      <div className="reader-text">
        {paragraphs.map((paragraph, index) => (
          <p key={index}>{renderLine(paragraph, index)}</p>
        ))}
      </div>
    </article>
  );
}
