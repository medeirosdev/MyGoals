import { Check, ExternalLink, Minus, Plus } from "lucide-react";
import { nanoid } from "nanoid";
import { useState } from "react";
import { formatNumber, hostOf, normalizeUrl, openLink } from "../links";
import { useStore } from "../store";
import type { GoalData } from "../types";

const VISIBLE_ITEMS = 8;

/** Conteúdo específico de cada tipo de card, abaixo do título. */
export function NodeBody({ id, data, selected }: { id: string; data: GoalData; selected: boolean }) {
  switch (data.kind) {
    case "list":
      return <ListBody id={id} data={data} selected={selected} />;
    case "metric":
      return <MetricBody id={id} data={data} />;
    case "note":
      return data.description ? <div className="gnode-note">{data.description}</div> : null;
    case "resource":
      return data.url && normalizeUrl(data.url) ? (
        <button
          className="gnode-link nodrag"
          title={`Abrir ${data.url}`}
          onClick={(e) => {
            e.stopPropagation();
            void openLink(data.url!);
          }}
        >
          <ExternalLink /> {hostOf(data.url)}
        </button>
      ) : null;
    case "obstacle":
      return data.plan ? (
        <div className="gnode-plan">
          <span className="eyebrow">Plano B</span> {data.plan}
        </div>
      ) : null;
    default:
      return null;
  }
}

function ListBody({ id, data, selected }: { id: string; data: GoalData; selected: boolean }) {
  const updateItems = useStore((s) => s.updateItems);
  const [text, setText] = useState("");
  const items = data.items ?? [];
  const shown = items.slice(0, VISIBLE_ITEMS);
  const doneCount = items.filter((i) => i.done).length;

  const add = () => {
    const t = text.trim();
    if (!t) return;
    updateItems(id, (list) => [...list, { id: nanoid(6), text: t, done: false }]);
    setText("");
  };

  return (
    <div className="gnode-list">
      {items.length === 0 && !selected && <div className="gnode-list-empty">Nenhum item ainda</div>}
      {shown.map((it) => (
        <div key={it.id} className={`gnode-item ${it.done ? "done" : ""}`}>
          <button
            className={`check nodrag ${it.done ? "on" : ""}`}
            title={it.done ? "Desmarcar" : "Marcar como feito"}
            onClick={(e) => {
              e.stopPropagation();
              updateItems(id, (list) => list.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)));
            }}
          >
            {it.done && <Check strokeWidth={3} />}
          </button>
          <span className="txt">{it.text}</span>
        </div>
      ))}
      {items.length > VISIBLE_ITEMS && (
        <div className="gnode-list-more">+ {items.length - VISIBLE_ITEMS} itens (veja nos detalhes)</div>
      )}
      {selected && (
        <input
          className="gnode-item-input nodrag"
          value={text}
          placeholder="+ Adicionar item"
          onChange={(e) => setText(e.target.value)}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") add();
            if (e.key === "Escape") (e.target as HTMLInputElement).blur();
          }}
        />
      )}
      {items.length > 0 && (
        <div className="gnode-list-count">
          {doneCount} de {items.length}
        </div>
      )}
    </div>
  );
}

function MetricBody({ id, data }: { id: string; data: GoalData }) {
  const updateNode = useStore((s) => s.updateNode);
  const snapshot = useStore((s) => s.snapshot);
  const current = data.current ?? 0;
  const step = (delta: number) => (e: React.MouseEvent) => {
    e.stopPropagation();
    snapshot();
    updateNode(id, { current: Math.round((current + delta) * 100) / 100 });
  };

  return (
    <div className="gnode-metric">
      <span className="cur">{formatNumber(current)}</span>
      <span className="tgt">
        {data.target ? `/ ${formatNumber(data.target)}` : ""} {data.unit}
      </span>
      <span className="steps">
        <button className="icon-btn nodrag" title="Diminuir 1" onClick={step(-1)}>
          <Minus />
        </button>
        <button className="icon-btn nodrag" title="Aumentar 1" onClick={step(1)}>
          <Plus />
        </button>
      </span>
    </div>
  );
}
