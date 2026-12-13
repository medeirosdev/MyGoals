import dagre from "@dagrejs/dagre";
import { INFO_KINDS } from "./constants";
import type { GoalEdge, GoalNode } from "./types";

export const NODE_WIDTH = 248;
export const VISION_WIDTH = 288;

export interface Derived {
  /** 0..1 */
  progress: Map<string, number>;
  /** nós cujo progresso é calculado (partes, itens de lista ou indicador): mostram barra */
  rolled: Set<string>;
  /** ids de nós que esperam um pré-requisito ainda não concluído */
  blocked: Set<string>;
}

/**
 * Progresso sobe pelas ligações "contribui para": uma meta vale a média das partes
 * que contribuem para ela. Concluir manualmente sempre vale 100%.
 * Sem partes: a lista vale itens marcados / total e o indicador vale atual / alvo.
 * Notas, recursos e obstáculos são informativos e ficam fora da média.
 */
export function derive(nodes: GoalNode[], edges: GoalEdge[]): Derived {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const contributors = new Map<string, string[]>();
  const prereqs = new Map<string, string[]>();
  for (const e of edges) {
    const kind = e.data?.kind ?? "contributes";
    if (!byId.has(e.source) || !byId.has(e.target)) continue;
    const map = kind === "contributes" ? contributors : kind === "precedes" ? prereqs : null;
    if (!map) continue;
    const list = map.get(e.target) ?? [];
    list.push(e.source);
    map.set(e.target, list);
  }

  const progress = new Map<string, number>();
  const rolled = new Set<string>();
  const visiting = new Set<string>();

  const calc = (id: string): number => {
    const cached = progress.get(id);
    if (cached !== undefined) return cached;
    const node = byId.get(id);
    if (!node) return 0;
    if (visiting.has(id)) return node.data.status === "done" ? 1 : 0; // ciclo
    visiting.add(id);
    let value: number;
    const d = node.data;
    const parts = (contributors.get(id) ?? []).filter((p) => !INFO_KINDS.has(byId.get(p)!.data.kind));
    const items = d.kind === "list" ? (d.items ?? []) : [];
    const hasTarget = d.kind === "metric" && (d.target ?? 0) > 0;
    if (d.status === "done") {
      value = 1;
    } else if (parts.length > 0) {
      value = parts.reduce((sum, p) => sum + calc(p), 0) / parts.length;
    } else if (items.length > 0) {
      value = items.filter((i) => i.done).length / items.length;
    } else if (hasTarget) {
      value = Math.max(0, Math.min(1, (d.current ?? 0) / d.target!));
    } else {
      value = 0;
    }
    if (parts.length > 0 || items.length > 0 || hasTarget) rolled.add(id);
    visiting.delete(id);
    progress.set(id, value);
    return value;
  };

  nodes.forEach((n) => calc(n.id));

  const blocked = new Set<string>();
  for (const [target, sources] of prereqs) {
    const node = byId.get(target);
    if (!node || node.data.status === "done") continue;
    if (sources.some((s) => (progress.get(s) ?? 0) < 1)) blocked.add(target);
  }

  return { progress, rolled, blocked };
}

/**
 * Organiza o mapa do destino (visão, à esquerda) para o presente (ações, à direita).
 * As alternativas não influenciam a hierarquia, só ficam próximas.
 */
export function autoLayout(nodes: GoalNode[], edges: GoalEdge[]): GoalNode[] {
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: "RL", nodesep: 36, ranksep: 110, marginx: 40, marginy: 40 });
  g.setDefaultEdgeLabel(() => ({}));

  for (const n of nodes) {
    const width = n.measured?.width ?? (n.data.kind === "vision" ? VISION_WIDTH : NODE_WIDTH);
    const height = n.measured?.height ?? 96;
    g.setNode(n.id, { width, height });
  }
  for (const e of edges) {
    if (e.data?.kind === "alternative") continue;
    if (g.hasNode(e.source) && g.hasNode(e.target)) g.setEdge(e.source, e.target);
  }

  dagre.layout(g);

  return nodes.map((n) => {
    const p = g.node(n.id);
    if (!p) return n;
    return { ...n, position: { x: p.x - p.width / 2, y: p.y - p.height / 2 } };
  });
}

export const sizeOf = (n: GoalNode) => ({
  w: n.measured?.width ?? (n.data.kind === "vision" ? VISION_WIDTH : NODE_WIDTH),
  h: n.measured?.height ?? 116,
});

/**
 * Empurra nós novos para baixo até não sobreporem nenhum outro.
 * Mantém intacta a arrumação que a pessoa fez à mão.
 */
export function avoidOverlaps(fresh: GoalNode[], existing: GoalNode[], gap = 18): GoalNode[] {
  const placed = existing.map((n) => ({ ...n.position, ...sizeOf(n) }));
  return fresh.map((n) => {
    const { w, h } = sizeOf(n);
    const pos = { ...n.position };
    const hits = () =>
      placed.some(
        (r) => pos.x < r.x + r.w + gap && pos.x + w + gap > r.x && pos.y < r.y + r.h + gap && pos.y + h + gap > r.y,
      );
    let guard = 0;
    while (hits() && guard++ < 200) pos.y += 24;
    placed.push({ ...pos, w, h });
    return { ...n, position: pos };
  });
}

/** Espelha o mapa na horizontal (usado ao migrar mapas antigos, que tinham a visão à direita). */
export function mirrorX(nodes: GoalNode[]): GoalNode[] {
  return nodes.map((n) => ({ ...n, position: { x: -(n.position.x + sizeOf(n).w), y: n.position.y } }));
}
