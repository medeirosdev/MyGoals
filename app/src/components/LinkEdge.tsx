import { BaseEdge, EdgeLabelRenderer, getBezierPath, type EdgeProps } from "@xyflow/react";
import { memo } from "react";
import type { GoalEdge } from "../types";

const STYLE = {
  contributes: { dash: undefined, color: "#4a4c54", width: 1.5 },
  precedes: { dash: "6 5", color: "#5a5d66", width: 1.5 },
  alternative: { dash: "1.5 5", color: "#6a6d76", width: 1.75 },
} as const;

function LinkEdgeView(props: EdgeProps<GoalEdge>) {
  const { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, selected } = props;
  const kind = data?.kind ?? "contributes";
  const s = STYLE[kind];
  const [path, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    curvature: 0.35,
  });
  const color = selected ? "var(--primary-hover)" : s.color;
  // Nos dados, source "contribui para" target. Na tela, a seta lê ao contrário:
  // target "precisa de" source, então a ponta fica no lado do source.
  const marker = kind === "alternative" ? undefined : `url(#mg-arrow${selected ? "-sel" : ""})`;

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerStart={marker}
        interactionWidth={18}
        style={{
          stroke: color,
          strokeWidth: selected ? s.width + 0.5 : s.width,
          strokeDasharray: s.dash,
          strokeLinecap: "round",
        }}
      />
      {data?.label && (
        <EdgeLabelRenderer>
          <div
            className={`edge-label nodrag nopan ${selected ? "selected" : ""}`}
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          >
            {data.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const LinkEdge = memo(LinkEdgeView);

/** Pontas de seta compartilhadas por todas as ligações. */
export function EdgeMarkers() {
  return (
    <svg style={{ position: "absolute", width: 0, height: 0 }} aria-hidden>
      <defs>
        {[
          ["mg-arrow", "#5a5d66"],
          ["mg-arrow-sel", "#828fff"],
        ].map(([id, fill]) => (
          <marker
            key={id}
            id={id}
            viewBox="0 0 10 10"
            refX="8.5"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M 0 0.5 L 9 5 L 0 9.5 z" fill={fill} />
          </marker>
        ))}
      </defs>
    </svg>
  );
}
