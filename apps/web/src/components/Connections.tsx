import { ReactFlow, type Node, type Edge, type EdgeProps } from "@xyflow/react";
import type { SlicedUniverse } from "@unspoiled/core/domain";

// A shared vertical stem keeps every name readable without scaling the labels.
function Stem({ targetY }: EdgeProps) {
  return (
    <path
      d={`M14 84 V${targetY + 27} q0 15 15 15 H36`}
      stroke="var(--teal)"
      fill="none"
      strokeWidth={1.25}
    />
  );
}
const edgeTypes = { stem: Stem };

const hues: Record<string, string> = {
  ally: "var(--teal)",
  rival: "var(--rose)",
  family: "var(--violet)",
  betrayal: "var(--rose)",
  mentor: "var(--saffron)",
};

export function Connections({
  characters,
  edges,
  selectedId,
  onSelect,
}: {
  characters: SlicedUniverse["characters"];
  edges: SlicedUniverse["edges"];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const focus = characters.find((c) => c.id === selectedId) ?? characters[0];
  if (!focus) return <div className="empty-state">No connections have formed yet.</div>;
  const ties = edges.filter((e) => e.from === focus.id || e.to === focus.id);
  const related = characters.filter(
    (c) => c.id !== focus.id && ties.some((e) => e.from === c.id || e.to === c.id),
  );
  const people = [focus, ...related];
  const nodes: Node[] = people.map((person, i) => {
    const initials = person.name
      .split(/\s+/)
      .filter((_, i, a) => i === 0 || i === a.length - 1)
      .map((w) => w.charAt(0))
      .join("");
    const labels = [
      ...new Set(ties.filter((t) => t.from === person.id || t.to === person.id).map((t) => t.type)),
    ];
    return {
      id: person.id,
      position: { x: 0, y: i * 126 },
      className: i === 0 ? "book-person chosen" : "book-person",
      ariaLabel: person.name,
      data: {
        label: (
          <>
            <span className="monogram">{initials}</span>
            <span>{person.name}</span>
            {i > 0 && (
              <span className="relation">
                {labels.map((type) => (
                  <span key={type} style={{ color: hues[type] }}>
                    {type}
                  </span>
                ))}
              </span>
            )}
          </>
        ),
      },
    };
  });
  const links: Edge[] = related.map((person) => ({
    id: person.id,
    source: focus.id,
    target: person.id,
    type: "stem",
  }));
  return (
    <div className="relationships">
      <select
        className="person-select"
        aria-label="Explore relationships for"
        value={focus.id}
        onChange={(e) => onSelect(e.target.value)}
      >
        {characters.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      <div className="book-tree" style={{ height: people.length * 126 + 8 }}>
        <ReactFlow
          key={focus.id}
          nodes={nodes}
          edges={links}
          edgeTypes={edgeTypes}
          nodesDraggable={false}
          nodesConnectable={false}
          panOnDrag={false}
          zoomOnScroll={false}
          zoomOnPinch={false}
          zoomOnDoubleClick={false}
          preventScrolling={false}
          elementsSelectable={false}
          onNodeClick={(_, node) => onSelect(node.id)}
          proOptions={{ hideAttribution: true }}
        />
      </div>
      {related.length === 0 && <p className="empty-state">No ties revealed for {focus.name} yet.</p>}
      {ties.length > 0 && (
        <details className="tie-details">
          <summary>Relationship details</summary>
          {ties.map((tie, i) => (
            <div key={i} className="tie">
              <span>{characters.find((p) => p.id === tie.from)?.name}</span>
              <em style={{ color: hues[tie.type] }}>{tie.type}</em>
              <span>{characters.find((p) => p.id === tie.to)?.name}</span>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}
