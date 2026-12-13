import { ArrowDown, ArrowUp, Check, ExternalLink, Plus, X } from "lucide-react";
import { nanoid } from "nanoid";
import { useState } from "react";
import { normalizeUrl, openLink } from "../links";
import { useStore } from "../store";
import type { GoalData, GoalNode } from "../types";

/** Campos que só existem em certos tipos de card. */
export function KindFields({ node }: { node: GoalNode }) {
  switch (node.data.kind) {
    case "list":
      return <ListEditor node={node} />;
    case "metric":
      return <MetricFields node={node} />;
    case "note":
      return (
        <TextField node={node} field="description" label="Texto da nota" rows={7} placeholder="Escreva livremente…" />
      );
    case "resource":
      return <ResourceFields node={node} />;
    case "obstacle":
      return (
        <TextField
          node={node}
          field="plan"
          label="Plano B: o que fazer se acontecer?"
          rows={3}
          placeholder='Ex.: "se a bolsa não sair, faço a pós à noite e mantenho o emprego"'
        />
      );
    default:
      return null;
  }
}

function TextField({
  node,
  field,
  label,
  rows,
  placeholder,
}: {
  node: GoalNode;
  field: "description" | "plan";
  label: string;
  rows: number;
  placeholder: string;
}) {
  const update = useStore((s) => s.updateNode);
  const snapshot = useStore((s) => s.snapshot);
  return (
    <div className="field">
      <span className="eyebrow">{label}</span>
      <textarea
        className="textarea"
        rows={rows}
        value={(node.data[field] as string | undefined) ?? ""}
        placeholder={placeholder}
        onFocus={snapshot}
        onChange={(e) => update(node.id, { [field]: e.target.value })}
      />
    </div>
  );
}

function ListEditor({ node }: { node: GoalNode }) {
  const updateItems = useStore((s) => s.updateItems);
  const snapshot = useStore((s) => s.snapshot);
  const [text, setText] = useState("");
  const items = node.data.items ?? [];
  const doneCount = items.filter((i) => i.done).length;

  const add = () => {
    // várias linhas coladas viram vários itens
    const lines = text
      .split("\n")
      .map((l) => l.replace(/^\s*[-*•]\s*/, "").trim())
      .filter(Boolean);
    if (!lines.length) return;
    updateItems(node.id, (list) => [...list, ...lines.map((t) => ({ id: nanoid(6), text: t, done: false }))]);
    setText("");
  };

  const move = (idx: number, delta: number) =>
    updateItems(node.id, (list) => {
      const next = [...list];
      const j = idx + delta;
      if (j < 0 || j >= next.length) return list;
      [next[idx], next[j]] = [next[j], next[idx]];
      return next;
    });

  return (
    <div className="field">
      <div className="field-label">
        <span className="eyebrow">Itens</span>
        <span className="field-hint">
          {doneCount} de {items.length} feitos
        </span>
      </div>
      <div className="list-editor">
        {items.map((it, idx) => (
          <div key={it.id} className={`list-row ${it.done ? "done" : ""}`}>
            <button
              className={`check-lg ${it.done ? "on" : ""}`}
              title={it.done ? "Desmarcar" : "Marcar como feito"}
              onClick={() => updateItems(node.id, (l) => l.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)))}
            >
              {it.done && <Check strokeWidth={3} />}
            </button>
            <input
              className="list-text"
              value={it.text}
              onFocus={snapshot}
              onChange={(e) =>
                updateItems(node.id, (l) => l.map((x) => (x.id === it.id ? { ...x, text: e.target.value } : x)), false)
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              }}
            />
            <span className="list-acts">
              <button className="icon-btn" title="Subir" disabled={idx === 0} onClick={() => move(idx, -1)}>
                <ArrowUp />
              </button>
              <button className="icon-btn" title="Descer" disabled={idx === items.length - 1} onClick={() => move(idx, 1)}>
                <ArrowDown />
              </button>
              <button
                className="icon-btn"
                title="Remover item"
                onClick={() => updateItems(node.id, (l) => l.filter((x) => x.id !== it.id))}
              >
                <X />
              </button>
            </span>
          </div>
        ))}
        <div className="list-row add">
          <Plus className="list-plus" />
          <textarea
            className="list-text"
            rows={1}
            value={text}
            placeholder="Novo item (Enter adiciona; cole várias linhas para vários itens)"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                add();
              }
            }}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData("text");
              if (pasted.includes("\n")) {
                e.preventDefault();
                setText((t) => t + pasted);
              }
            }}
          />
        </div>
      </div>
    </div>
  );
}

function num(v: string): number | undefined {
  const n = parseFloat(v.replace(/\./g, "").replace(",", "."));
  return v.trim() === "" || Number.isNaN(n) ? undefined : n;
}

function MetricFields({ node }: { node: GoalNode }) {
  const update = useStore((s) => s.updateNode);
  const snapshot = useStore((s) => s.snapshot);
  const d = node.data;
  const set = (patch: Partial<GoalData>) => update(node.id, patch);
  return (
    <div className="field">
      <span className="eyebrow">Valores</span>
      <div className="row">
        <label className="mini-field">
          <span className="field-hint">Atual</span>
          <input
            className="input"
            inputMode="decimal"
            defaultValue={d.current ?? ""}
            key={`c-${d.current}`}
            onFocus={snapshot}
            onBlur={(e) => set({ current: num(e.target.value) ?? 0 })}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          />
        </label>
        <label className="mini-field">
          <span className="field-hint">Alvo</span>
          <input
            className="input"
            inputMode="decimal"
            placeholder="ex.: 50000"
            defaultValue={d.target ?? ""}
            key={`t-${d.target}`}
            onFocus={snapshot}
            onBlur={(e) => set({ target: num(e.target.value) })}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          />
        </label>
        <label className="mini-field">
          <span className="field-hint">Unidade</span>
          <input
            className="input"
            placeholder="R$, kg, livros…"
            value={d.unit ?? ""}
            onFocus={snapshot}
            onChange={(e) => set({ unit: e.target.value })}
          />
        </label>
      </div>
      <span className="field-hint">Use os botões − e + no card para atualizar rápido.</span>
    </div>
  );
}

function ResourceFields({ node }: { node: GoalNode }) {
  const update = useStore((s) => s.updateNode);
  const snapshot = useStore((s) => s.snapshot);
  const url = node.data.url ?? "";
  const valid = !!normalizeUrl(url);
  return (
    <div className="field">
      <span className="eyebrow">Link</span>
      <div className="row" style={{ alignItems: "center" }}>
        <input
          className="input"
          style={{ flex: 1 }}
          value={url}
          placeholder="https://… (curso, livro, artigo, perfil)"
          onFocus={snapshot}
          onChange={(e) => update(node.id, { url: e.target.value })}
        />
        <button
          className="btn"
          style={{ flex: "none" }}
          disabled={!valid}
          onClick={() => void openLink(url)}
          title="Abrir no navegador"
        >
          <ExternalLink /> Abrir
        </button>
      </div>
      {url && !valid && <span className="field-hint">Só links http ou https.</span>}
    </div>
  );
}
