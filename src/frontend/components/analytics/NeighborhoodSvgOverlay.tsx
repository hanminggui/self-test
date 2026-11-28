import React from "react";
import type { SubjectPoint } from "../../types/admin";

export interface ProjectedNeighborhoodNode {
  sub: SubjectPoint;
  x: number;
  y: number;
  radius: number;
}

interface NeighborhoodLinksLayerProps {
  target: ProjectedNeighborhoodNode | null;
  nodes: ProjectedNeighborhoodNode[];
  keyPrefix: string;
}

/**
 * 3D 流形视图共享的邻域引力连线层
 */
export const NeighborhoodLinksLayer: React.FC<NeighborhoodLinksLayerProps> = ({
  target,
  nodes,
  keyPrefix,
}) => {
  if (!target) return null;

  return (
    <g data-testid="neighborhood-links" className="pointer-events-none">
      {nodes
        .filter((n) => n.sub.id !== target.sub.id && typeof n.sub.similarity === "number")
        .map((n) => (
          <line
            key={`${keyPrefix}-knn-link-${n.sub.id}`}
            x1={target.x}
            y1={target.y}
            x2={n.x}
            y2={n.y}
            stroke="var(--color-accent-primary, #38bdf8)"
            strokeOpacity={Math.max(0.28, ((n.sub.similarity ?? 60) / 100) * 0.72)}
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />
        ))}
    </g>
  );
};

interface PeerDistanceBadgeProps {
  sub: SubjectPoint;
  x: number;
  y: number;
  radius: number;
}

/**
 * 3D 星辰旁的紧凑同行距离/相似度徽章
 */
export const PeerDistanceBadge: React.FC<PeerDistanceBadgeProps> = ({
  sub,
  x,
  y,
  radius,
}) => {
  if (typeof sub.similarity !== "number") return null;

  const distLabel =
    typeof sub.peer_distance === "number" ? ` Δ${sub.peer_distance.toFixed(2)}` : "";
  const text = `${sub.similarity}%${distLabel}`;
  const boxWidth = distLabel ? 56 : 30;

  return (
    <g
      data-testid="peer-distance-badge"
      transform={`translate(${x + radius + 5}, ${y - radius - 2})`}
      className="pointer-events-none"
    >
      <rect
        x="0"
        y="-9"
        width={boxWidth}
        height="13"
        rx="4"
        fill="#090d16"
        fillOpacity="0.9"
        stroke="var(--color-accent-primary, #38bdf8)"
        strokeOpacity="0.65"
        strokeWidth="0.7"
      />
      <text
        x={boxWidth / 2}
        y="0"
        textAnchor="middle"
        fill="#e0f2fe"
        fontSize="7"
        fontFamily="monospace"
        fontWeight="bold"
      >
        {text}
      </text>
    </g>
  );
};
