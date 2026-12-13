import {
  ArrowUp,
  Check,
  GitBranchPlus,
  Locate,
  MessageCircleQuestion,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import { nanoid } from "nanoid";
import { useContext, useEffect, useRef, useState } from "react";
import { create } from "zustand";
import {
  AI_MODES,
  askAi,
  buildPrompt,
  useProviders,
  type AiMode,
  type AiNewNode,
  type AiReply,
  type ChatMessage,
  type ProviderInfo,
} from "../ai";
import { AREAS, HORIZONS, KINDS, kindLabel } from "../constants";
import { sizeOf } from "../graph";
import { useCanvasActions, useToast } from "../hooks";
import { isTauri } from "../persist";
import { makeEdge, makeNode, useActiveBoard, useStore } from "../store";
import type { GoalEdge, GoalNode, Horizon } from "../types";
import { DerivedContext } from "./GoalNode";

/* ---------- estado do assistente ---------- */

interface AiRequestState {
  pending: { mode: AiMode; focusId: string | null; nonce: number } | null;
  request: (mode: AiMode, focusId: string | null) => void;
  consume: () => void;
}

/** Outros componentes (ex.: inspetor) pedem ajuda por aqui. */
export const useAiRequest = create<AiRequestState>((set) => ({
  pending: null,
  request: (mode, focusId) => {
    useStore.getState().setRightPanel("ai");
    set({ pending: { mode, focusId, nonce: Date.now() } });
  },
  consume: () => set({ pending: null }),
}));

interface ThreadsState {
  mode: AiMode;
  threads: Record<string, ChatMessage[]>;
  busy: string | null;
  setMode: (m: AiMode) => void;
  push: (key: string, m: ChatMessage) => void;
  patch: (key: string, id: string, fn: (m: ChatMessage) => ChatMessage) => void;
  clear: (key: string) => void;
  setBusy: (key: string | null) => void;
}

const useThreads = create<ThreadsState>((set) => ({
  mode: "plan",
  threads: {},
  busy: null,
  setMode: (mode) => set({ mode }),
  push: (key, m) => set((s) => ({ threads: { ...s.threads, [key]: [...(s.threads[key] ?? []), m] } })),
  patch: (key, id, fn) =>
    set((s) => ({ threads: { ...s.threads, [key]: (s.threads[key] ?? []).map((m) => (m.id === id ? fn(m) : m)) } })),
  clear: (key) => set((s) => ({ threads: { ...s.threads, [key]: [] } })),
  setBusy: (busy) => set({ busy }),
}));

const MODE_ICONS = { plan: GitBranchPlus, reflect: MessageCircleQuestion, critique: ShieldAlert } as const;
const FIELD_LABELS = { title: "Título", why: "Por quê", description: "Notas", metric: "Métrica", deadline: "Prazo" };

/* ---------- painel ---------- */

export function AiPanel() {
  const board = useActiveBoard();
  const settings = useStore((s) => s.settings);
  const { mode, threads, busy, setMode, push, patch, clear, setBusy } = useThreads();
  const providers = useProviders((s) => s.list);
  const loadProviders = useProviders((s) => s.load);
  const pending = useAiRequest((s) => s.pending);
  const consume = useAiRequest((s) => s.consume);
  const derived = useContext(DerivedContext);
  const [text, setText] = useState("");
  const chatRef = useRef<HTMLDivElement>(null);

  const key = `${board.id}:${mode}`;
  const messages = threads[key] ?? [];
  const selected = board.nodes.filter((n) => n.selected);
  const focus = selected.length === 1 ? selected[0] : null;
  const isBusy = busy === key;

  useEffect(loadProviders, [loadProviders]);

  useEffect(() => {
    chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, isBusy]);

  const provider = settings.aiProvider;
  const providerInfo = providers?.find((p) => p.id === provider);
  const ready = provider !== "none" && (providerInfo?.available ?? false);

  const send = async (userText: string, sendMode: AiMode = mode, focusId: string | null = focus?.id ?? null) => {
    const t = userText.trim();
    if (!t || provider === "none" || useThreads.getState().busy) return;
    const k = `${board.id}:${sendMode}`;
    const history = useThreads.getState().threads[k] ?? [];
    push(k, { id: nanoid(6), role: "user", text: t });
    setText("");
    setBusy(k);
    try {
      const b = useStore.getState().boards.find((x) => x.id === board.id) ?? board;
      const prompt = buildPrompt({
        mode: sendMode,
        board: b,
        focusId,
        history,
        userText: t,
        progress: derived.progress,
        tags: useStore.getState().tags,
      });
      const reply = await askAi(provider, prompt, settings.aiModel);
      push(k, { id: nanoid(6), role: "assistant", text: reply.message, reply, done: {} });
    } catch (e) {
      push(k, { id: nanoid(6), role: "assistant", text: String(e instanceof Error ? e.message : e), error: true });
    } finally {
      setBusy(null);
    }
  };

  // Pedidos vindos do inspetor ("Planejar", "Refletir", "Criticar").
  // Espera a detecção dos CLIs terminar antes de decidir se dá para enviar.
  useEffect(() => {
    if (!pending || providers === null) return;
    consume();
    setMode(pending.mode);
    if (pending.focusId) useStore.getState().select(pending.focusId);
    const k = `${board.id}:${pending.mode}`;
    if ((useThreads.getState().threads[k] ?? []).length === 0 && ready) {
      void send(AI_MODES[pending.mode].starter, pending.mode, pending.focusId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, providers]);

  return (
    <div className="ai-wrap">
      <div className="ai-top">
        <div className="seg">
          {(Object.keys(AI_MODES) as AiMode[]).map((m) => {
            const Icon = MODE_ICONS[m];
            return (
              <button key={m} className={mode === m ? "active" : ""} onClick={() => setMode(m)}>
                <Icon /> {AI_MODES[m].label}
              </button>
            );
          })}
        </div>
        <div className="ai-mode-hint">{AI_MODES[mode].hint}</div>
        <div className="focus-pill" title="O assistente sempre vê o mapa inteiro, com atenção especial ao foco.">
          <Target />
          <span className="t">
            {focus ? (
              <>
                <span style={{ color: "var(--ink-subtle)" }}>Foco: </span>
                {focus.data.title}
              </>
            ) : (
              <span style={{ color: "var(--ink-subtle)" }}>Foco: mapa inteiro (selecione um item para focar)</span>
            )}
          </span>
          {messages.length > 0 && (
            <button className="icon-btn" title="Nova conversa" onClick={() => clear(key)} disabled={isBusy}>
              <RotateCcw />
            </button>
          )}
        </div>
      </div>

      {!ready ? (
        <ProviderHelp provider={provider} info={providerInfo} loading={providers === null} />
      ) : (
        <>
          <div className="chat" ref={chatRef}>
            {messages.length === 0 && !isBusy && (
              <div className="panel-empty">
                <Sparkles />
                <h3>{AI_MODES[mode].label}</h3>
                <p>A IA só entra quando você pede, e as sugestões dela só vão para o mapa se você aceitar.</p>
                <button className="btn btn-primary" onClick={() => send(AI_MODES[mode].starter)}>
                  <Sparkles /> Começar
                </button>
              </div>
            )}
            {messages.map((m) => (
              <Message key={m.id} msg={m} onPatch={(fn) => patch(key, m.id, fn)} focusId={focus?.id ?? null} />
            ))}
            {isBusy && (
              <div className="typing">
                <span className="dots">
                  <i />
                  <i />
                  <i />
                </span>
                {providerInfo?.label ?? "IA"} pensando…
              </div>
            )}
          </div>

          <div className="composer">
            <div className="composer-box">
              <textarea
                value={text}
                placeholder={AI_MODES[mode].placeholder}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void send(text);
                  }
                }}
              />
              <div className="composer-actions">
                <span className="field-hint">Enter envia · Shift+Enter quebra linha</span>
                <span className="spacer" />
                <button
                  className="btn btn-primary btn-sm"
                  disabled={!text.trim() || isBusy || busy !== null}
                  onClick={() => send(text)}
                >
                  <ArrowUp /> Enviar
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function ProviderHelp({ provider, info, loading }: { provider: string; info?: ProviderInfo; loading: boolean }) {
  if (loading) return <div className="ai-off">Procurando CLIs instalados…</div>;
  if (!isTauri())
    return (
      <div className="ai-off">
        <p>O assistente chama o CLI instalado no seu computador, por isso só funciona dentro do app.</p>
        <p>
          Rode com <code>npm run tauri dev</code>
        </p>
      </div>
    );
  if (provider === "none")
    return (
      <div className="ai-off">
        <p>
          O assistente está desligado. Escolha <b>Claude CLI</b> ou <b>agy</b> no canto inferior esquerdo para ativar.
        </p>
      </div>
    );
  return (
    <div className="ai-off">
      <p>
        Não encontrei o <code>{provider}</code> nesta máquina{info?.path ? ` (${info.path})` : ""}.
      </p>
      <p>
        Instale o CLI e faça login uma vez pelo terminal (<code>{provider}</code>). Depois reabra o MyGoals.
      </p>
    </div>
  );
}

/* ---------- mensagens ---------- */

function Message({
  msg,
  onPatch,
  focusId,
}: {
  msg: ChatMessage;
  onPatch: (fn: (m: ChatMessage) => ChatMessage) => void;
  focusId: string | null;
}) {
  if (msg.role === "user") {
    return (
      <div className="msg user">
        <div className="bubble">{msg.text}</div>
      </div>
    );
  }
  if (msg.error) {
    return (
      <div className="msg error">
        <div className="bubble">{msg.text}</div>
      </div>
    );
  }
  const r = msg.reply!;
  return (
    <div className="msg assistant">
      <span className="who eyebrow">
        <Sparkles /> Assistente
      </span>
      {r.message && <div className="bubble">{r.message}</div>}
      {r.questions.map((q, i) => (
        <div className="question" key={i}>
          {q}
        </div>
      ))}
      {r.critiques.length > 0 && <Critiques reply={r} />}
      {r.new_nodes.length > 0 && <NewNodes msg={msg} onPatch={onPatch} focusId={focusId} />}
      {r.updates.length > 0 && <Updates msg={msg} onPatch={onPatch} />}
    </div>
  );
}

function Critiques({ reply }: { reply: AiReply }) {
  const board = useActiveBoard();
  const { focusNode } = useCanvasActions();
  return (
    <div className="sugg">
      <div className="sugg-head">
        <span className="eyebrow">Pontos de atenção</span>
      </div>
      {reply.critiques.map((c, i) => {
        const node = board.nodes.find((n) => n.id === c.node_id);
        return (
          <div className="crit" key={i}>
            <span className={`sev ${c.severity}`}>{c.severity === "media" ? "média" : c.severity}</span>
            <div>
              {c.text}{" "}
              {node && (
                <button className="link" onClick={() => focusNode(node.id)}>
                  {node.data.title}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Calcula posições e ligações para as sugestões de novos nós. */
function materialize(items: AiNewNode[], board: { nodes: GoalNode[]; edges: GoalEdge[] }, focusId: string | null, center: { x: number; y: number }, known: Record<string, string>) {
  const nodes: GoalNode[] = [];
  const edges: GoalEdge[] = [];
  const refIds: Record<string, string> = { ...known };
  const placed = new Map<string, { x: number; y: number }>(board.nodes.map((n) => [n.id, n.position]));
  const widths = new Map<string, number>(board.nodes.map((n) => [n.id, sizeOf(n).w]));
  const childCount = new Map<string, number>();
  board.edges.forEach((e) => childCount.set(e.target, (childCount.get(e.target) ?? 0) + 1));
  const existing = new Set(board.nodes.map((n) => n.id));

  // ids primeiro, para que refs entre itens novos funcionem
  const made = items.map((it) => {
    const horizon: Horizon = it.kind === "goal" && it.horizon ? (it.horizon as Horizon) : "short";
    const node = makeNode(it.kind, { x: 0, y: 0 }, horizon, {
      title: it.title,
      area: AREAS[it.area] ? it.area : "general",
      description: it.kind === "obstacle" ? "" : it.description,
      ...(it.kind === "obstacle" && it.description ? { plan: it.description } : {}),
      ...(it.kind === "list"
        ? { items: (it.items ?? []).filter(Boolean).map((t) => ({ id: nanoid(6), text: t, done: false })) }
        : {}),
    });
    if (it.ref) refIds[it.ref] = node.id;
    return { it, node };
  });

  const resolveTarget = (it: AiNewNode): string | null => {
    const c = it.connect_to?.trim();
    if (c && existing.has(c)) return c;
    if (c && refIds[c]) return refIds[c];
    if (focusId && existing.has(focusId)) return focusId;
    return null;
  };

  // posiciona em ordem: quem liga em nó já posicionado vai primeiro
  const pending = [...made];
  let guard = 0;
  while (pending.length && guard++ < 50) {
    for (let i = 0; i < pending.length; i++) {
      const { it, node } = pending[i];
      const target = resolveTarget(it);
      const tpos = target ? placed.get(target) : undefined;
      if (target && !tpos && guard < 49) continue; // espera o alvo ser posicionado
      const n = target ? childCount.get(target) ?? 0 : nodes.length;
      node.position = tpos
        ? { x: tpos.x + (widths.get(target!) ?? 248) + 110, y: tpos.y + n * 118 - (n > 0 ? 50 : 0) }
        : { x: center.x + (n % 4) * 30, y: center.y + n * 118 };
      if (target) {
        childCount.set(target, n + 1);
        edges.push(makeEdge(node.id, target, it.edge_kind || "contributes"));
      }
      placed.set(node.id, node.position);
      widths.set(node.id, sizeOf(node).w);
      nodes.push(node);
      pending.splice(i, 1);
      i--;
    }
  }
  return { nodes, edges, refIds };
}

function NewNodes({
  msg,
  onPatch,
  focusId,
}: {
  msg: ChatMessage;
  onPatch: (fn: (m: ChatMessage) => ChatMessage) => void;
  focusId: string | null;
}) {
  const board = useActiveBoard();
  const insertMany = useStore((s) => s.insertMany);
  const { centerPosition, rf } = useCanvasActions();
  const toast = useToast((s) => s.show);
  const items = msg.reply!.new_nodes;
  const done = msg.done ?? {};
  const known = msg.refIds ?? {};
  const openIdx = items.map((_, i) => i).filter((i) => !done[`n${i}`]);

  const apply = (idx: number[]) => {
    if (idx.length === 0) return;
    const { nodes, edges, refIds } = materialize(
      idx.map((i) => items[i]),
      board,
      focusId,
      centerPosition(),
      known,
    );
    insertMany(nodes, edges);
    onPatch((m) => ({
      ...m,
      refIds,
      done: { ...(m.done ?? {}), ...Object.fromEntries(idx.map((i) => [`n${i}`, "applied" as const])) },
    }));
    toast(`${nodes.length} ${nodes.length === 1 ? "item adicionado" : "itens adicionados"} ao mapa`);
    requestAnimationFrame(() => rf.fitView({ padding: 0.2, duration: 400, maxZoom: 1.1 }));
  };

  const dismiss = (i: number) => onPatch((m) => ({ ...m, done: { ...(m.done ?? {}), [`n${i}`]: "dismissed" } }));

  return (
    <div className="sugg">
      <div className="sugg-head">
        <span className="eyebrow">Sugestões para o mapa</span>
        {openIdx.length > 1 && (
          <button className="btn btn-sm btn-primary" onClick={() => apply(openIdx)}>
            <Plus /> Adicionar todas
          </button>
        )}
      </div>
      {items.map((it, i) => {
        const state = done[`n${i}`];
        const area = AREAS[it.area] ?? AREAS.general;
        const kindText = kindLabel({ kind: it.kind, horizon: (it.horizon || "short") as Horizon });
        const Icon = KINDS[it.kind].icon;
        return (
          <div className={`sugg-item ${state ? "done" : ""}`} key={i}>
            <span className="dot" style={{ background: area.color }} />
            <div className="body">
              <div className="k" style={{ display: "flex", gap: 5, alignItems: "center" }}>
                <Icon size={11} /> {kindText}
                {it.kind === "goal" && it.horizon && ` · ${HORIZONS[it.horizon as Horizon].hint}`}
              </div>
              <div className="t">{it.title}</div>
              {it.description && <div className="d">{it.description}</div>}
              {it.kind === "list" && it.items?.length > 0 && (
                <ul className="sugg-items">
                  {it.items.slice(0, 6).map((t, k) => (
                    <li key={k}>{t}</li>
                  ))}
                  {it.items.length > 6 && <li>+ {it.items.length - 6}…</li>}
                </ul>
              )}
            </div>
            {state ? (
              <span className="status">{state === "applied" ? "adicionado" : "descartado"}</span>
            ) : (
              <span className="acts">
                <button className="icon-btn ok" title="Adicionar ao mapa" onClick={() => apply([i])}>
                  <Check />
                </button>
                <button className="icon-btn" title="Descartar" onClick={() => dismiss(i)}>
                  <X />
                </button>
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Updates({ msg, onPatch }: { msg: ChatMessage; onPatch: (fn: (m: ChatMessage) => ChatMessage) => void }) {
  const board = useActiveBoard();
  const update = useStore((s) => s.updateNode);
  const snapshot = useStore((s) => s.snapshot);
  const { focusNode } = useCanvasActions();
  const toast = useToast((s) => s.show);
  const done = msg.done ?? {};

  const items = msg.reply!.updates
    .map((u, i) => ({ u, i, node: board.nodes.find((n) => n.id === u.node_id) }))
    .filter((x): x is typeof x & { node: GoalNode } => !!x.node);
  if (items.length === 0) return null;

  return (
    <div className="sugg">
      <div className="sugg-head">
        <span className="eyebrow">Ajustes sugeridos</span>
      </div>
      {items.map(({ u, i, node }) => {
        const state = done[`u${i}`];
        return (
          <div className={`sugg-item ${state ? "done" : ""}`} key={i}>
            <div className="body">
              <div className="k">
                {FIELD_LABELS[u.field]} em{" "}
                <button className="link-inline" onClick={() => focusNode(node.id)} title="Mostrar no mapa">
                  <Locate size={10} /> {node.data.title.length > 34 ? `${node.data.title.slice(0, 34)}…` : node.data.title}
                </button>
              </div>
              <div className="t">{u.value}</div>
              {u.reason && <div className="d">{u.reason}</div>}
            </div>
            {state ? (
              <span className="status">{state === "applied" ? "aplicado" : "descartado"}</span>
            ) : (
              <span className="acts">
                <button
                  className="icon-btn ok"
                  title="Aplicar"
                  onClick={() => {
                    snapshot();
                    update(node.id, { [u.field]: u.value });
                    onPatch((m) => ({ ...m, done: { ...(m.done ?? {}), [`u${i}`]: "applied" } }));
                    toast("Ajuste aplicado");
                  }}
                >
                  <Check />
                </button>
                <button
                  className="icon-btn"
                  title="Descartar"
                  onClick={() => onPatch((m) => ({ ...m, done: { ...(m.done ?? {}), [`u${i}`]: "dismissed" } }))}
                >
                  <X />
                </button>
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
