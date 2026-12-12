import type { Edge, Node, Viewport } from "@xyflow/react";

export type NodeKind = "vision" | "goal" | "milestone" | "action" | "habit" | "decision";
export type Horizon = "long" | "mid" | "short";
export type Status = "todo" | "doing" | "done" | "paused";
export type AreaId =
  | "career"
  | "finance"
  | "health"
  | "relations"
  | "learning"
  | "purpose"
  | "leisure"
  | "general";

/** Ligações: a seta sempre aponta para "onde se quer chegar". */
export type EdgeKind = "contributes" | "precedes" | "alternative";

export interface GoalData extends Record<string, unknown> {
  title: string;
  kind: NodeKind;
  horizon: Horizon;
  area: AreaId;
  status: Status;
  description: string;
  why: string;
  metric: string;
  deadline: string; // yyyy-mm-dd ou ""
  /** ids de tags da biblioteca global (no máximo MAX_TAGS) */
  tags?: string[];
}

export interface Tag {
  id: string;
  name: string;
  color: string;
}

export interface LinkData extends Record<string, unknown> {
  kind: EdgeKind;
  label: string;
}

export type GoalNode = Node<GoalData, "goal">;
export type GoalEdge = Edge<LinkData, "link">;

export interface Board {
  id: string;
  name: string;
  nodes: GoalNode[];
  edges: GoalEdge[];
  viewport?: Viewport;
  createdAt: string;
  updatedAt: string;
}

export type AiProvider = "claude" | "agy" | "none";

export interface Settings {
  aiProvider: AiProvider;
  aiModel: string;
}

export interface AppData {
  /** 2 = visão à esquerda (setas "precisa de") */
  version: 1 | 2;
  boards: Board[];
  activeBoardId: string;
  settings: Settings;
  /** biblioteca de tags, compartilhada por todos os mapas */
  tags?: Tag[];
}
