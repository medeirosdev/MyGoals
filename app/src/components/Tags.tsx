import { Check, Plus, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { MAX_TAGS, TAG_COLORS } from "../constants";
import { useStore } from "../store";
import type { GoalNode, Tag } from "../types";

/** Fundo e borda translúcidos na cor da tag; texto clareado para ler bem no escuro. */
export function tagStyle(color: string): React.CSSProperties {
  return {
    background: `${color}26`,
    borderColor: `${color}55`,
    color: `color-mix(in srgb, ${color} 62%, white)`,
  };
}

export function TagPill({ tag, small }: { tag: Tag; small?: boolean }) {
  return (
    <span className={`tag ${small ? "tag-sm" : ""}`} style={tagStyle(tag.color)} title={tag.name}>
      {tag.name}
    </span>
  );
}

function Swatches({ value, onPick }: { value: string; onPick: (c: string) => void }) {
  return (
    <div className="swatches">
      {TAG_COLORS.map((c) => (
        <button
          key={c}
          className={`swatch ${value === c ? "on" : ""}`}
          style={{ background: c }}
          title="Escolher cor"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onPick(c)}
        >
          {value === c && <Check strokeWidth={3} />}
        </button>
      ))}
    </div>
  );
}

/** Seletor de tags do inspetor: escolher existentes, criar novas e editar. */
export function TagPicker({ node }: { node: GoalNode }) {
  const tags = useStore((s) => s.tags);
  const createTag = useStore((s) => s.createTag);
  const toggle = useStore((s) => s.toggleNodeTag);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [newColor, setNewColor] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const selectedIds = node.data.tags ?? [];
  const selected = selectedIds.map((id) => tags.find((t) => t.id === id)).filter((t): t is Tag => !!t);
  const full = selected.length >= MAX_TAGS;

  const q = query.trim().toLowerCase();
  const options = tags.filter((t) => !selectedIds.includes(t.id) && (!q || t.name.toLowerCase().includes(q)));
  const exact = tags.some((t) => t.name.toLowerCase() === q);
  const nextColor = newColor ?? TAG_COLORS[tags.length % TAG_COLORS.length];

  // fecha o menu ao clicar fora
  useEffect(() => {
    if (!open && !editing) return;
    const onDown = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) {
        setOpen(false);
        setEditing(null);
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [open, editing]);

  // trocar de card fecha tudo
  useEffect(() => {
    setOpen(false);
    setEditing(null);
    setQuery("");
  }, [node.id]);

  const add = (id: string) => {
    toggle(node.id, id);
    setQuery("");
    setNewColor(null);
  };

  const create = () => {
    if (!q || full) return;
    add(createTag(query, nextColor));
  };

  return (
    <div className="field" ref={boxRef}>
      <div className="field-label">
        <span className="eyebrow">Tags</span>
        <span className="field-hint">
          {selected.length}/{MAX_TAGS}
        </span>
      </div>

      <div className={`tag-box ${open ? "focus" : ""}`} onClick={() => !full && setOpen(true)}>
        {selected.map((t) => (
          <span key={t.id} className="tag tag-edit" style={tagStyle(t.color)}>
            <button
              className="tag-name"
              title="Editar tag"
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                setEditing(editing === t.id ? null : t.id);
              }}
            >
              {t.name}
            </button>
            <button
              className="tag-x"
              title="Tirar deste card"
              onClick={(e) => {
                e.stopPropagation();
                toggle(node.id, t.id);
                if (editing === t.id) setEditing(null);
              }}
            >
              <X />
            </button>
          </span>
        ))}
        {!full ? (
          <input
            className="tag-input"
            value={query}
            placeholder={selected.length ? "Mais uma…" : 'Ex.: "Precisa de Pós"'}
            onFocus={() => {
              setOpen(true);
              setEditing(null);
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                const match = tags.find((t) => t.name.toLowerCase() === q && !selectedIds.includes(t.id));
                if (match) add(match.id);
                else if (!exact) create();
              } else if (e.key === "Escape") {
                setOpen(false);
                (e.target as HTMLInputElement).blur();
              } else if (e.key === "Backspace" && !query && selected.length) {
                toggle(node.id, selected[selected.length - 1].id);
              }
            }}
          />
        ) : (
          <span className="field-hint" style={{ padding: "0 4px" }}>
            Máximo de {MAX_TAGS} tags
          </span>
        )}
      </div>

      {open && !full && (options.length > 0 || (q && !exact)) && (
        <div className="tag-menu">
          {options.slice(0, 8).map((t) => (
            <button key={t.id} className="tag-option" onMouseDown={(e) => e.preventDefault()} onClick={() => add(t.id)}>
              <span className="dot" style={{ background: t.color }} />
              {t.name}
            </button>
          ))}
          {q && !exact && (
            <div className="tag-create">
              <button className="tag-option" onMouseDown={(e) => e.preventDefault()} onClick={create}>
                <Plus /> Criar <TagPill tag={{ id: "", name: query.trim(), color: nextColor }} small />
              </button>
              <Swatches value={nextColor} onPick={setNewColor} />
            </div>
          )}
        </div>
      )}

      {editing && <TagEditor key={editing} tagId={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

/** Editar uma tag vale para todos os cards que a usam. */
function TagEditor({ tagId, onClose }: { tagId: string; onClose: () => void }) {
  const tag = useStore((s) => s.tags.find((t) => t.id === tagId));
  const updateTag = useStore((s) => s.updateTag);
  const deleteTag = useStore((s) => s.deleteTag);
  const usage = useStore((s) => s.boards.reduce((n, b) => n + b.nodes.filter((x) => x.data.tags?.includes(tagId)).length, 0));
  const [confirm, setConfirm] = useState(false);
  if (!tag) return null;

  return (
    <div className="tag-menu tag-editor">
      <input
        className="input"
        value={tag.name}
        autoFocus
        onChange={(e) => updateTag(tag.id, { name: e.target.value })}
        onBlur={(e) => !e.target.value.trim() && updateTag(tag.id, { name: "Sem nome" })}
        onKeyDown={(e) => (e.key === "Enter" || e.key === "Escape") && onClose()}
      />
      <Swatches value={tag.color} onPick={(color) => updateTag(tag.id, { color })} />
      <div className="tag-editor-foot">
        <span className="field-hint">
          Usada em {usage} {usage === 1 ? "card" : "cards"}. Mudanças valem para todos.
        </span>
        {confirm ? (
          <span style={{ display: "flex", gap: 4 }}>
            <button className="btn btn-sm btn-danger" onClick={() => deleteTag(tag.id)}>
              Excluir de todos
            </button>
            <button className="btn btn-sm btn-ghost" onClick={() => setConfirm(false)}>
              Não
            </button>
          </span>
        ) : (
          <button className="icon-btn" title="Excluir tag" onClick={() => setConfirm(true)}>
            <Trash2 />
          </button>
        )}
      </div>
    </div>
  );
}
