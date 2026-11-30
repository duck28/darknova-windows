import React, { useEffect, useRef, useState } from "react";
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

  const [leftWidth, setLeftWidth] = useState(240);
  const [rightWidth, setRightWidth] = useState(350);
  const [termHeight, setTermHeight] = useState(220);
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
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "p" || e.key.toLowerCase() === "k")) {
        e.preventDefault();
        setCommandPaletteOpen(true);
      } else if ((e.ctrlKey || e.metaKey) && e.key === "`") {
        e.preventDefault();
        setTerminalOpen(!useAppStore.getState().terminalOpen);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setCommandPaletteOpen, setTerminalOpen]);

  // Resizable panel mouse handlers
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!dragRef.current) return;
      if (dragRef.current === "left") {
        setLeftWidth(Math.max(170, Math.min(420, e.clientX)));
      } else if (dragRef.current === "right") {
        setRightWidth(Math.max(260, Math.min(540, window.innerWidth - e.clientX)));
      } else if (dragRef.current === "term") {
        setTermHeight(Math.max(120, Math.min(500, window.innerHeight - e.clientY)));
      }
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, []);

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
              <LeftSidebar width={leftWidth} onOpenModal={setActionModal} />
              <div
                onMouseDown={() => {
                  dragRef.current = "left";
                }}
                className="resize-handle-v"
              />

              {/* Center Workspace: Commit Graph OR Diff/Conflict/Rebase Overlay */}
              <main className="flex-1 min-w-0 h-full flex overflow-hidden">
                {centerMode === "graph" && <CommitGraph onOpenModal={setActionModal} />}
                {(centerMode === "diff" || centerMode === "blame" || centerMode === "history") && (
                  <DiffViewer />
                )}
                {centerMode === "conflict" && <MergeConflictEditor />}
                {centerMode === "rebase" && <InteractiveRebaseView />}
              </main>

              <div
                onMouseDown={() => {
                  dragRef.current = "right";
                }}
                className="resize-handle-v"
              />
              <RightInspector width={rightWidth} />
            </>
          )}
        </div>

        {/* Bottom Dockable Terminal Drawer */}
        {terminalOpen && (
          <>
            <div
              onMouseDown={() => {
                dragRef.current = "term";
              }}
              className="resize-handle-h"
            />
            <TerminalDrawer height={termHeight} />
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
      <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            onClick={() => removeToast(t.id)}
            className="pointer-events-auto px-3.5 py-2 rounded-md border text-xs font-medium max-w-sm cursor-pointer"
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
