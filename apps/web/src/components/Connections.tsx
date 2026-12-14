import { useMemo } from "react";
import { Background, ReactFlow, type Edge as FlowEdge, type Node } from "@xyflow/react";
import type { SlicedUniverse } from "@unspoiled/core/domain";

const DASH: Record<string, string | undefined> = {
  ally: undefined,
  rival: "6 4",
  betrayal: "2 3",
  family: "10 3 2 3",
  mentor: "14 4",
};

const LEGEND: { type: string; label: string }[] = [
  { type: "ally", label: "Ally" },
  { type: "rival", label: "Rival" },
  { type: "betrayal", label: "Betrayal" },
  { type: "family", label: "Family" },
  { type: "mentor", label: "Mentor" },
];

type PersonNode = Node<{ label: string }>;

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
  const nodes = useMemo<PersonNode[]>(() => {
    const visible = characters.slice(0, 40);
    return visible.map((character, index, all) => {
      const angle = (2 * Math.PI * index) / Math.max(all.length, 1) - Math.PI / 2;
      const radius = 150 + (index % 3) * 62;
      const classes = ["person-node"];
      if (character.id === selectedId) classes.push("selected");
      if (character.status === "dead") classes.push("dead");
      return {
        id: character.id,
        position: { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius },
        data: { label: character.name },
        className: classes.join(" "),
      };
    });
  }, [characters, selectedId]);

  const flowEdges = useMemo<FlowEdge[]>(() => {
    const ids = new Set(nodes.map((node) => node.id));
    return edges
      .filter((edge) => ids.has(edge.from) && ids.has(edge.to))
      .slice(0, 80)
      .map((edge, index) => ({
        id: `${edge.from}-${edge.to}-${edge.unlockUnit}-${index}`,
        source: edge.from,
        target: edge.to,
        className: "edge-reveal",
        style: { strokeDasharray: DASH[edge.type] },
      }));
  }, [edges, nodes]);

  if (characters.length === 0) {
    return <div className="empty-state">No connections have formed yet.</div>;
  }

  return (
    <div className="graph-wrap">
      <div className="graph-canvas">
        <ReactFlow
          nodes={nodes}
          edges={flowEdges}
          fitView
          fitViewOptions={{ padding: 0.3 }}
          onNodeClick={(_, node) => onSelect(node.id)}
          nodesConnectable={false}
          minZoom={0.35}
          proOptions={{ hideAttribution: true }}
        >
          <Background color="var(--hairline)" gap={26} />
        </ReactFlow>
      </div>
      <div className="graph-legend" aria-label="Connection types">
        {LEGEND.map((entry) => (
          <span key={entry.type} className="legend-item">
            <span className={`legend-line ${entry.type}`} aria-hidden="true" />
            {entry.label}
          </span>
        ))}
      </div>
    </div>
  );
}
