import React from "react";
import type { CanonicalQuadrantCode } from "./avatarTraits";

interface BustLayerPath {
  d: string;
  tone: "surface" | "ink" | "pri" | "sec" | "visor" | "neon";
  strokeWidth?: "bold" | "mid" | "thin";
  dashed?: boolean;
  open?: boolean;
  opacity?: number;
}

interface ArchetypeBustSpec {
  id: CanonicalQuadrantCode;
  silhouetteShapes: BustLayerPath[];
  detailLines: BustLayerPath[];
  accentNodes?: Array<{ cx: number; cy: number; r: number; tone: "pri" | "sec" | "neon" | "ink" }>;
}

const BUST_SPECS: Record<CanonicalQuadrantCode, ArchetypeBustSpec> = {
  "Q1-CAL": {
    id: "Q1-CAL",
    silhouetteShapes: [
      { d: "M -32 -70 C -62 -112, -108 -118, -96 -156 C -76 -136, -54 -126, -24 -92 Z", tone: "pri" },
      { d: "M 32 -70 C 62 -112, 108 -118, 96 -156 C 76 -136, 54 -126, 24 -92 Z", tone: "pri" },
      { d: "M 0 -162 L 16 -108 L 0 -92 L -16 -108 Z", tone: "sec" },
      { d: "M -138 134 L -116 66 L -54 44 L 54 44 L 116 66 L 138 134 Q 0 152 -138 134 Z", tone: "surface" },
      { d: "M -74 52 L -46 86 L 0 96 L 46 86 L 74 52 L 48 38 L -48 38 Z", tone: "pri" },
      { d: "M 0 -98 L 54 -70 L 60 -12 L 40 36 L 0 54 L -40 36 L -60 -12 L -54 -70 Z", tone: "surface" },
      { d: "M -46 -34 L -12 -24 L 0 -30 L 12 -24 L 46 -34 L 40 -14 L 10 -12 L 0 -18 L -10 -12 L -40 -14 Z", tone: "visor" },
    ],
    detailLines: [
      { d: "M 0 -98 L 0 -30 M -12 10 L 0 22 L 12 10", tone: "pri", strokeWidth: "mid" },
      { d: "M -112 88 L -66 74 M 112 88 L 66 74", tone: "ink", strokeWidth: "mid" },
      { d: "M -38 -25 L -16 -20 M 16 -20 L 38 -25", tone: "neon", strokeWidth: "mid" },
    ],
    accentNodes: [
      { cx: 0, cy: -124, r: 5, tone: "neon" },
      { cx: -82, cy: 102, r: 4, tone: "sec" },
      { cx: 82, cy: 102, r: 4, tone: "sec" },
    ],
  },

  "Q2-EVO": {
    id: "Q2-EVO",
    silhouetteShapes: [
      { d: "M -16 -90 C -58 -134, -112 -142, -124 -116 C -94 -114, -64 -98, -36 -66 Z", tone: "pri" },
      { d: "M 16 -90 C 58 -134, 112 -142, 124 -116 C 94 -114, 64 -98, 36 -66 Z", tone: "pri" },
      { d: "M -28 -68 C -72 -96, -118 -88, -112 -64 C -82 -70, -56 -58, -42 -42 Z", tone: "sec" },
      { d: "M 28 -68 C 72 -96, 118 -88, 112 -64 C 82 -70, 56 -58, 42 -42 Z", tone: "sec" },
      { d: "M -134 128 Q -114 62 -46 46 L 46 46 Q 114 62 134 128 Q 0 148 -134 128 Z", tone: "surface" },
      { d: "M -96 74 Q -42 104 0 92 Q 42 104 96 74 Q 46 50 0 56 Q -46 50 -96 74 Z", tone: "pri" },
      { d: "M 0 -94 C 46 -90, 58 -46, 50 4 C 42 36, 18 52, 0 56 C -18 52, -42 36, -50 4 C -58 -46, -46 -90, 0 -94 Z", tone: "surface" },
      { d: "M -42 -30 Q -20 -42 -6 -22 Q -22 -14 -42 -22 Z", tone: "visor" },
      { d: "M 42 -30 Q 20 -42 6 -22 Q 22 -14 42 -22 Z", tone: "visor" },
    ],
    detailLines: [
      { d: "M 0 -86 L 0 -8 L -8 12 L 0 28 L 8 12 L 0 -8", tone: "pri", strokeWidth: "mid" },
      { d: "M -74 106 Q 0 124 74 106", tone: "neon", strokeWidth: "mid" },
    ],
    accentNodes: [
      { cx: 0, cy: -68, r: 6, tone: "neon" },
      { cx: -24, cy: -26, r: 3.5, tone: "neon" },
      { cx: 24, cy: -26, r: 3.5, tone: "neon" },
    ],
  },

  "Q3-SEN": {
    id: "Q3-SEN",
    silhouetteShapes: [
      { d: "M -74 -58 L -74 -116 L -48 -116 L -48 -98 L 48 -98 L 48 -116 L 74 -116 L 74 -58 Z", tone: "pri" },
      { d: "M -34 -98 L -26 -136 L 26 -136 L 34 -98 Z", tone: "sec" },
      { d: "M -144 136 L -132 58 L -68 40 L 68 40 L 132 58 L 144 136 Z", tone: "surface" },
      { d: "M -126 76 L -82 62 L -82 124 L -128 124 Z", tone: "pri" },
      { d: "M 126 76 L 82 62 L 82 124 L 128 124 Z", tone: "pri" },
      { d: "M -56 -84 L 56 -84 L 66 -46 L 60 22 L 36 52 L -36 52 L -60 22 L -66 -46 Z", tone: "surface" },
      { d: "M -52 -36 L 52 -36 L 46 -12 L -46 -12 Z", tone: "visor" },
    ],
    detailLines: [
      { d: "M -12 -64 L 12 -64 L 8 34 L -8 34 Z", tone: "ink", strokeWidth: "mid" },
      { d: "M -42 -24 L 42 -24", tone: "neon", strokeWidth: "bold" },
      { d: "M -54 78 L 54 78", tone: "ink", strokeWidth: "mid" },
    ],
    accentNodes: [
      { cx: 0, cy: -116, r: 5, tone: "neon" },
      { cx: -104, cy: 94, r: 4, tone: "ink" },
      { cx: 104, cy: 94, r: 4, tone: "ink" },
    ],
  },

  "Q4-PIO": {
    id: "Q4-PIO",
    silhouetteShapes: [
      { d: "M -28 -74 L -86 -144 L -56 -116 L -114 -128 L -46 -56 Z", tone: "pri" },
      { d: "M 28 -74 L 86 -144 L 56 -116 L 114 -128 L 46 -56 Z", tone: "pri" },
      { d: "M 0 -164 L 14 -92 L 0 -76 L -14 -92 Z", tone: "sec" },
      { d: "M -146 118 L -114 34 L -48 48 L 48 48 L 114 34 L 146 118 L 92 138 L -92 138 Z", tone: "surface" },
      { d: "M -134 94 L -108 50 L -72 86 Z", tone: "sec" },
      { d: "M 134 94 L 108 50 L 72 86 Z", tone: "sec" },
      { d: "M 0 -94 L 58 -58 L 48 14 L 0 58 L -48 14 L -58 -58 Z", tone: "surface" },
      { d: "M -46 -38 L -10 -18 L -16 -8 L -44 -20 Z", tone: "visor" },
      { d: "M 46 -38 L 10 -18 L 16 -8 L 44 -20 Z", tone: "visor" },
    ],
    detailLines: [
      { d: "M -42 -28 L -16 -14 M 42 -28 L 16 -14", tone: "neon", strokeWidth: "mid" },
      { d: "M -28 16 L 0 38 L 28 16", tone: "pri", strokeWidth: "mid" },
    ],
    accentNodes: [
      { cx: 0, cy: -116, r: 4.5, tone: "neon" },
    ],
  },

  "Q5-RET": {
    id: "Q5-RET",
    silhouetteShapes: [
      { d: "M -24 -76 C -34 -116, -66 -136, -86 -160 M -52 -118 L -40 -146 M -68 -134 L -94 -128", tone: "pri", strokeWidth: "bold", open: true },
      { d: "M 24 -76 C 34 -116, 66 -136, 86 -160 M 52 -118 L 40 -146 M 68 -134 L 94 -128", tone: "pri", strokeWidth: "bold", open: true },
      { d: "M -132 136 C -122 70, -76 42, 0 42 C 76 42, 122 70, 132 136 Q 0 148 -132 136 Z", tone: "surface" },
      { d: "M 0 -106 C 58 -102, 74 -44, 68 28 L 42 60 L -42 60 L -68 28 C -74 -44, -58 -102, 0 -106 Z", tone: "sec" },
      { d: "M 0 -78 C 36 -76, 44 -34, 38 14 C 32 38, 16 50, 0 52 C -16 50, -32 38, -38 14 C -44 -34, -36 -76, 0 -78 Z", tone: "surface" },
      { d: "M -32 -28 L 32 -28 L 28 -18 L -28 -18 Z", tone: "visor" },
    ],
    detailLines: [
      { d: "M -26 -23 L 26 -23", tone: "neon", strokeWidth: "mid" },
      { d: "M -58 64 L -48 134 M 58 64 L 48 134", tone: "ink", strokeWidth: "mid" },
      { d: "M 0 -76 L 0 -46", tone: "pri", strokeWidth: "thin" },
    ],
    accentNodes: [
      { cx: 0, cy: -56, r: 4.5, tone: "neon" },
      { cx: -86, cy: -160, r: 4, tone: "neon" },
      { cx: 86, cy: -160, r: 4, tone: "neon" },
    ],
  },

  "Q6-GAM": {
    id: "Q6-GAM",
    silhouetteShapes: [
      { d: "M -52 -66 L -74 -132 L -20 -94 Z", tone: "pri" },
      { d: "M 52 -66 L 74 -132 L 20 -94 Z", tone: "pri" },
      { d: "M -24 -94 L 0 -142 L 24 -94 L 0 -78 Z", tone: "sec" },
      { d: "M -140 132 L -126 52 L -60 44 L 60 44 L 130 60 L 140 132 Z", tone: "surface" },
      { d: "M -130 68 L -150 42 L -102 50 Z", tone: "sec" },
      { d: "M 122 72 L 148 56 L 106 54 Z", tone: "pri" },
      { d: "M 0 -88 L 56 -64 L 62 -10 L 42 42 L 18 54 L 0 46 L -18 54 L -42 42 L -62 -10 L -56 -64 Z", tone: "surface" },
      { d: "M -46 -34 L -12 -22 L -18 -10 L -42 -16 Z", tone: "visor" },
      { d: "M 46 -34 L 12 -22 L 18 -10 L 42 -16 Z", tone: "visor" },
    ],
    detailLines: [
      { d: "M -36 -54 L -8 24", tone: "sec", strokeWidth: "bold" },
      { d: "M -28 24 L -20 42 L -12 24 M 12 24 L 20 42 L 28 24", tone: "ink", strokeWidth: "mid" },
      { d: "M -40 -23 L -18 -17 M 18 -17 L 40 -23", tone: "neon", strokeWidth: "mid" },
    ],
    accentNodes: [
      { cx: 0, cy: -112, r: 4.5, tone: "neon" },
    ],
  },

  "Q7-ARB": {
    id: "Q7-ARB",
    silhouetteShapes: [
      { d: "M 0 -158 L 36 -116 L 18 -86 L -18 -86 L -36 -116 Z", tone: "pri" },
      { d: "M -44 -70 L -116 -96 L -104 -56 L -50 -48 Z", tone: "sec" },
      { d: "M 44 -70 L 116 -96 L 104 -56 L 50 -48 Z", tone: "sec" },
      { d: "M -134 134 L -104 62 L -56 36 L 0 58 L 56 36 L 104 62 L 134 134 Z", tone: "surface" },
      { d: "M -62 38 L -34 86 L 0 74 L 34 86 L 62 38 L 42 28 L -42 28 Z", tone: "pri" },
      { d: "M 0 -92 L 48 -68 L 50 -10 L 32 38 L 0 54 L -32 38 L -50 -10 L -48 -68 Z", tone: "surface" },
      { d: "M -42 -30 L 42 -30 L 38 -16 L -38 -16 Z", tone: "visor" },
    ],
    detailLines: [
      { d: "M -86 -54 L -86 -8 M 86 -54 L 86 -8", tone: "pri", strokeWidth: "mid" },
      { d: "M -32 -23 L 32 -23", tone: "neon", strokeWidth: "mid" },
      { d: "M 0 -86 L 0 46", tone: "ink", strokeWidth: "thin" },
    ],
    accentNodes: [
      { cx: -86, cy: -4, r: 7, tone: "pri" },
      { cx: 86, cy: -4, r: 7, tone: "pri" },
      { cx: 0, cy: -124, r: 5, tone: "neon" },
    ],
  },

  "Q8-DRI": {
    id: "Q8-DRI",
    silhouetteShapes: [
      { d: "M -62 -104 A 66 54 0 1 1 62 -104 A 52 40 0 1 0 -62 -104 Z", tone: "pri" },
      { d: "M -52 -42 C -92 -66, -124 -44, -108 -14 C -86 -26, -64 -20, -48 -8 Z", tone: "sec" },
      { d: "M 52 -42 C 92 -66, 124 -44, 108 -14 C 86 -26, 64 -20, 48 -8 Z", tone: "sec" },
      { d: "M -144 126 C -114 68, -68 44, 0 44 C 68 44, 114 68, 144 126 C 92 106, 46 144, 0 138 C -46 144, -92 106, -144 126 Z", tone: "surface" },
      { d: "M 0 -86 C 44 -84, 54 -38, 46 10 C 38 40, 18 54, 0 56 C -18 54, -38 40, -46 10 C -54 -38, -44 -84, 0 -86 Z", tone: "surface" },
      { d: "M -24 -36 L -12 -26 L -24 -16 L -36 -26 Z", tone: "visor" },
      { d: "M 24 -36 L 36 -26 L 24 -16 L 12 -26 Z", tone: "visor" },
    ],
    detailLines: [
      { d: "M -98 102 Q 0 66 98 102", tone: "neon", strokeWidth: "mid", dashed: true },
      { d: "M 0 -144 L 8 -132 L 0 -120 L -8 -132 Z", tone: "neon", strokeWidth: "mid" },
    ],
    accentNodes: [
      { cx: -24, cy: -26, r: 3.5, tone: "neon" },
      { cx: 24, cy: -26, r: 3.5, tone: "neon" },
      { cx: -92, cy: 78, r: 4.5, tone: "pri" },
      { cx: 92, cy: 78, r: 4.5, tone: "pri" },
    ],
  },
};

function resolveToneColor(tone: BustLayerPath["tone"]): string {
  switch (tone) {
    case "surface":
      return "var(--paper-bg)";
    case "ink":
      return "var(--ink)";
    case "pri":
      return "var(--arch-pri)";
    case "sec":
      return "var(--arch-sec)";
    case "visor":
      return "var(--arch-visor)";
    case "neon":
      return "var(--neon-accent)";
  }
}

function resolveStrokeWidth(w?: BustLayerPath["strokeWidth"]): string {
  if (w === "thin") return "var(--stroke-thin)";
  if (w === "mid") return "var(--stroke-mid)";
  return "var(--stroke-bold)";
}

export interface ArchetypeBustProps {
  quadrantCode: CanonicalQuadrantCode;
  cx: number;
  cy: number;
  locked?: boolean;
  scale?: number;
}

export const ArchetypeBust: React.FC<ArchetypeBustProps> = ({
  quadrantCode,
  cx,
  cy,
  locked = false,
  scale = 1,
}) => {
  const spec = BUST_SPECS[quadrantCode] || BUST_SPECS["Q1-CAL"];
  const transform =
    scale === 1
      ? `translate(${cx}, ${cy})`
      : `translate(${cx}, ${cy}) scale(${scale})`;

  if (locked) {
    return (
      <g
        data-archetype-bust={spec.id}
        data-bust-locked="true"
        transform={transform}
        opacity="0.58"
      >
        {spec.silhouetteShapes.map((shape, idx) => (
          <path
            key={`locked-shape-${idx}`}
            d={shape.d}
            fill="none"
            stroke="var(--muted-ink)"
            strokeWidth="2"
            strokeDasharray="6 5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        {spec.detailLines.map((line, idx) => (
          <path
            key={`locked-line-${idx}`}
            d={line.d}
            fill="none"
            stroke="var(--muted-ink)"
            strokeWidth="1.2"
            strokeDasharray="4 4"
            strokeLinecap="round"
            opacity="0.65"
          />
        ))}
      </g>
    );
  }

  return (
    <g
      data-archetype-bust={spec.id}
      data-bust-locked="false"
      transform={transform}
    >
      {spec.silhouetteShapes.map((shape, idx) => (
        <path
          key={`bust-shape-${idx}`}
          d={shape.d}
          fill={shape.open ? "none" : resolveToneColor(shape.tone)}
          stroke={shape.open ? resolveToneColor(shape.tone) : "var(--bust-stroke)"}
          strokeWidth={resolveStrokeWidth(shape.strokeWidth)}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={shape.opacity ?? 1}
        />
      ))}
      {spec.detailLines.map((line, idx) => (
        <path
          key={`bust-line-${idx}`}
          d={line.d}
          fill="none"
          stroke={resolveToneColor(line.tone)}
          strokeWidth={resolveStrokeWidth(line.strokeWidth)}
          strokeDasharray={line.dashed ? "6 4" : undefined}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={line.opacity ?? 1}
        />
      ))}
      {spec.accentNodes?.map((node, idx) => (
        <circle
          key={`bust-node-${idx}`}
          cx={node.cx}
          cy={node.cy}
          r={node.r}
          fill={resolveToneColor(node.tone)}
          stroke="var(--bust-stroke)"
          strokeWidth="1.5"
        />
      ))}
    </g>
  );
};
