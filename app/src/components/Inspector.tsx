import {
  ArrowRight,
  Copy,
  GitBranchPlus,
  MessageCircleQuestion,
  MousePointerClick,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useContext } from "react";
import type { AiMode } from "../ai";
import {
  AREA_ORDER,
  AREAS,
  EDGE_KINDS,
  EDGE_ORDER,
  HORIZON_ORDER,
  HORIZONS,
  INFO_KINDS,
  KIND_ORDER,
  KINDS,
  STATUS_ORDER,
  STATUSES,
} from "../constants";
import { useCanvasActions } from "../hooks";
import { useActiveBoard, useStore } from "../store";
import type { GoalEdge, GoalNode } from "../types";
import { useAiRequest } from "./AiPanel";
import { DerivedContext } from "./GoalNode";
import { KindFields } from "./KindFields";
import { TagPicker } from "./Tags";

export function Inspector() {
  const board = useActiveBoard();
  const selNodes = board.nodes.filter((n) => n.selected);
  const selEdges = board.edges.filter((e) => e.selected);

  if (selNodes.length === 1 && selEdges.length === 0) return <NodeInspector node={selNodes[0]} />;
  if (selEdges.length === 1 && selNodes.length === 0) return <EdgeInspector edge={selEdges[0]} />;
  if (selNodes.length + selEdges.length > 1) return <MultiInspector nodes={selNodes} edges={selEdges} />;

  return (
    <div className="panel-body">
      <div className="panel-empty">
        <MousePointerClick />
        <h3>Nada selecionado</h3>
        <p>
          Clique em um item do mapa para ver e editar os detalhes. Para dizer que um item precisa de outro, arraste da
          bolinha à direita dele até o outro.
        </p>
      </div>
    </div>
  );
}

function NodeInspector({ node }: { node: GoalNode }) {
  const update = useStore((s) => s.updateNode);
  const snapshot = useStore((s) => s.snapshot);
  const remove = useStore((s) => s.removeElements);
  const board = useActiveBoard();
  const derived = useContext(DerivedContext);
  const { addChild } = useCanvasActions();
  const requestAi = useAiRequest((s) => s.request);
  const d = node.data;
  const set = (patch: Partial<GoalNode["data"]>) => update(node.id, patch);
  const change = (patch: Partial<GoalNode["data"]>) => {
    snapshot();
    set(patch);
  };

  const rolled = derived.rolled.has(node.id);
  const progress = Math.round((derived.progress.get(node.id) ?? 0) * 100);
  const parts = board.edges.filter((e) => e.target === node.id && (e.data?.kind ?? "contributes") === "contributes").length;

  const ask = (mode: AiMode) => requestAi(mode, node.id);
  const info = INFO_KINDS.has(d.kind);
  const items = d.items ?? [];
  const progressText =
    parts > 0
      ? `Calculado a partir de ${parts} ${parts === 1 ? "parte que contribui" : "partes que contribuem"} para este item.`
      : d.kind === "list"
        ? `${items.filter((i) => i.done).length} de ${items.length} itens feitos.`
        : d.kind === "metric"
          ? "Valor atual dividido pelo alvo."
          : "";

  return (
    <div className="panel-body">
      <input
        className="input input-title"
        value={d.title}
        placeholder="Título"
        onFocus={snapshot}
        onChange={(e) => set({ title: e.target.value })}
      />

      <TagPicker node={node} />

      <div className="field">
        <span className="eyebrow">Tipo</span>
        <div className="seg grid3">
          {KIND_ORDER.map((k) => {
            const Icon = KINDS[k].icon;
            return (
              <button key={k} className={d.kind === k ? "active" : ""} title={KINDS[k].hint} onClick={() => change({ kind: k })}>
                <Icon /> {KINDS[k].label}
              </button>
            );
          })}
        </div>
      </div>

      {d.kind === "goal" && (
        <div className="field">
          <div className="field-label">
            <span className="eyebrow">Horizonte</span>
            <span className="field-hint">{HORIZONS[d.horizon].hint}</span>
          </div>
          <div className="seg">
            {HORIZON_ORDER.map((h) => (
              <button key={h} className={d.horizon === h ? "active" : ""} onClick={() => change({ horizon: h })}>
                {HORIZONS[h].short}
              </button>
            ))}
          </div>
        </div>
      )}

      <KindFields node={node} />

      <div className="field">
        <span className="eyebrow">Área da vida</span>
        <div className="chips">
          {AREA_ORDER.map((a) => (
            <button key={a} className={`chip ${d.area === a ? "active" : ""}`} onClick={() => change({ area: a })}>
              <span className="dot" style={{ background: AREAS[a].color }} />
              {AREAS[a].label}
            </button>
          ))}
        </div>
      </div>

      {!info && (
        <div className="field">
          <span className="eyebrow">Status</span>
          <div className="seg">
            {STATUS_ORDER.map((s) => (
              <button key={s} className={d.status === s ? "active" : ""} onClick={() => change({ status: s })}>
                {STATUSES[s].label}
              </button>
            ))}
          </div>
        </div>
      )}

      {rolled && (
        <div className="progress-card">
          <span className="big">{progress}%</span>
          <span className="text">
            {progressText}
            {d.status === "done" && " Marcado como concluído manualmente."}
          </span>
        </div>
      )}

      {d.kind !== "note" && (
      <div className="row">
        <div className="field">
          <span className="eyebrow">Prazo</span>
          <input
            type="date"
            className="input"
            value={d.deadline}
            onFocus={snapshot}
            onChange={(e) => set({ deadline: e.target.value })}
          />
        </div>
        {!info && d.kind !== "metric" ? (
          <div className="field">
            <span className="eyebrow">Métrica de sucesso</span>
            <input
              className="input"
              value={d.metric}
              placeholder="Como saber que deu certo?"
              onFocus={snapshot}
              onChange={(e) => set({ metric: e.target.value })}
            />
          </div>
        ) : (
          <span />
        )}
      </div>
      )}

      {!info && (
        <div className="field">
          <span className="eyebrow">Por que isso importa?</span>
          <textarea
            className="textarea"
            rows={3}
            value={d.why}
            placeholder="A motivação real por trás disso. A Reflexão ajuda a descobrir."
            onFocus={snapshot}
            onChange={(e) => set({ why: e.target.value })}
          />
        </div>
      )}

      {d.kind !== "note" && (
        <div className="field">
          <span className="eyebrow">Notas</span>
          <textarea
            className="textarea"
            rows={3}
            value={d.description}
            placeholder="Detalhes, ideias, recursos…"
            onFocus={snapshot}
            onChange={(e) => set({ description: e.target.value })}
          />
        </div>
      )}

      <div className="divider" />

      <div className="field">
        <div className="field-label">
          <span className="eyebrow">Pedir ajuda ao assistente</span>
          <Sparkles size={13} color="var(--primary-hover)" />
        </div>
        <div className="ai-quick">
          <button className="btn" onClick={() => ask("plan")} title="Quebrar em metas menores e ações">
            <GitBranchPlus /> Planejar
          </button>
          <button className="btn" onClick={() => ask("reflect")} title="Perguntas de por quê, até a raiz">
            <MessageCircleQuestion /> Refletir
          </button>
          <button className="btn" onClick={() => ask("critique")} title="Revisão honesta deste item">
            <ShieldAlert /> Criticar
          </button>
        </div>
      </div>

      <div className="panel-actions">
        {info ? (
          <span />
        ) : (
        <button className="btn" onClick={() => addChild(node.id)} title="Cria um item de que este precisa (Tab)">
          <GitBranchPlus /> Quebrar em partes <span className="kbd">Tab</span>
        </button>
        )}
        <button className="btn btn-danger" onClick={() => remove([node.id], [])} title="Excluir (Delete)">
          <Trash2 />
        </button>
      </div>
    </div>
  );
}

function EdgeInspector({ edge }: { edge: GoalEdge }) {
  const board = useActiveBoard();
  const update = useStore((s) => s.updateEdge);
  const snapshot = useStore((s) => s.snapshot);
  const remove = useStore((s) => s.removeElements);
  const kind = edge.data?.kind ?? "contributes";
  // Na tela a seta vai de quem precisa (target nos dados) para o que é preciso (source).
  const from = board.nodes.find((n) => n.id === edge.target);
  const to = board.nodes.find((n) => n.id === edge.source);

  return (
    <div className="panel-body">
      <div className="field">
        <span className="eyebrow">Ligação</span>
        <div className="focus-pill">
          <span className="t">{from?.data.title ?? "?"}</span>
          <ArrowRight />
          <span className="t">{to?.data.title ?? "?"}</span>
        </div>
      </div>

      <div className="field">
        <div className="field-label">
          <span className="eyebrow">Tipo de relação</span>
        </div>
        <div className="seg">
          {EDGE_ORDER.map((k) => (
            <button
              key={k}
              className={kind === k ? "active" : ""}
              title={EDGE_KINDS[k].hint}
              onClick={() => {
                snapshot();
                update(edge.id, { kind: k });
              }}
            >
              {EDGE_KINDS[k].label}
            </button>
          ))}
        </div>
        <span className="field-hint">{EDGE_KINDS[kind].hint}</span>
      </div>

      <div className="field">
        <span className="eyebrow">Rótulo</span>
        <input
          className="input"
          value={edge.data?.label ?? ""}
          placeholder='Ex.: "se eu passar no mestrado"'
          onFocus={snapshot}
          onChange={(e) => update(edge.id, { label: e.target.value })}
        />
        <span className="field-hint">Útil em decisões: descreva a condição de cada caminho.</span>
      </div>

      <div className="panel-actions">
        <span />
        <button className="btn btn-danger" onClick={() => remove([], [edge.id])}>
          <Trash2 /> Remover ligação
        </button>
      </div>
    </div>
  );
}

function MultiInspector({ nodes, edges }: { nodes: GoalNode[]; edges: GoalEdge[] }) {
  const remove = useStore((s) => s.removeElements);
  const updateMany = useStore((s) => s.updateMany);
  const duplicate = useStore((s) => s.duplicateSelection);
  const ids = nodes.map((n) => n.id);
  const commonArea = nodes.length && nodes.every((n) => n.data.area === nodes[0].data.area) ? nodes[0].data.area : null;
  const withStatus = nodes.filter((n) => !INFO_KINDS.has(n.data.kind));
  const commonStatus =
    withStatus.length && withStatus.every((n) => n.data.status === withStatus[0].data.status)
      ? withStatus[0].data.status
      : null;

  return (
    <div className="panel-body">
      <div className="multi-head">
        <MousePointerClick />
        <div>
          <h3>
            {nodes.length} {nodes.length === 1 ? "card selecionado" : "cards selecionados"}
            {edges.length > 0 && ` e ${edges.length} ${edges.length === 1 ? "ligação" : "ligações"}`}
          </h3>
          <p>Arraste qualquer um deles para mover todos juntos.</p>
        </div>
      </div>

      {nodes.length > 0 && (
        <>
          <div className="field">
            <span className="eyebrow">Área da vida de todos</span>
            <div className="chips">
              {AREA_ORDER.map((a) => (
                <button
                  key={a}
                  className={`chip ${commonArea === a ? "active" : ""}`}
                  onClick={() => updateMany(ids, { area: a })}
                >
                  <span className="dot" style={{ background: AREAS[a].color }} />
                  {AREAS[a].label}
                </button>
              ))}
            </div>
          </div>

          {withStatus.length > 0 && (
            <div className="field">
              <span className="eyebrow">Status de todos</span>
              <div className="seg">
                {STATUS_ORDER.map((s) => (
                  <button
                    key={s}
                    className={commonStatus === s ? "active" : ""}
                    onClick={() =>
                      updateMany(
                        withStatus.map((n) => n.id),
                        { status: s },
                      )
                    }
                  >
                    {STATUSES[s].label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <div className="panel-actions">
        {nodes.length > 0 ? (
          <button className="btn" onClick={duplicate} title="Duplicar (Ctrl+D)">
            <Copy /> Duplicar <span className="kbd">Ctrl D</span>
          </button>
        ) : (
          <span />
        )}
        <button
          className="btn btn-danger"
          onClick={() =>
            remove(
              ids,
              edges.map((e) => e.id),
            )
          }
        >
          <Trash2 /> Excluir
        </button>
      </div>
    </div>
  );
}
