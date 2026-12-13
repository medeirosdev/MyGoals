import {
  BookOpen,
  Compass,
  Flag,
  Gauge,
  GitFork,
  ListChecks,
  Mountain,
  Repeat,
  StickyNote,
  TriangleExclamationPoint,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { AreaId, EdgeKind, GoalData, Horizon, NodeKind, Status } from "./types";

export interface KindMeta {
  label: string;
  icon: LucideIcon;
  hint: string;
}

export const KINDS: Record<NodeKind, KindMeta> = {
  vision: { label: "Visão", icon: Compass, hint: "Onde você quer chegar" },
  goal: { label: "Meta", icon: Mountain, hint: "Um resultado concreto" },
  milestone: { label: "Marco", icon: Flag, hint: "Um ponto de checagem no caminho" },
  action: { label: "Ação", icon: Zap, hint: "Algo que se faz uma vez" },
  habit: { label: "Hábito", icon: Repeat, hint: "Algo que se repete" },
  decision: { label: "Decisão", icon: GitFork, hint: "Uma bifurcação: caminhos possíveis" },
  list: { label: "Lista", icon: ListChecks, hint: "Vários itens pequenos, cada um marcável" },
  metric: { label: "Indicador", icon: Gauge, hint: "Um número rumo a um alvo (ex.: R$ guardados, livros lidos)" },
  note: { label: "Nota", icon: StickyNote, hint: "Ideia, reflexão ou lembrete solto" },
  resource: { label: "Recurso", icon: BookOpen, hint: "Curso, livro, link ou pessoa que ajuda" },
  obstacle: { label: "Obstáculo", icon: TriangleExclamationPoint, hint: "O que pode atrapalhar, e o plano B" },
};

/** Tipos informativos: não têm status e não entram na média de progresso. */
export const INFO_KINDS: ReadonlySet<NodeKind> = new Set<NodeKind>(["note", "resource", "obstacle"]);

export const KIND_ORDER: NodeKind[] = [
  "vision",
  "goal",
  "milestone",
  "action",
  "habit",
  "decision",
  "list",
  "metric",
  "note",
  "resource",
  "obstacle",
];

export const HORIZONS: Record<Horizon, { label: string; short: string; hint: string }> = {
  long: { label: "Meta grande", short: "Grande", hint: "3 a 10 anos" },
  mid: { label: "Meta média", short: "Média", hint: "cerca de 1 ano" },
  short: { label: "Meta pequena", short: "Pequena", hint: "mês ou trimestre" },
};

export const HORIZON_ORDER: Horizon[] = ["long", "mid", "short"];

/** Cores suaves: o único acento forte da interface continua sendo o lavanda. */
export const AREAS: Record<AreaId, { label: string; color: string }> = {
  career: { label: "Carreira", color: "#6fa3d6" },
  finance: { label: "Finanças", color: "#5fb38a" },
  health: { label: "Saúde", color: "#d97c7c" },
  relations: { label: "Relações", color: "#cf8bb9" },
  learning: { label: "Aprendizado", color: "#cfae62" },
  purpose: { label: "Propósito", color: "#a08ad8" },
  leisure: { label: "Lazer", color: "#5fb9b9" },
  general: { label: "Geral", color: "#8a8f98" },
};

export const AREA_ORDER: AreaId[] = [
  "career",
  "finance",
  "health",
  "relations",
  "learning",
  "purpose",
  "leisure",
  "general",
];

export const STATUSES: Record<Status, { label: string }> = {
  todo: { label: "A fazer" },
  doing: { label: "Fazendo" },
  done: { label: "Concluído" },
  paused: { label: "Pausado" },
};

export const STATUS_ORDER: Status[] = ["todo", "doing", "done", "paused"];

export const EDGE_KINDS: Record<EdgeKind, { label: string; hint: string }> = {
  contributes: { label: "Precisa de", hint: "O progresso do item da direita soma neste" },
  precedes: { label: "Precisa antes", hint: "Este só começa depois que o outro estiver concluído" },
  alternative: { label: "Alternativa a", hint: "Caminho alternativo (plano B)" },
};

/** Cores das tags: escolhidas para ler bem sobre o fundo escuro. */
export const TAG_COLORS = [
  "#e5484d", // vermelho
  "#f76b15", // laranja
  "#ffb224", // âmbar
  "#30a46c", // verde
  "#12a594", // turquesa
  "#05a2c2", // ciano
  "#3e63dd", // azul
  "#8e4ec6", // violeta
  "#d6409f", // rosa
  "#8b8d98", // cinza
];

export const MAX_TAGS = 3;

export const EDGE_ORDER: EdgeKind[] = ["contributes", "precedes", "alternative"];

export function kindLabel(d: Pick<GoalData, "kind" | "horizon">): string {
  return d.kind === "goal" ? HORIZONS[d.horizon].label : KINDS[d.kind].label;
}

export function defaultData(kind: NodeKind, horizon: Horizon = "mid"): GoalData {
  const titles: Record<NodeKind, string> = {
    vision: "Minha visão",
    goal: "Nova meta",
    milestone: "Novo marco",
    action: "Nova ação",
    habit: "Novo hábito",
    decision: "Qual caminho seguir?",
    list: "Nova lista",
    metric: "Novo indicador",
    note: "Nova nota",
    resource: "Novo recurso",
    obstacle: "Possível obstáculo",
  };
  return {
    title: titles[kind],
    kind,
    horizon,
    area: kind === "vision" ? "purpose" : "general",
    status: "todo",
    description: "",
    why: "",
    metric: "",
    deadline: "",
    ...(kind === "list" ? { items: [] } : {}),
  };
}
