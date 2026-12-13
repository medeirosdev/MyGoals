import { addEdge, type Connection, type EdgeChangeset, type NodeChangeset, type Viewport } from "@xyflow/react";
import { nanoid } from "nanoid";
import { create } from "zustand";
import { defaultData, MAX_TAGS, TAG_COLORS } from "./constants";
import { avoidOverlaps, mirrorX } from "./graph";
import type {
  AppData,
  AreaId,
  Board,
  EdgeKind,
  GoalData,
  GoalEdge,
  GoalNode,
  Horizon,
  LinkData,
  ListItem,
  NodeKind,
  Settings,
  Tag,
} from "./types";

interface Snapshot {
  nodes: GoalNode[];
  edges: GoalEdge[];
}

export type RightPanel = "details" | "ai" | null;

interface State {
  loaded: boolean;
  boards: Board[];
  activeBoardId: string;
  settings: Settings;

  past: Snapshot[];
  future: Snapshot[];

  rightPanel: RightPanel;
  areaFilter: AreaId | null;
  tagFilter: string | null;
  tags: Tag[];

  // ciclo de vida
  hydrate: (data: AppData | null) => void;
  toAppData: () => AppData;

  // canvas
  onNodesChange: (changes: NodeChangeset<GoalNode>) => void;
  onEdgesChange: (changes: EdgeChangeset<GoalEdge>) => void;
  connect: (c: Connection, kind?: EdgeKind) => void;
  addNode: (opts: {
    kind: NodeKind;
    horizon?: Horizon;
    position: { x: number; y: number };
    patch?: Partial<GoalData>;
    connectTo?: string;
    edgeKind?: EdgeKind;
    select?: boolean;
  }) => string;
  updateNode: (id: string, patch: Partial<GoalData>) => void;
  updateEdge: (id: string, patch: Partial<LinkData>) => void;
  /** Altera os itens de uma lista. `record` = registrar no desfazer. */
  updateItems: (nodeId: string, fn: (items: ListItem[]) => ListItem[], record?: boolean) => void;
  updateMany: (ids: string[], patch: Partial<GoalData>) => void;
  selectAll: () => void;
  duplicateSelection: () => void;
  removeElements: (nodeIds: string[], edgeIds: string[]) => void;
  setPositions: (nodes: GoalNode[]) => void;
  insertMany: (nodes: GoalNode[], edges: GoalEdge[]) => void;
  select: (id: string | null) => void;
  setViewport: (v: Viewport) => void;

  // histórico
  snapshot: () => void;
  undo: () => void;
  redo: () => void;

  // mapas
  createBoard: (name: string) => void;
  renameBoard: (id: string, name: string) => void;
  deleteBoard: (id: string) => void;
  switchBoard: (id: string) => void;

  // ui
  setRightPanel: (p: RightPanel) => void;
  setAreaFilter: (a: AreaId | null) => void;
  setTagFilter: (id: string | null) => void;

  // tags
  createTag: (name: string, color?: string) => string;
  updateTag: (id: string, patch: Partial<Omit<Tag, "id">>) => void;
  deleteTag: (id: string) => void;
  toggleNodeTag: (nodeId: string, tagId: string) => void;
  setSettings: (s: Partial<Settings>) => void;
}

const now = () => new Date().toISOString();

export const newBoard = (name: string): Board => ({
  id: nanoid(8),
  name,
  nodes: [],
  edges: [],
  createdAt: now(),
  updatedAt: now(),
});

export const makeEdge = (source: string, target: string, kind: EdgeKind = "contributes", label = ""): GoalEdge => ({
  id: `e-${nanoid(8)}`,
  source,
  target,
  type: "link",
  data: { kind, label },
});

export const makeNode = (
  kind: NodeKind,
  position: { x: number; y: number },
  horizon: Horizon = "mid",
  patch: Partial<GoalData> = {},
): GoalNode => ({
  id: `n-${nanoid(8)}`,
  type: "goal",
  position,
  data: { ...defaultData(kind, horizon), ...patch },
});

const HISTORY_LIMIT = 80;
/** Apagar um nó dispara mudanças em nós e ligações ao mesmo tempo: vira um único passo de desfazer. */
let lastSnapshotAt = 0;

export const useStore = create<State>((set, get) => {
  /** Aplica uma alteração ao mapa ativo. */
  const patchBoard = (fn: (b: Board) => Partial<Board>) =>
    set((s) => ({
      boards: s.boards.map((b) => (b.id === s.activeBoardId ? { ...b, ...fn(b), updatedAt: now() } : b)),
    }));

  const active = () => {
    const s = get();
    return s.boards.find((b) => b.id === s.activeBoardId) ?? s.boards[0];
  };

  return {
    loaded: false,
    boards: [],
    activeBoardId: "",
    settings: { aiProvider: "claude", aiModel: "" },
    past: [],
    future: [],
    rightPanel: null,
    areaFilter: null,
    tagFilter: null,
    tags: [],

    hydrate: (loadedData) => {
      if (loadedData) {
        // v1 tinha a visão à direita: espelha para o destino ficar à esquerda.
        const data: AppData =
          loadedData.version === 1
            ? {
                ...loadedData,
                version: 2,
                boards: loadedData.boards.map((b) => ({ ...b, nodes: mirrorX(b.nodes), viewport: undefined })),
              }
            : loadedData;
        const activeBoardId = data.boards.some((b) => b.id === data.activeBoardId)
          ? data.activeBoardId
          : data.boards[0].id;
        set({
          loaded: true,
          boards: data.boards,
          activeBoardId,
          tags: data.tags ?? [],
          settings: { aiProvider: "claude", aiModel: "", ...(data.settings as Partial<Settings> | undefined) },
        });
      } else {
        const b = newBoard("Minha vida");
        set({ loaded: true, boards: [b], activeBoardId: b.id });
      }
    },

    toAppData: () => {
      const s = get();
      return {
        version: 2,
        activeBoardId: s.activeBoardId,
        settings: s.settings,
        tags: s.tags,
        // seleção e medidas são estado de tela: não precisam ir para o arquivo
        boards: s.boards.map((b) => ({
          ...b,
          nodes: b.nodes.map(({ selected: _s, dragging: _d, measured: _m, ...n }) => n),
          edges: b.edges.map(({ selected: _s, ...e }) => e),
        })),
      };
    },

    onNodesChange: (changes) => {
      if (changes.getByType("remove").length > 0) get().snapshot();
      patchBoard((b) => ({ nodes: changes.applyTo(b.nodes) }));
      const sel = changes.getByType("select");
      if (sel.some((c) => c.selected) && get().rightPanel === null) set({ rightPanel: "details" });
    },

    onEdgesChange: (changes) => {
      if (changes.getByType("remove").length > 0) get().snapshot();
      patchBoard((b) => ({ edges: changes.applyTo(b.edges) }));
      const sel = changes.getByType("select");
      if (sel.some((c) => c.selected) && get().rightPanel === null) set({ rightPanel: "details" });
    },

    connect: (c, kind = "contributes") => {
      if (!c.source || !c.target || c.source === c.target) return;
      get().snapshot();
      patchBoard((b) => ({
        edges: addEdge<GoalEdge>({ ...makeEdge(c.source, c.target, kind), ...c } as GoalEdge, b.edges),
      }));
    },

    addNode: ({ kind, horizon = "mid", position, patch, connectTo, edgeKind = "contributes", select = true }) => {
      get().snapshot();
      const [node] = avoidOverlaps([makeNode(kind, position, horizon, patch)], active()?.nodes ?? []);
      if (select) node.selected = true;
      patchBoard((b) => ({
        nodes: [...b.nodes.map((n) => (select && n.selected ? { ...n, selected: false } : n)), node],
        edges: connectTo
          ? [...b.edges.map((e) => (e.selected ? { ...e, selected: false } : e)), makeEdge(node.id, connectTo, edgeKind)]
          : b.edges,
      }));
      if (select) set({ rightPanel: get().rightPanel ?? "details" });
      return node.id;
    },

    updateNode: (id, patch) =>
      patchBoard((b) => ({
        nodes: b.nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)),
      })),

    updateItems: (nodeId, fn, record = true) => {
      const node = active()?.nodes.find((n) => n.id === nodeId);
      if (!node) return;
      if (record) get().snapshot();
      get().updateNode(nodeId, { items: fn(node.data.items ?? []) });
    },

    updateMany: (ids, patch) => {
      get().snapshot();
      const set_ = new Set(ids);
      patchBoard((b) => ({
        nodes: b.nodes.map((n) => (set_.has(n.id) ? { ...n, data: { ...n.data, ...patch } } : n)),
      }));
    },

    selectAll: () =>
      patchBoard((b) => ({
        nodes: b.nodes.map((n) => (n.selected ? n : { ...n, selected: true })),
        edges: b.edges.map((e) => (e.selected ? { ...e, selected: false } : e)),
      })),

    /** Duplica os cards selecionados (e as ligações entre eles), deslocados um pouco. */
    duplicateSelection: () => {
      const b = active();
      const chosen = b?.nodes.filter((n) => n.selected) ?? [];
      if (!b || chosen.length === 0) return;
      get().snapshot();
      const ids = new Map(chosen.map((n) => [n.id, `n-${nanoid(8)}`]));
      const copies: GoalNode[] = chosen.map((n) => ({
        ...n,
        id: ids.get(n.id)!,
        position: { x: n.position.x + 40, y: n.position.y + 40 },
        selected: true,
        data: {
          ...n.data,
          items: n.data.items?.map((i) => ({ ...i, id: nanoid(6) })),
        },
      }));
      const edgeCopies = b.edges
        .filter((e) => ids.has(e.source) && ids.has(e.target))
        .map((e) => ({ ...e, id: `e-${nanoid(8)}`, source: ids.get(e.source)!, target: ids.get(e.target)!, selected: false }));
      patchBoard((bb) => ({
        nodes: [...bb.nodes.map((n) => (n.selected ? { ...n, selected: false } : n)), ...copies],
        edges: [...bb.edges.map((e) => (e.selected ? { ...e, selected: false } : e)), ...edgeCopies],
      }));
    },

    updateEdge: (id, patch) =>
      patchBoard((b) => ({
        edges: b.edges.map((e) =>
          e.id === id ? { ...e, data: { kind: "contributes", label: "", ...e.data, ...patch } } : e,
        ),
      })),

    removeElements: (nodeIds, edgeIds) => {
      get().snapshot();
      const ns = new Set(nodeIds);
      const es = new Set(edgeIds);
      patchBoard((b) => ({
        nodes: b.nodes.filter((n) => !ns.has(n.id)),
        edges: b.edges.filter((e) => !es.has(e.id) && !ns.has(e.source) && !ns.has(e.target)),
      }));
    },

    setPositions: (nodes) => {
      get().snapshot();
      const pos = new Map(nodes.map((n) => [n.id, n.position]));
      patchBoard((b) => ({ nodes: b.nodes.map((n) => (pos.has(n.id) ? { ...n, position: pos.get(n.id)! } : n)) }));
    },

    insertMany: (nodes, edges) => {
      get().snapshot();
      patchBoard((b) => ({ nodes: [...b.nodes, ...avoidOverlaps(nodes, b.nodes)], edges: [...b.edges, ...edges] }));
    },

    select: (id) =>
      patchBoard((b) => ({
        nodes: b.nodes.map((n) => ({ ...n, selected: n.id === id })),
        edges: b.edges.map((e) => (e.selected ? { ...e, selected: false } : e)),
      })),

    setViewport: (viewport) =>
      set((s) => ({ boards: s.boards.map((b) => (b.id === s.activeBoardId ? { ...b, viewport } : b)) })),

    snapshot: () => {
      const b = active();
      if (!b) return;
      const t = Date.now();
      if (t - lastSnapshotAt < 80) return;
      lastSnapshotAt = t;
      set((s) => ({ past: [...s.past.slice(-HISTORY_LIMIT + 1), { nodes: b.nodes, edges: b.edges }], future: [] }));
    },

    undo: () => {
      const { past } = get();
      const b = active();
      if (!b || past.length === 0) return;
      const prev = past[past.length - 1];
      set((s) => ({ past: s.past.slice(0, -1), future: [{ nodes: b.nodes, edges: b.edges }, ...s.future] }));
      patchBoard(() => prev);
    },

    redo: () => {
      const { future } = get();
      const b = active();
      if (!b || future.length === 0) return;
      const next = future[0];
      set((s) => ({ future: s.future.slice(1), past: [...s.past, { nodes: b.nodes, edges: b.edges }] }));
      patchBoard(() => next);
    },

    createBoard: (name) => {
      const b = newBoard(name);
      set((s) => ({ boards: [...s.boards, b], activeBoardId: b.id, past: [], future: [] }));
    },

    renameBoard: (id, name) =>
      set((s) => ({ boards: s.boards.map((b) => (b.id === id ? { ...b, name, updatedAt: now() } : b)) })),

    deleteBoard: (id) =>
      set((s) => {
        const boards = s.boards.filter((b) => b.id !== id);
        if (boards.length === 0) boards.push(newBoard("Minha vida"));
        const activeBoardId = s.activeBoardId === id ? boards[0].id : s.activeBoardId;
        return { boards, activeBoardId, past: [], future: [] };
      }),

    switchBoard: (id) => set({ activeBoardId: id, past: [], future: [], areaFilter: null, tagFilter: null }),

    setRightPanel: (rightPanel) => set({ rightPanel }),
    setAreaFilter: (areaFilter) => set({ areaFilter }),
    setTagFilter: (tagFilter) => set({ tagFilter }),

    createTag: (name, color) => {
      const s = get();
      const existing = s.tags.find((t) => t.name.toLowerCase() === name.trim().toLowerCase());
      if (existing) return existing.id;
      const tag: Tag = {
        id: `t-${nanoid(6)}`,
        name: name.trim(),
        color: color ?? TAG_COLORS[s.tags.length % TAG_COLORS.length],
      };
      set({ tags: [...s.tags, tag] });
      return tag.id;
    },

    updateTag: (id, patch) => set((s) => ({ tags: s.tags.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),

    /** Remove a tag da biblioteca e de todos os cards, em todos os mapas. */
    deleteTag: (id) =>
      set((s) => ({
        tags: s.tags.filter((t) => t.id !== id),
        tagFilter: s.tagFilter === id ? null : s.tagFilter,
        boards: s.boards.map((b) =>
          b.nodes.some((n) => n.data.tags?.includes(id))
            ? {
                ...b,
                nodes: b.nodes.map((n) =>
                  n.data.tags?.includes(id) ? { ...n, data: { ...n.data, tags: n.data.tags.filter((t) => t !== id) } } : n,
                ),
              }
            : b,
        ),
      })),

    toggleNodeTag: (nodeId, tagId) => {
      const node = active()?.nodes.find((n) => n.id === nodeId);
      if (!node) return;
      const current = node.data.tags ?? [];
      const has = current.includes(tagId);
      if (!has && current.length >= MAX_TAGS) return;
      get().snapshot();
      get().updateNode(nodeId, { tags: has ? current.filter((t) => t !== tagId) : [...current, tagId] });
    },
    setSettings: (s) => set((st) => ({ settings: { ...st.settings, ...s } })),
  };
});

/** Mapa ativo (com fallback seguro). */
export const useActiveBoard = () =>
  useStore((s) => s.boards.find((b) => b.id === s.activeBoardId) ?? s.boards[0]);
