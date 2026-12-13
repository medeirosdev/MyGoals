import { Handle, Position, type NodeProps } from "@xyflow/react";
import { CalendarDays, Check, Lock, Pause, Ruler } from "lucide-react";
import { createContext, memo, useContext } from "react";
import { AREAS, INFO_KINDS, KINDS, kindLabel } from "../constants";
import type { Derived } from "../graph";
import { useStore } from "../store";
import type { GoalNode as GoalNodeType, Tag } from "../types";
import { NodeBody } from "./NodeBody";
import { TagPill } from "./Tags";

export const DerivedContext = createContext<Derived>({
  progress: new Map(),
  rolled: new Set(),
  blocked: new Set(),
});

export function formatDeadline(iso: string): { text: string; late: boolean; soon: boolean } {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return { text: iso, late: false, soon: false };
  const date = new Date(y, m - 1, d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((date.getTime() - today.getTime()) / 86_400_000);
  const sameYear = date.getFullYear() === today.getFullYear();
  const text = date.toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
  return { text: text.replace(".", ""), late: days < 0, soon: days >= 0 && days <= 14 };
}

function GoalNodeView({ id, data, selected }: NodeProps<GoalNodeType>) {
  const derived = useContext(DerivedContext);
  const areaFilter = useStore((s) => s.areaFilter);
  const tagFilter = useStore((s) => s.tagFilter);
  const library = useStore((s) => s.tags);
  const updateNode = useStore((s) => s.updateNode);
  const snapshot = useStore((s) => s.snapshot);

  const kind = KINDS[data.kind];
  const Icon = kind.icon;
  const area = AREAS[data.area] ?? AREAS.general;
  const progress = derived.progress.get(id) ?? 0;
  const rolled = derived.rolled.has(id);
  const blocked = derived.blocked.has(id);
  const info = INFO_KINDS.has(data.kind);
  const done = !info && data.status === "done";
  const deadline = data.deadline ? formatDeadline(data.deadline) : null;
  const leaf = data.kind === "action" || data.kind === "habit" || data.kind === "milestone";
  const small = leaf || (data.kind === "goal" && data.horizon === "short");

  const cls = [
    "gnode",
    data.kind,
    small ? "small" : "",
    selected ? "selected" : "",
    done ? "done" : "",
    (areaFilter && areaFilter !== data.area) || (tagFilter && !data.tags?.includes(tagFilter)) ? "dimmed" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const toggleDone = (e: React.MouseEvent) => {
    e.stopPropagation();
    snapshot();
    updateNode(id, { status: done ? "todo" : "done" });
  };

  return (
    <div className={cls}>
      {/* O item maior fica à esquerda: a ligação sai do lado esquerdo da parte e chega no lado direito do todo. */}
      <Handle className="gnode-handle" type="source" position={Position.Left} />
      <span className="gnode-stripe" style={{ background: area.color }} />

      <div className="gnode-head">
        {leaf ? (
          <button
            className={`check nodrag ${done ? "on" : ""}`}
            onClick={toggleDone}
            title={done ? "Marcar como não concluído" : "Marcar como concluído"}
          >
            {done && <Check strokeWidth={3} />}
          </button>
        ) : (
          <Icon />
        )}
        <span className="eyebrow">{kindLabel(data)}</span>
        <span className="area">
          <span className="dot" style={{ background: area.color }} />
          {area.label}
        </span>
      </div>

      <div className="gnode-title">{data.title || "Sem título"}</div>

      {data.tags && data.tags.length > 0 && (
        <div className="gnode-tags">
          {data.tags
            .map((id) => library.find((t) => t.id === id))
            .filter((t): t is Tag => !!t)
            .map((t) => (
              <TagPill key={t.id} tag={t} small />
            ))}
        </div>
      )}

      <NodeBody id={id} data={data} selected={!!selected} />

      {(deadline || data.metric || blocked || (!info && data.status !== "todo")) && (
        <div className="gnode-meta">
          {done && (
            <span className="pill success">
              <Check /> Concluído
            </span>
          )}
          {!info && data.status === "doing" && <span className="pill doing">Em andamento</span>}
          {!info && data.status === "paused" && (
            <span className="pill">
              <Pause /> Pausado
            </span>
          )}
          {blocked && (
            <span className="pill warn" title="Há um pré-requisito ainda não concluído">
              <Lock /> Aguardando
            </span>
          )}
          {deadline && (
            <span className={`pill ${!done && deadline.late ? "late" : !done && deadline.soon ? "warn" : ""}`}>
              <CalendarDays /> {deadline.text}
            </span>
          )}
          {data.metric && (
            <span className="pill" title={data.metric}>
              <Ruler /> {data.metric.length > 22 ? `${data.metric.slice(0, 22)}…` : data.metric}
            </span>
          )}
        </div>
      )}

      {(rolled || (!leaf && done)) && (
        <div className="gnode-progress">
          <div className="track">
            <div
              className="fill"
              style={{
                width: `${Math.round(progress * 100)}%`,
                background: progress >= 1 ? "var(--success)" : area.color,
              }}
            />
          </div>
          <span className="pct">{Math.round(progress * 100)}%</span>
        </div>
      )}

      <Handle className="gnode-handle" type="target" position={Position.Right} />
    </div>
  );
}

export const GoalNode = memo(GoalNodeView);
