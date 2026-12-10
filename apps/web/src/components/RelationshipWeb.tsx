import { useMemo } from "react";
import { Background, Controls, ReactFlow, type Edge as FlowEdge, type Node } from "@xyflow/react";
import type { SlicedUniverse } from "@unspoiled/core/domain";

const EDGE_COLORS: Record<string, string> = {
  ally: "#4fae7a",
  rival: "#d99a3d",
  betrayal: "#d05a4e",
  family: "#6a8fd8",
  mentor: "#9a7fd0",
};

type CharacterNode = Node<{ label: string }>;

export function RelationshipWeb({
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
  const nodes = useMemo<CharacterNode[]>(() => {
    const visible = characters.slice(0, 40);
    return visible.map((character, index, all) => {
      const angle = (2 * Math.PI * index) / Math.max(all.length, 1) - Math.PI / 2;
      const radius = 150 + (index % 3) * 60;
      const selected = character.id === selectedId;
      return {
        id: character.id,
        position: { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius },
        data: { label: character.name },
        style: {
          width: 118,
          padding: "7px 8px",
          fontSize: 10,
          fontFamily: "var(--mono)",
          textAlign: "center" as const,
          color: character.status === "dead" ? "#6b675d" : "#e9e5da",
          background: selected ? "#2a2114" : "#15151d",
          border: `1px solid ${selected ? "#e8b04b" : "#2a2a36"}`,
          borderRadius: 8,
          opacity: character.status === "dead" ? 0.55 : 1,
        },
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
        label: edge.type,
        style: { stroke: EDGE_COLORS[edge.type] ?? "#666", strokeWidth: 1.5 },
        labelStyle: { fill: "#8b8779", fontSize: 9, fontFamily: "monospace" },
        labelBgStyle: { fill: "#0a0a0d" },
      }));
  }, [edges, nodes]);

  if (characters.length === 0) {
    return <div className="empty-state">No characters have appeared yet.</div>;
  }

  return (
    <div className="graph-wrap">
      <ReactFlow
        nodes={nodes}
        edges={flowEdges}
        fitView
        fitViewOptions={{ padding: 0.25 }}
        onNodeClick={(_, node) => onSelect(node.id)}
        nodesDraggable
        nodesConnectable={false}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#1c1c25" gap={22} />
        <Controls showInteractive={false} />
      </ReactFlow>
      <div className="graph-legend">
        {Object.entries(EDGE_COLORS).map(([type, color]) => (
          <span key={type} className="legend-item">
            <span className="legend-swatch" style={{ background: color }} />
            {type}
          </span>
        ))}
      </div>
    </div>
  );
}
