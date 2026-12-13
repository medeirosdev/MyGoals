import { ReactFlowProvider } from "@xyflow/react";
import { PanelRight, Redo2, Sparkles, SquarePen, Undo2, X } from "lucide-react";
import { useEffect, useMemo } from "react";
import { AiPanel } from "./components/AiPanel";
import { Canvas, PALETTE } from "./components/Canvas";
import { DerivedContext } from "./components/GoalNode";
import { Inspector } from "./components/Inspector";
import { Sidebar } from "./components/Sidebar";
import { derive } from "./graph";
import { useCanvasActions, useToast } from "./hooks";
import { loadAppData, saveAppData } from "./persist";
import { useActiveBoard, useStore } from "./store";

export default function App() {
  const loaded = useStore((s) => s.loaded);
  const hydrate = useStore((s) => s.hydrate);

  useEffect(() => {
    loadAppData()
      .then(hydrate)
      .catch((e) => {
        console.error("[MyGoals] falha ao carregar", e);
        hydrate(null);
      });
  }, [hydrate]);

  useAutosave();

  if (!loaded) return <div className="boot">Carregando…</div>;

  return (
    <ReactFlowProvider>
      <Shell />
    </ReactFlowProvider>
  );
}

/** Salva automaticamente (com debounce) sempre que os dados mudam. */
function useAutosave() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const flush = () => {
      const s = useStore.getState();
      if (!s.loaded) return;
      saveAppData(s.toAppData()).catch((e) => {
        console.error("[MyGoals] falha ao salvar", e);
        useToast.getState().show("Não foi possível salvar. Veja o console.");
      });
    };
    const unsub = useStore.subscribe((s, prev) => {
      if (!s.loaded) return;
      if (
        s.boards === prev.boards &&
        s.settings === prev.settings &&
        s.activeBoardId === prev.activeBoardId &&
        s.tags === prev.tags
      )
        return;
      clearTimeout(timer);
      timer = setTimeout(flush, 500);
    });
    const onUnload = () => flush();
    window.addEventListener("beforeunload", onUnload);
    return () => {
      unsub();
      clearTimeout(timer);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, []);
}

const isTyping = (el: EventTarget | null) => {
  const t = el as HTMLElement | null;
  return !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
};

function Shell() {
  const board = useActiveBoard();
  const rightPanel = useStore((s) => s.rightPanel);
  const setRightPanel = useStore((s) => s.setRightPanel);
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const toast = useToast((s) => s.text);
  const { addAtCenter, addChild, organize, fit } = useCanvasActions();

  const derived = useMemo(() => derive(board.nodes, board.edges), [board.nodes, board.edges]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        if (isTyping(e.target)) return;
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && e.key.toLowerCase() === "y") {
        if (isTyping(e.target)) return;
        e.preventDefault();
        redo();
        return;
      }
      if (mod && e.key.toLowerCase() === "a" && !isTyping(e.target)) {
        e.preventDefault();
        useStore.getState().selectAll();
        return;
      }
      if (mod && e.key.toLowerCase() === "d" && !isTyping(e.target)) {
        e.preventDefault();
        useStore.getState().duplicateSelection();
        return;
      }
      if (mod && e.key === "j") {
        e.preventDefault();
        const s = useStore.getState();
        s.setRightPanel(s.rightPanel === "ai" ? null : "ai");
        return;
      }
      if (mod || e.altKey || isTyping(e.target)) return;

      const s = useStore.getState();
      const b = s.boards.find((x) => x.id === s.activeBoardId);
      if (e.key === "Tab") {
        const sel = b?.nodes.filter((n) => n.selected) ?? [];
        if (sel.length === 1) {
          e.preventDefault();
          addChild(sel[0].id);
        }
        return;
      }
      if (e.key === "Escape") {
        s.select(null);
        return;
      }
      const k = e.key.toUpperCase();
      if (k === "L") return organize();
      if (k === "F") return void fit();
      const item = PALETTE.find((p) => p.key === k);
      if (item) {
        e.preventDefault();
        addAtCenter(item.kind, item.horizon);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo, addAtCenter, addChild, organize, fit]);

  const total = board.nodes.length;
  const doneCount = board.nodes.filter((n) => n.data.status === "done").length;

  return (
    <DerivedContext.Provider value={derived}>
      <div className="app">
        <Sidebar />

        <main className="main">
          <div className="topbar">
            <span className="topbar-title">{board.name}</span>
            {total > 0 && (
              <span className="topbar-sub">
                {total} {total === 1 ? "item" : "itens"} · {doneCount} concluído{doneCount === 1 ? "" : "s"}
              </span>
            )}
            <span className="spacer" />
            <button className="icon-btn" title="Desfazer (Ctrl+Z)" disabled={!canUndo} onClick={undo}>
              <Undo2 />
            </button>
            <button className="icon-btn" title="Refazer (Ctrl+Shift+Z)" disabled={!canRedo} onClick={redo}>
              <Redo2 />
            </button>
            <span className="sep" />
            <button
              className={`btn btn-ghost ${rightPanel === "details" ? "active" : ""}`}
              onClick={() => setRightPanel(rightPanel === "details" ? null : "details")}
            >
              <PanelRight /> Detalhes
            </button>
            <button
              className={`btn ${rightPanel === "ai" ? "btn-ghost active" : ""}`}
              onClick={() => setRightPanel(rightPanel === "ai" ? null : "ai")}
              title="Assistente de IA (Ctrl+J)"
            >
              <Sparkles /> Assistente
            </button>
          </div>
          <Canvas />
        </main>

        {rightPanel && (
          <aside className="panel">
            <div className="panel-tabs">
              <button className={`tab ${rightPanel === "details" ? "active" : ""}`} onClick={() => setRightPanel("details")}>
                <SquarePen /> Detalhes
              </button>
              <button className={`tab ${rightPanel === "ai" ? "active" : ""}`} onClick={() => setRightPanel("ai")}>
                <Sparkles /> Assistente
              </button>
              <span className="spacer" />
              <button className="icon-btn" title="Fechar painel" onClick={() => setRightPanel(null)}>
                <X />
              </button>
            </div>
            {rightPanel === "details" ? <Inspector /> : <AiPanel />}
          </aside>
        )}

        {toast && <div className="toast">{toast}</div>}
      </div>
    </DerivedContext.Provider>
  );
}
