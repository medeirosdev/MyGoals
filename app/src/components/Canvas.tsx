import {
  Background,
  BackgroundVariant,
  ConnectionLineType,
  Controls,
  MiniMap,
  ReactFlow,
  SelectionMode,
  type NodeTypes,
  type EdgeTypes,
} from "@xyflow/react";
import { ChevronDown, Keyboard, LayoutGrid, Maximize } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
  /** fica no menu "Mais" */
  more?: boolean;
}

export const PALETTE: PaletteItem[] = [
  { kind: "vision", label: "Visão", key: "V" },
  { kind: "goal", horizon: "long", label: "Meta", tag: "G", key: "1" },
  { kind: "goal", horizon: "mid", label: "Meta", tag: "M", key: "2" },
  { kind: "goal", horizon: "short", label: "Meta", tag: "P", key: "3" },
  { kind: "action", label: "Ação", key: "A" },
  { kind: "habit", label: "Hábito", key: "H" },
  { kind: "list", label: "Lista", key: "T" },
  { kind: "milestone", label: "Marco", key: "K", more: true },
  { kind: "decision", label: "Decisão", key: "D", more: true },
  { kind: "metric", label: "Indicador", key: "I", more: true },
  { kind: "note", label: "Nota", key: "N", more: true },
  { kind: "resource", label: "Recurso", key: "R", more: true },
  { kind: "obstacle", label: "Obstáculo", key: "O", more: true },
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
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moreOpen) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !moreRef.current?.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", close);
    };
  }, [moreOpen]);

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
    <div className="canvas" onDoubleClick={onDoubleClick} onContextMenu={(e) => e.preventDefault()}>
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
          // Arrastar no fundo seleciona vários; a tela se move com o botão do meio, o direito ou Espaço.
          selectionOnDrag
          panOnDrag={[1, 2]}
          selectionMode={SelectionMode.Partial}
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

      <ShortcutsHelp />

      <div className="palette">
        {PALETTE.filter((p) => !p.more).map((item) => {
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
        <div className="more-wrap" ref={moreRef}>
          <button
            className={`palette-btn ${moreOpen ? "on" : ""}`}
            title="Mais tipos: marco, decisão, indicador, nota, recurso, obstáculo"
            onClick={() => setMoreOpen((o) => !o)}
          >
            <span className="lbl">Mais</span>
            <ChevronDown />
          </button>
          {moreOpen && (
            <div className="more-menu">
              {PALETTE.filter((p) => p.more).map((item) => {
                const Icon = KINDS[item.kind].icon;
                return (
                  <button
                    key={item.kind}
                    className="more-item"
                    onClick={() => {
                      addAtCenter(item.kind, item.horizon);
                      setMoreOpen(false);
                    }}
                  >
                    <Icon />
                    <span className="more-text">
                      <span className="t">{item.label}</span>
                      <span className="h">{KINDS[item.kind].hint}</span>
                    </span>
                    <span className="kbd">{item.key}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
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

const SHORTCUTS: [string, string][] = [
  ["Arrastar no fundo", "Selecionar vários cards"],
  ["Ctrl / Shift + clique", "Adicionar ou tirar da seleção"],
  ["Espaço + arrastar", "Mover a tela (ou botão do meio / direito)"],
  ["Roda do mouse", "Zoom"],
  ["Duplo clique no fundo", "Nova meta pequena"],
  ["Tab", "Quebrar o card selecionado em partes"],
  ["V  1  2  3  A  H  T", "Visão, Meta G/M/P, Ação, Hábito, Lista"],
  ["K  D  I  N  R  O", "Marco, Decisão, Indicador, Nota, Recurso, Obstáculo"],
  ["L  /  F", "Organizar  /  Enquadrar tudo"],
  ["Ctrl A  /  Ctrl D", "Selecionar tudo  /  Duplicar seleção"],
  ["Delete", "Excluir seleção"],
  ["Ctrl Z  /  Ctrl Shift Z", "Desfazer  /  Refazer"],
  ["Ctrl J", "Abrir o assistente"],
];

function ShortcutsHelp() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div className="help" ref={ref}>
      {open && (
        <div className="help-panel">
          <span className="eyebrow">Atalhos</span>
          {SHORTCUTS.map(([k, v]) => (
            <div className="help-row" key={k}>
              <span className="kbd">{k}</span>
              <span>{v}</span>
            </div>
          ))}
        </div>
      )}
      <button className={`btn btn-sm ${open ? "btn-ghost active" : "btn-ghost"}`} onClick={() => setOpen((o) => !o)}>
        <Keyboard /> <span className="help-lbl">Atalhos</span>
      </button>
    </div>
  );
}
