import {
  Background,
  BackgroundVariant,
  ConnectionLineType,
  Controls,
  MiniMap,
  ReactFlow,
  type NodeTypes,
  type EdgeTypes,
} from "@xyflow/react";
import { LayoutGrid, Maximize } from "lucide-react";
import { useEffect, useRef } from "react";
import { AREAS, HORIZONS, KINDS } from "../constants";
import { useCanvasActions } from "../hooks";
import { useActiveBoard, useStore } from "../store";
import type { GoalEdge, GoalNode as GoalNodeType, Horizon, NodeKind } from "../types";
import { GoalNode } from "./GoalNode";
import { EdgeMarkers, LinkEdge } from "./LinkEdge";
import { Onboarding } from "./Onboarding";

const nodeTypes: NodeTypes = { goal: GoalNode as NodeTypes[string] };
const edgeTypes: EdgeTypes = { link: LinkEdge as EdgeTypes[string] };

interface PaletteItem {
  kind: NodeKind;
  horizon?: Horizon;
  label: string;
  key: string;
  tag?: string;
}

export const PALETTE: PaletteItem[] = [
  { kind: "vision", label: "Visão", key: "V" },
  { kind: "goal", horizon: "long", label: "Meta", tag: "G", key: "1" },
  { kind: "goal", horizon: "mid", label: "Meta", tag: "M", key: "2" },
  { kind: "goal", horizon: "short", label: "Meta", tag: "P", key: "3" },
  { kind: "milestone", label: "Marco", key: "K" },
  { kind: "action", label: "Ação", key: "A" },
  { kind: "habit", label: "Hábito", key: "H" },
  { kind: "decision", label: "Decisão", key: "D" },
];

export function Canvas() {
  const board = useActiveBoard();
  const onNodesChange = useStore((s) => s.onNodesChange);
  const onEdgesChange = useStore((s) => s.onEdgesChange);
  const connect = useStore((s) => s.connect);
  const snapshot = useStore((s) => s.snapshot);
  const setViewport = useStore((s) => s.setViewport);
  const addNode = useStore((s) => s.addNode);
  const { addAtCenter, organize, fit, rf } = useCanvasActions();

  // Ao trocar de mapa: restaura a câmera salva ou enquadra tudo.
  const lastBoard = useRef<string | null>(null);
  useEffect(() => {
    if (lastBoard.current === board.id) return;
    lastBoard.current = board.id;
    requestAnimationFrame(() => {
      if (board.viewport) rf.setViewport(board.viewport);
      else if (board.nodes.length) rf.fitView({ padding: 0.2, maxZoom: 1.1 });
      else rf.setViewport({ x: 0, y: 0, zoom: 1 });
    });
  }, [board.id, board.viewport, board.nodes.length, rf]);

  const onDoubleClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (!target.classList.contains("react-flow__pane")) return;
    const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
    addNode({ kind: "goal", horizon: "short", position: { x: p.x - 114, y: p.y - 36 } });
  };

  return (
    <div className="canvas" onDoubleClick={onDoubleClick}>
      <EdgeMarkers />
        <ReactFlow<GoalNodeType, GoalEdge>
          nodes={board.nodes}
          edges={board.edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={(c) => connect(c)}
          onNodeDragStart={() => snapshot()}
          onSelectionDragStart={() => snapshot()}
          onMoveEnd={(_, v) => setViewport(v)}
          defaultEdgeOptions={{ type: "link" }}
          connectionLineType={ConnectionLineType.Bezier}
          deleteKeyCode={["Backspace", "Delete"]}
          multiSelectionKeyCode={["Shift", "Meta", "Control"]}
          zoomOnDoubleClick={false}
          minZoom={0.15}
          maxZoom={2.5}
          forceColorMode="dark"
        >
          <Background variant={BackgroundVariant.Dots} gap={22} size={1.2} />
          <Controls position="bottom-right" showInteractive={false} />
          <MiniMap
            position="top-right"
            pannable
            zoomable
            nodeBorderRadius={6}
            nodeColor={(n) => AREAS[(n as GoalNodeType).data.area]?.color ?? "#34343a"}
            style={{ width: 168, height: 108 }}
          />
        </ReactFlow>

      {board.nodes.length === 0 && <Onboarding key={board.id} />}

      <div className="hint-bar">
        <span>
          <span className="kbd">Duplo clique</span> nova meta
        </span>
        <span>
          <span className="kbd">Tab</span> quebrar em partes
        </span>
        <span>
          <span className="kbd">Ctrl Z</span> desfazer
        </span>
      </div>

      <div className="palette">
        {PALETTE.map((item) => {
          const Icon = KINDS[item.kind].icon;
          const title = item.horizon
            ? `${HORIZONS[item.horizon].label} (${HORIZONS[item.horizon].hint}) · tecla ${item.key}`
            : `${KINDS[item.kind].label}: ${KINDS[item.kind].hint} · tecla ${item.key}`;
          return (
            <button
              key={`${item.kind}-${item.horizon ?? ""}`}
              className="palette-btn"
              title={title}
              onClick={() => addAtCenter(item.kind, item.horizon)}
            >
              <Icon />
              <span className="lbl">{item.label}</span>
              {item.tag && <span className="h-tag">{item.tag}</span>}
            </button>
          );
        })}
        <span className="sep" />
        <button className="palette-btn" title="Organizar automaticamente · tecla L" onClick={organize}>
          <LayoutGrid />
          <span className="lbl">Organizar</span>
        </button>
        <button className="palette-btn" title="Enquadrar tudo · tecla F" onClick={fit}>
          <Maximize />
        </button>
      </div>
    </div>
  );
}
