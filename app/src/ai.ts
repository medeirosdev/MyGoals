import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import { AREAS, EDGE_KINDS, HORIZONS, KINDS, STATUSES, kindLabel } from "./constants";
import { isTauri } from "./persist";
import type { AiProvider, AreaId, Board, EdgeKind, GoalData, Horizon, NodeKind, Tag } from "./types";

export type AiMode = "plan" | "reflect" | "critique";

export const AI_MODES: Record<AiMode, { label: string; hint: string; placeholder: string; starter: string }> = {
  plan: {
    label: "Planejamento",
    hint: "Quebra metas em metas médias, pequenas e ações concretas.",
    placeholder: "Ex.: quebre esta meta em etapas para os próximos 12 meses",
    starter: "Quebre o foco em metas menores e ações concretas, conectadas ao mapa.",
  },
  reflect: {
    label: "Reflexão",
    hint: "Pergunta \"por quê?\" várias vezes até chegar no que realmente importa.",
    placeholder: "Responda com sinceridade, sem pressa…",
    starter: "Quero refletir sobre isso. Me faça a primeira pergunta.",
  },
  critique: {
    label: "Crítica",
    hint: "Revisão honesta: metas vagas, prazos irreais, lacunas e conflitos.",
    placeholder: "Ex.: seja duro com o meu plano de carreira",
    starter: "Critique o mapa com honestidade e aponte o que eu deveria corrigir primeiro.",
  },
};

export interface AiNewNode {
  ref: string;
  title: string;
  kind: NodeKind;
  horizon: Horizon | "";
  area: AreaId;
  description: string;
  connect_to: string;
  edge_kind: EdgeKind;
  /** itens, quando kind = list */
  items: string[];
}

export interface AiUpdate {
  node_id: string;
  field: "title" | "why" | "description" | "metric" | "deadline";
  value: string;
  reason: string;
}

export interface AiCritique {
  node_id: string;
  severity: "alta" | "media" | "baixa";
  text: string;
}

export interface AiReply {
  message: string;
  questions: string[];
  new_nodes: AiNewNode[];
  updates: AiUpdate[];
  critiques: AiCritique[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  reply?: AiReply;
  /** sugestões já aplicadas ou descartadas */
  done?: Record<string, "applied" | "dismissed">;
  /** ref da IA → id real, para sugestões aplicadas uma a uma se ligarem entre si */
  refIds?: Record<string, string>;
  error?: boolean;
}

const str = { type: "string" };
export const REPLY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["message", "questions", "new_nodes", "updates", "critiques"],
  properties: {
    message: str,
    questions: { type: "array", items: str },
    new_nodes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["ref", "title", "kind", "horizon", "area", "description", "connect_to", "edge_kind", "items"],
        properties: {
          ref: str,
          title: str,
          kind: { type: "string", enum: Object.keys(KINDS) },
          horizon: { type: "string", enum: [...Object.keys(HORIZONS), ""] },
          area: { type: "string", enum: Object.keys(AREAS) },
          description: str,
          connect_to: str,
          edge_kind: { type: "string", enum: Object.keys(EDGE_KINDS) },
          items: { type: "array", items: str },
        },
      },
    },
    updates: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["node_id", "field", "value", "reason"],
        properties: {
          node_id: str,
          field: { type: "string", enum: ["title", "why", "description", "metric", "deadline"] },
          value: str,
          reason: str,
        },
      },
    },
    critiques: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["node_id", "severity", "text"],
        properties: {
          node_id: str,
          severity: { type: "string", enum: ["alta", "media", "baixa"] },
          text: str,
        },
      },
    },
  },
};

const MODE_RULES: Record<AiMode, string> = {
  plan: `MODO PLANEJAMENTO.
- Quebre o foco (ou, sem foco, a visão principal) em passos menores: metas médias (≈1 ano), metas pequenas (mês/trimestre), marcos, ações e hábitos.
- Proponha de 3 a 8 itens em "new_nodes". Cada item deve ser concreto e verificável (no espírito SMART), com título curto (até ~60 caracteres) e uma descrição de 1 frase.
- Use "connect_to" com o id de um nó existente (ex.: "n-abc123") ou com o "ref" de outro item novo, formando uma trajetória: ação → meta pequena → meta média → meta grande → visão. Use "" só se não houver para onde ligar.
- "edge_kind": "contributes" na maioria dos casos; "precedes" quando um item precisa estar pronto antes do outro; "alternative" para um caminho alternativo (plano B).
- Para trajetórias não lineares, use um nó "decision" com caminhos alternativos saindo dele.
- Se faltar informação essencial, faça no máximo 2 perguntas em "questions", mas ainda assim proponha um primeiro rascunho.
- Pode sugerir prazos/métricas em "updates" para nós existentes vagos.`,
  reflect: `MODO REFLEXÃO / INDAGAÇÃO.
- Você é um interlocutor socrático, caloroso e curioso. Seu trabalho é ajudar a pessoa a descobrir a motivação real por trás da meta (técnica dos "5 porquês").
- Faça UMA pergunta por vez em "questions" (no máximo 2, se forem complementares). Normalmente uma variação de "por quê?", "o que isso te daria?", "como seria se você já tivesse isso?", "o que te impede?".
- Em "message": devolva em 1 ou 2 frases o que você entendeu da última resposta (espelhamento), sem julgar e sem dar conselhos ainda.
- Não proponha "new_nodes" neste modo, a não ser que a pessoa peça explicitamente.
- Quando uma motivação profunda ficar clara (geralmente depois de 3 a 5 porquês), resuma o insight e proponha em "updates" um texto para o campo "why" do nó em foco.`,
  critique: `MODO CRÍTICA.
- Seja um revisor honesto, direto e construtivo, como um bom mentor. Não elogie à toa.
- Procure: metas vagas ou sem métrica, prazos irreais ou ausentes, metas grandes sem caminho até elas, ações soltas que não contribuem para nada, excesso de coisas ao mesmo tempo, conflitos entre áreas da vida (ex.: carreira x saúde), dependências frágeis, falta de plano B em decisões arriscadas, áreas da vida esquecidas.
- Liste cada problema em "critiques" com "node_id" (ou "" se for do mapa todo) e severidade. Ordene do mais importante para o menos.
- Em "message", faça um diagnóstico geral em 2–4 frases e diga por onde começar.
- Sugira correções concretas em "updates" e, quando faltar uma etapa, em "new_nodes".`,
};

function describeNode(id: string, d: GoalData, progress?: number, tags: Tag[] = []): string {
  const parts = [
    `[${id}] ${kindLabel(d)} · ${AREAS[d.area].label} · ${STATUSES[d.status].label}`,
    `  título: ${d.title}`,
  ];
  const names = (d.tags ?? []).map((t) => tags.find((x) => x.id === t)?.name).filter(Boolean);
  if (names.length) parts.push(`  tags: ${names.join(", ")}`);
  if (d.description) parts.push(`  descrição: ${d.description}`);
  if (d.why) parts.push(`  por quê: ${d.why}`);
  if (d.metric) parts.push(`  métrica: ${d.metric}`);
  if (d.kind === "list" && d.items?.length) {
    parts.push(`  itens: ${d.items.map((i) => `${i.done ? "[x]" : "[ ]"} ${i.text}`).join("; ")}`);
  }
  if (d.kind === "metric") parts.push(`  valor: ${d.current ?? 0}${d.target ? ` de ${d.target}` : ""} ${d.unit ?? ""}`.trimEnd());
  if (d.url) parts.push(`  link: ${d.url}`);
  if (d.plan) parts.push(`  plano B: ${d.plan}`);
  if (d.deadline) parts.push(`  prazo: ${d.deadline}`);
  if (progress !== undefined && progress > 0) parts.push(`  progresso: ${Math.round(progress * 100)}%`);
  return parts.join("\n");
}

export function buildPrompt(opts: {
  mode: AiMode;
  board: Board;
  focusId: string | null;
  history: ChatMessage[];
  userText: string;
  progress: Map<string, number>;
  tags?: Tag[];
}): string {
  const { mode, board, focusId, history, userText, progress, tags = [] } = opts;
  const byId = new Map(board.nodes.map((n) => [n.id, n]));
  const focus = focusId ? byId.get(focusId) : undefined;

  const nodes = board.nodes.length
    ? board.nodes.map((n) => describeNode(n.id, n.data, progress.get(n.id), tags)).join("\n")
    : "(mapa vazio)";
  const edges = board.edges.length
    ? board.edges
        .filter((e) => byId.has(e.source) && byId.has(e.target))
        .map((e) => {
          const k = e.data?.kind ?? "contributes";
          return `${e.source} --${k}${e.data?.label ? ` "${e.data.label}"` : ""}--> ${e.target}`;
        })
        .join("\n")
    : "(sem ligações)";

  const convo = history
    .filter((m) => !m.error)
    .slice(-12)
    .map((m) => {
      if (m.role === "user") return `PESSOA: ${m.text}`;
      const q = m.reply?.questions?.length ? `\n  perguntas: ${m.reply.questions.join(" | ")}` : "";
      return `VOCÊ: ${m.text}${q}`;
    })
    .join("\n");

  const today = new Date().toISOString().slice(0, 10);

  return `Você é o assistente do MyGoals, um app de planejamento de metas de vida em forma de mapa (diagrama).
Responda SEMPRE em português do Brasil, com tom humano, claro e sem jargão. Hoje é ${today}.
Você não executa ferramentas nem mexe em arquivos: apenas responde no formato JSON pedido.
A pessoa decide tudo: suas sugestões só entram no mapa se ela aceitar.

Como o mapa funciona:
- Tipos de nó: vision (visão de vida), goal (meta, com horizonte long=grande 3–10 anos, mid=média ~1 ano, short=pequena mês/trimestre), milestone (marco), action (ação única), habit (hábito recorrente), decision (bifurcação), list (checklist com vários itens pequenos: preencha "items"), metric (indicador numérico rumo a um alvo), note (nota livre), resource (curso, livro, link ou pessoa), obstacle (algo que pode atrapalhar; descreva o plano B em "description").
- "items" só vale para kind = list; nos outros tipos use [].
- Áreas: ${Object.entries(AREAS).map(([k, v]) => `${k}=${v.label}`).join(", ")}.
- Ligações "A --contributes--> B": A contribui para B. "A --precedes--> B": A é pré-requisito de B. "A --alternative--> B": caminhos alternativos.
- Tags são marcadores livres que a pessoa usa (ex.: "Precisa de Pós"); leve-as em conta, mas não invente tags novas.
- Para campos que não se aplicam, use "" (texto) ou [] (listas). "horizon" só importa quando kind = goal.
- Prazos no formato AAAA-MM-DD.

${MODE_RULES[mode]}

=== MAPA "${board.name}" ===
Nós:
${nodes}

Ligações:
${edges}

=== FOCO ===
${focus ? describeNode(focus.id, focus.data, progress.get(focus.id), tags) : "Nenhum nó selecionado: considere o mapa inteiro."}

${convo ? `=== CONVERSA ATÉ AGORA ===\n${convo}\n` : ""}
=== MENSAGEM DA PESSOA ===
${userText}`;
}

export interface ProviderInfo {
  id: Exclude<AiProvider, "none">;
  label: string;
  available: boolean;
  path: string | null;
}

export async function detectProviders(): Promise<ProviderInfo[]> {
  if (!isTauri()) return [];
  return invoke<ProviderInfo[]>("ai_detect");
}

/** CLIs detectados, compartilhados por toda a interface (detecta uma vez só). */
export const useProviders = create<{ list: ProviderInfo[] | null; load: () => void }>((set, get) => ({
  list: null,
  load: () => {
    if (get().list !== null) return;
    detectProviders()
      .then((list) => set({ list }))
      .catch(() => set({ list: [] }));
  },
}));

function normalize(raw: Partial<AiReply> | null | undefined): AiReply {
  return {
    message: typeof raw?.message === "string" ? raw.message : "",
    questions: Array.isArray(raw?.questions) ? raw!.questions.filter((q) => typeof q === "string") : [],
    new_nodes: Array.isArray(raw?.new_nodes) ? raw!.new_nodes.filter((n) => n && n.title && KINDS[n.kind]) : [],
    updates: Array.isArray(raw?.updates) ? raw!.updates.filter((u) => u && u.node_id && u.field) : [],
    critiques: Array.isArray(raw?.critiques) ? raw!.critiques.filter((c) => c && c.text) : [],
  };
}

export async function askAi(provider: Exclude<AiProvider, "none">, prompt: string, model: string): Promise<AiReply> {
  if (!isTauri()) {
    throw new Error("O assistente só funciona no app instalado (ele chama o CLI da sua máquina).");
  }
  const raw = await invoke<Partial<AiReply>>("ai_run", {
    provider,
    prompt,
    schema: JSON.stringify(REPLY_SCHEMA),
    model: model || null,
  });
  return normalize(raw);
}
