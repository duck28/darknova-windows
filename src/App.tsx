import React, { useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api/tauri";
import { ActionDialogs, type ActiveActionModal } from "./components/ActionDialogs";
import { CommandPalette } from "./components/CommandPalette";
import { CommitGraph } from "./components/CommitGraph";
import { DiffViewer } from "./components/DiffViewer";
import { InteractiveRebaseView } from "./components/InteractiveRebaseView";
import { LaunchpadView } from "./components/LaunchpadView";
import { LeftSidebar } from "./components/LeftSidebar";
import { MergeConflictEditor } from "./components/MergeConflictEditor";
import { NewTabView } from "./components/NewTabView";
import { OpenWorkspaceModal } from "./components/OpenWorkspaceModal";
import { PatchModal } from "./components/PatchModal";
import { RightInspector } from "./components/RightInspector";
import { SettingsModal } from "./components/SettingsModal";
import { TabBar } from "./components/TabBar";
import { TerminalDrawer } from "./components/TerminalDrawer";
import { Toolbar } from "./components/Toolbar";
import { WorkspacesView } from "./components/WorkspacesView";
import { useAppStore } from "./store/useAppStore";
import { useRepoStore } from "./store/useRepoStore";

const DEFAULT_LEFT_WIDTH = 240;
const DEFAULT_RIGHT_WIDTH = 350;
const DEFAULT_TERM_HEIGHT = 220;
const MIN_CENTER_WIDTH = 300;
const MIN_LEFT_WIDTH = 155;
const MIN_RIGHT_WIDTH = 230;
const HANDLE_SIZE = 4;

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div
          className="w-full h-full flex flex-col items-center justify-center p-8 gap-3 text-center"
          style={{ backgroundColor: "var(--bg-app)", color: "var(--text-primary)" }}
        >
          <div className="text-base font-semibold" style={{ color: "var(--accent-red)" }}>
            OpenKraken encountered a UI error
          </div>
          <pre
            className="text-xs mono p-3 rounded border max-w-xl overflow-auto selectable"
            style={{
              backgroundColor: "var(--bg-modal)",
              borderColor: "var(--border-default)",
              color: "var(--text-secondary)",
            }}
          >
            {this.state.error.message}
          </pre>
          <button
            onClick={() => this.setState({ error: null })}
            className="gk-btn px-4 py-1.5 text-xs"
            style={{ backgroundColor: "var(--accent-teal)", color: "var(--text-inverse)" }}
          >
            Recover View
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const AppShell: React.FC = () => {
  const {
    loaded,
    mainView,
    activeRepoPath,
    terminalOpen,
    toasts,
    initApp,
    setCommandPaletteOpen,
    setTerminalOpen,
    removeToast,
  } = useAppStore();
  const { centerMode, loadRepo, refreshCore } = useRepoStore();

  const [leftWidth, setLeftWidth] = useState(DEFAULT_LEFT_WIDTH);
  const [rightWidth, setRightWidth] = useState(DEFAULT_RIGHT_WIDTH);
  const [termHeight, setTermHeight] = useState(DEFAULT_TERM_HEIGHT);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [activeDrag, setActiveDrag] = useState<"left" | "right" | "term" | null>(null);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== "undefined" ? window.innerWidth : 1440,
    height: typeof window !== "undefined" ? window.innerHeight : 900,
  }));
  const [actionModal, setActionModal] = useState<ActiveActionModal>(null);

  const dragRef = useRef<"left" | "right" | "term" | null>(null);

  useEffect(() => {
    initApp();
  }, [initApp]);

  useEffect(() => {
    if (activeRepoPath) {
      loadRepo(activeRepoPath);
    }
  }, [activeRepoPath, loadRepo]);

  // Track viewport size for proportional panel clamping
  useEffect(() => {
    const onResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Live file watcher subscription
  useEffect(() => {
    let unlisten: (() => void) | null = null;
    api.onRepoChanged((changedPath) => {
      const current = useRepoStore.getState().repoPath;
      if (current && changedPath === current) {
        refreshCore().catch(() => {});
      }
    }).then((u) => {
      unlisten = u;
    });
    return () => {
      unlisten?.();
    };
  }, [refreshCore]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && (key === "p" || key === "k")) {
        e.preventDefault();
        setCommandPaletteOpen(true);
      } else if (mod && e.key === "`") {
        e.preventDefault();
        setTerminalOpen(!useAppStore.getState().terminalOpen);
      } else if (mod && e.shiftKey && key === "b") {
        e.preventDefault();
        setRightCollapsed((v) => !v);
      } else if (mod && key === "b") {
        e.preventDefault();
        setLeftCollapsed((v) => !v);
      } else if (mod && key === "f" && useAppStore.getState().mainView === "repo") {
        const searchEl = document.getElementById("ok-commit-search") as HTMLInputElement | null;
        if (searchEl) {
          e.preventDefault();
          searchEl.focus();
          searchEl.select();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setCommandPaletteOpen, setTerminalOpen]);

  // Resizable panel mouse handlers
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!dragRef.current) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (dragRef.current === "left") {
        const maxLeft = Math.max(MIN_LEFT_WIDTH, Math.min(420, vw - MIN_CENTER_WIDTH - 240));
        setLeftWidth(Math.max(MIN_LEFT_WIDTH, Math.min(maxLeft, e.clientX)));
      } else if (dragRef.current === "right") {
        const maxRight = Math.max(MIN_RIGHT_WIDTH, Math.min(540, vw - MIN_CENTER_WIDTH - 190));
        setRightWidth(Math.max(MIN_RIGHT_WIDTH, Math.min(maxRight, vw - e.clientX)));
      } else if (dragRef.current === "term") {
        const maxTerm = Math.max(140, Math.floor((vh - 140) * 0.6));
        setTermHeight(Math.max(110, Math.min(maxTerm, vh - e.clientY)));
      }
    };
    const clearDrag = () => {
      dragRef.current = null;
      setActiveDrag(null);
      document.body.style.cursor = "";
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", clearDrag);
    window.addEventListener("blur", clearDrag);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", clearDrag);
      window.removeEventListener("blur", clearDrag);
      document.body.style.cursor = "";
    };
  }, []);

  const startDrag = (kind: "left" | "right" | "term") => {
    dragRef.current = kind;
    setActiveDrag(kind);
    document.body.style.cursor = kind === "term" ? "row-resize" : "col-resize";
  };

  // Compute clamped panel widths so the center canvas never drops below MIN_CENTER_WIDTH
  const { effectiveLeft, effectiveRight, effectiveTermHeight } = useMemo(() => {
    const handleCount = (!leftCollapsed ? 1 : 0) + (!rightCollapsed ? 1 : 0);
    const budget = Math.max(240, viewport.width - MIN_CENTER_WIDTH - handleCount * HANDLE_SIZE);

    let effLeft = leftCollapsed ? 0 : Math.max(MIN_LEFT_WIDTH, leftWidth);
    let effRight = rightCollapsed ? 0 : Math.max(MIN_RIGHT_WIDTH, rightWidth);

    if (!leftCollapsed && !rightCollapsed) {
      if (effLeft + effRight > budget) {
        const minSum = MIN_LEFT_WIDTH + MIN_RIGHT_WIDTH;
        if (budget <= minSum) {
          const ratio = budget / minSum;
          effLeft = Math.max(120, Math.floor(MIN_LEFT_WIDTH * ratio));
          effRight = Math.max(160, budget - effLeft);
        } else {
          const scale = budget / (effLeft + effRight);
          effLeft = Math.max(MIN_LEFT_WIDTH, Math.floor(effLeft * scale));
          effRight = Math.max(MIN_RIGHT_WIDTH, budget - effLeft);
        }
      }
    } else if (!leftCollapsed) {
      effLeft = Math.min(effLeft, Math.max(MIN_LEFT_WIDTH, budget));
    } else if (!rightCollapsed) {
      effRight = Math.min(effRight, Math.max(MIN_RIGHT_WIDTH, budget));
    }

    const effTerm = Math.max(
      110,
      Math.min(termHeight, Math.floor(Math.max(220, viewport.height - 150) * 0.55))
    );

    return {
      effectiveLeft: effLeft,
      effectiveRight: effRight,
      effectiveTermHeight: effTerm,
    };
  }, [viewport.width, viewport.height, leftWidth, rightWidth, termHeight, leftCollapsed, rightCollapsed]);

  if (!loaded) {
    return (
      <div
        className="w-full h-full flex items-center justify-center text-sm"
        style={{ backgroundColor: "var(--bg-app)", color: "var(--text-secondary)" }}
      >
        Loading OpenKraken...
      </div>
    );
  }

  return (
    <div
      className="w-full h-full flex flex-col overflow-hidden"
      style={{ backgroundColor: "var(--bg-app)", color: "var(--text-primary)" }}
    >
      {/* Top Tab Bar */}
      <TabBar />

      {/* Main Action Toolbar */}
      {mainView === "repo" && (
        <Toolbar
          onOpenModal={(type) => setActionModal({ type })}
          leftCollapsed={leftCollapsed}
          rightCollapsed={rightCollapsed}
          onToggleLeft={() => setLeftCollapsed((v) => !v)}
          onToggleRight={() => setRightCollapsed((v) => !v)}
        />
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {mainView === "new-tab" && <NewTabView />}
          {mainView === "launchpad" && <LaunchpadView />}
          {mainView === "workspaces" && <WorkspacesView />}

          {mainView === "repo" && activeRepoPath && (
            <>
              {!leftCollapsed && (
                <>
                  <LeftSidebar width={effectiveLeft} onOpenModal={setActionModal} />
                  <div
                    onMouseDown={() => startDrag("left")}
                    onDoubleClick={() => setLeftWidth(DEFAULT_LEFT_WIDTH)}
                    className={`resize-handle-v ${activeDrag === "left" ? "dragging" : ""}`}
                    title="Drag to resize · Double-click to reset"
                  />
                </>
              )}

              {/* Center Workspace: Commit Graph OR Diff/Conflict/Rebase Overlay */}
              <main className="flex-1 min-w-0 h-full flex overflow-hidden">
                {centerMode === "graph" && <CommitGraph onOpenModal={setActionModal} />}
                {(centerMode === "diff" || centerMode === "blame" || centerMode === "history") && (
                  <DiffViewer />
                )}
                {centerMode === "conflict" && <MergeConflictEditor />}
                {centerMode === "rebase" && <InteractiveRebaseView />}
              </main>

              {!rightCollapsed && (
                <>
                  <div
                    onMouseDown={() => startDrag("right")}
                    onDoubleClick={() => setRightWidth(DEFAULT_RIGHT_WIDTH)}
                    className={`resize-handle-v ${activeDrag === "right" ? "dragging" : ""}`}
                    title="Drag to resize · Double-click to reset"
                  />
                  <RightInspector width={effectiveRight} />
                </>
              )}
            </>
          )}
        </div>

        {/* Bottom Dockable Terminal Drawer */}
        {terminalOpen && (
          <>
            <div
              onMouseDown={() => startDrag("term")}
              onDoubleClick={() => setTermHeight(DEFAULT_TERM_HEIGHT)}
              className={`resize-handle-h ${activeDrag === "term" ? "dragging" : ""}`}
              title="Drag to resize · Double-click to reset"
            />
            <TerminalDrawer height={effectiveTermHeight} />
          </>
        )}
      </div>

      {/* Modals & Overlays */}
      <ActionDialogs modal={actionModal} onClose={() => setActionModal(null)} />
      <SettingsModal />
      <OpenWorkspaceModal />
      <PatchModal />
      <CommandPalette />

      {/* Toast Notifications */}
      <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 pointer-events-none max-w-[calc(100vw-2rem)]">
        {toasts.map((t) => (
          <div
            key={t.id}
            onClick={() => removeToast(t.id)}
            className="ok-animate-in pointer-events-auto px-3.5 py-2 rounded-md border text-xs font-medium max-w-sm cursor-pointer break-words"
            style={{
              backgroundColor: "var(--bg-modal)",
              borderColor:
                t.kind === "error"
                  ? "var(--accent-red)"
                  : t.kind === "success"
                  ? "var(--accent-green)"
                  : "var(--accent-teal)",
              color: "var(--text-primary)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
};

export const App: React.FC = () => (
  <ErrorBoundary>
    <AppShell />
  </ErrorBoundary>
);

export default App;
