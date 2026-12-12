import { useReactFlow } from "@xyflow/react";
import { useCallback } from "react";
import { create } from "zustand";
import { autoLayout, NODE_WIDTH, sizeOf } from "./graph";
import { useStore } from "./store";
import type { GoalData, GoalEdge, GoalNode, Horizon, NodeKind } from "./types";

/** O que faz sentido "embaixo" de cada tipo, ao quebrar uma meta. */
export function childSpec(d: Pick<GoalData, "kind" | "horizon">): { kind: NodeKind; horizon: Horizon } {
  if (d.kind === "vision") return { kind: "goal", horizon: "long" };
  if (d.kind === "goal" && d.horizon === "long") return { kind: "goal", horizon: "mid" };
  if (d.kind === "goal" && d.horizon === "mid") return { kind: "goal", horizon: "short" };
  if (d.kind === "decision") return { kind: "goal", horizon: "mid" };
  return { kind: "action", horizon: "short" };
}

const activeBoard = () => {
  const s = useStore.getState();
  return s.boards.find((b) => b.id === s.activeBoardId) ?? s.boards[0];
};

export function useCanvasActions() {
  const rf = useReactFlow<GoalNode, GoalEdge>();

  const centerPosition = useCallback(() => {
    const el = document.querySelector(".canvas");
    const r = el?.getBoundingClientRect();
    const p = rf.screenToFlowPosition({
      x: r ? r.left + r.width / 2 : window.innerWidth / 2,
      y: r ? r.top + r.height / 2 : window.innerHeight / 2,
    });
    // pequeno deslocamento para nós criados em sequência não se sobreporem
    const n = activeBoard()?.nodes.length ?? 0;
    return { x: p.x - NODE_WIDTH / 2 + (n % 5) * 22, y: p.y - 40 + (n % 5) * 22 };
  }, [rf]);

  const addAtCenter = useCallback(
    (kind: NodeKind, horizon: Horizon = "mid") => {
      useStore.getState().addNode({ kind, horizon, position: centerPosition() });
    },
    [centerPosition],
  );

  /** Cria um item de que `parentId` precisa, posicionado à direita dele. */
  const addChild = useCallback(
    (parentId: string) => {
      const board = activeBoard();
      const parent = board?.nodes.find((n) => n.id === parentId);
      if (!board || !parent) return;
      const siblings = board.edges.filter((e) => e.target === parentId && e.data?.kind !== "alternative").length;
      const spec = childSpec(parent.data);
      const position = {
        x: parent.position.x + sizeOf(parent).w + 110,
        y: parent.position.y + siblings * 118 - (siblings > 0 ? 40 : 0),
      };
      const id = useStore.getState().addNode({
        ...spec,
        position,
        connectTo: parentId,
        patch: { area: parent.data.area === "purpose" && parent.data.kind === "vision" ? "general" : parent.data.area },
      });

      // Se o item novo nasceu fora da área visível, a câmera vai até ele.
      const created = activeBoard()?.nodes.find((n) => n.id === id);
      const rect = document.querySelector(".canvas")?.getBoundingClientRect();
      if (!created || !rect) return;
      const { w, h } = sizeOf(created);
      const tl = rf.flowToScreenPosition(created.position);
      const br = rf.flowToScreenPosition({ x: created.position.x + w, y: created.position.y + h });
      const visible = tl.x >= rect.left && tl.y >= rect.top && br.x <= rect.right && br.y <= rect.bottom - 70;
      if (!visible) {
        rf.setCenter(created.position.x + w / 2, created.position.y + h / 2, { zoom: rf.getZoom(), duration: 350 });
      }
    },
    [rf],
  );

  const focusNode = useCallback(
    (id: string) => {
      const node = activeBoard()?.nodes.find((n) => n.id === id);
      if (!node) return;
      useStore.getState().select(id);
      const w = node.measured?.width ?? NODE_WIDTH;
      const h = node.measured?.height ?? 90;
      rf.setCenter(node.position.x + w / 2, node.position.y + h / 2, { zoom: Math.max(rf.getZoom(), 0.9), duration: 400 });
    },
    [rf],
  );

  const organize = useCallback(() => {
    const board = activeBoard();
    if (!board || board.nodes.length === 0) return;
    useStore.getState().setPositions(autoLayout(board.nodes, board.edges));
    requestAnimationFrame(() => rf.fitView({ padding: 0.2, duration: 400, maxZoom: 1.1 }));
  }, [rf]);

  const fit = useCallback(() => rf.fitView({ padding: 0.2, duration: 300, maxZoom: 1.1 }), [rf]);

  return { centerPosition, addAtCenter, addChild, focusNode, organize, fit, rf };
}

/* ---------- aviso rápido ---------- */

interface ToastState {
  text: string | null;
  show: (text: string) => void;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const useToast = create<ToastState>((set) => ({
  text: null,
  show: (text) => {
    clearTimeout(toastTimer);
    set({ text });
    toastTimer = setTimeout(() => set({ text: null }), 2600);
  },
}));
