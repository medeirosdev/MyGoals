import { Map as MapIcon, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useProviders } from "../ai";
import { AREA_ORDER, AREAS } from "../constants";
import { isTauri } from "../persist";
import { useActiveBoard, useStore } from "../store";
import type { AiProvider } from "../types";

export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.6" opacity="0.45" />
      <circle cx="12" cy="12" r="5.5" stroke="currentColor" strokeWidth="1.6" opacity="0.75" />
      <circle cx="12" cy="12" r="1.9" fill="currentColor" />
      <path d="M3.5 20.5 L9.5 14.5" stroke="#f7f8f8" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function Sidebar() {
  const boards = useStore((s) => s.boards);
  const activeId = useStore((s) => s.activeBoardId);
  const switchBoard = useStore((s) => s.switchBoard);
  const createBoard = useStore((s) => s.createBoard);
  const renameBoard = useStore((s) => s.renameBoard);
  const deleteBoard = useStore((s) => s.deleteBoard);
  const areaFilter = useStore((s) => s.areaFilter);
  const tagFilter = useStore((s) => s.tagFilter);
  const setTagFilter = useStore((s) => s.setTagFilter);
  const tags = useStore((s) => s.tags);
  const setAreaFilter = useStore((s) => s.setAreaFilter);
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const board = useActiveBoard();

  const [editing, setEditing] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const providers = useProviders((s) => s.list);
  const loadProviders = useProviders((s) => s.load);

  useEffect(loadProviders, [loadProviders]);

  const counts = new Map<string, number>();
  const tagCounts = new Map<string, number>();
  board.nodes.forEach((n) => {
    counts.set(n.data.area, (counts.get(n.data.area) ?? 0) + 1);
    n.data.tags?.forEach((t) => tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1));
  });

  const current = providers?.find((p) => p.id === settings.aiProvider);
  const statusColor =
    settings.aiProvider === "none" ? "var(--ink-tertiary)" : current?.available ? "var(--success)" : "var(--warning)";
  const statusText =
    settings.aiProvider === "none"
      ? "Assistente desligado"
      : !isTauri()
        ? "Disponível só no app"
        : providers === null
          ? "Verificando…"
          : current?.available
            ? `${current.label} pronto`
            : `${settings.aiProvider} não encontrado`;

  return (
    <aside className="sidebar">
      <div className="brand">
        <BrandMark />
        <span className="brand-name">MyGoals</span>
      </div>

      <div className="side-section">
        <div className="side-head">
          <span className="eyebrow">Mapas</span>
          <button
            className="icon-btn"
            title="Novo mapa (ex.: um plano alternativo de vida)"
            onClick={() => {
              createBoard("Novo mapa");
              setTimeout(() => setEditing(useStore.getState().activeBoardId), 0);
            }}
          >
            <Plus />
          </button>
        </div>
        {boards.map((b) => (
          <div
            key={b.id}
            className={`side-item ${b.id === activeId ? "active" : ""}`}
            role="button"
            tabIndex={0}
            onClick={() => b.id !== activeId && switchBoard(b.id)}
            onDoubleClick={() => setEditing(b.id)}
          >
            <MapIcon />
            {editing === b.id ? (
              <input
                className="side-rename"
                autoFocus
                defaultValue={b.name}
                onFocus={(e) => e.target.select()}
                onClick={(e) => e.stopPropagation()}
                onBlur={(e) => {
                  renameBoard(b.id, e.target.value.trim() || b.name);
                  setEditing(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                  if (e.key === "Escape") setEditing(null);
                }}
              />
            ) : confirmDel === b.id ? (
              <>
                <span className="label" style={{ color: "var(--danger)" }}>
                  Excluir mapa?
                </span>
                <button
                  className="btn btn-sm btn-danger"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteBoard(b.id);
                    setConfirmDel(null);
                  }}
                >
                  Sim
                </button>
                <button
                  className="btn btn-sm btn-ghost"
                  onClick={(e) => {
                    e.stopPropagation();
                    setConfirmDel(null);
                  }}
                >
                  Não
                </button>
              </>
            ) : (
              <>
                <span className="label">{b.name}</span>
                <span className="hover-actions">
                  <button
                    className="icon-btn"
                    title="Renomear"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditing(b.id);
                    }}
                  >
                    <Pencil />
                  </button>
                  <button
                    className="icon-btn"
                    title="Excluir"
                    onClick={(e) => {
                      e.stopPropagation();
                      setConfirmDel(b.id);
                    }}
                  >
                    <Trash2 />
                  </button>
                </span>
                <span className="count">{b.nodes.length || ""}</span>
              </>
            )}
          </div>
        ))}
      </div>

      <div className="side-section grow">
        <div className="side-head">
          <span className="eyebrow">Áreas da vida</span>
          {areaFilter && (
            <button className="btn btn-sm btn-ghost" onClick={() => setAreaFilter(null)}>
              Mostrar todas
            </button>
          )}
        </div>
        {AREA_ORDER.map((a) => (
          <button
            key={a}
            className={`side-item ${areaFilter === a ? "active" : ""} ${areaFilter && areaFilter !== a ? "dimmed" : ""}`}
            onClick={() => setAreaFilter(areaFilter === a ? null : a)}
            title="Destacar esta área no mapa"
          >
            <span className="dot" style={{ background: AREAS[a].color }} />
            <span className="label">{AREAS[a].label}</span>
            <span className="count">{counts.get(a) || ""}</span>
          </button>
        ))}

        <div className="side-head" style={{ marginTop: 16 }}>
          <span className="eyebrow">Tags</span>
          {tagFilter && (
            <button className="btn btn-sm btn-ghost" onClick={() => setTagFilter(null)}>
              Mostrar todas
            </button>
          )}
        </div>
        {tags.length === 0 && (
          <span className="side-empty">Adicione tags nos detalhes de um card, como “Precisa de Pós”.</span>
        )}
        {tags.map((t) => (
          <button
            key={t.id}
            className={`side-item ${tagFilter === t.id ? "active" : ""} ${tagFilter && tagFilter !== t.id ? "dimmed" : ""}`}
            onClick={() => setTagFilter(tagFilter === t.id ? null : t.id)}
            title="Destacar os cards com esta tag"
          >
            <span className="dot tag-dot" style={{ background: t.color }} />
            <span className="label">{t.name}</span>
            <span className="count">{tagCounts.get(t.id) || ""}</span>
          </button>
        ))}
      </div>

      <div className="side-footer">
        <span className="eyebrow" style={{ padding: "0 4px" }}>
          Assistente
        </span>
        <select
          className="select"
          value={settings.aiProvider}
          onChange={(e) => setSettings({ aiProvider: e.target.value as AiProvider })}
        >
          <option value="claude">Claude CLI</option>
          <option value="agy">Antigravity (agy)</option>
          <option value="none">Desligado</option>
        </select>
        <span className="ai-status">
          <span className="dot" style={{ background: statusColor }} />
          {statusText}
        </span>
      </div>
    </aside>
  );
}
