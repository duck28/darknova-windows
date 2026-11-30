import React, { useEffect, useState } from "react";
import {
  Archive,
  ArrowDownToLine,
  ArrowUpFromLine,
  ChevronDown,
  Command,
  FileDiff,
  GitBranch,
  Palette,
  PanelLeft,
  PanelRight,
  RefreshCw,
  Redo2,
  Search,
  Terminal,
  Undo2,
  Workflow,
  X,
} from "lucide-react";
import { api } from "../api/tauri";
import { useAppStore } from "../store/useAppStore";
import { useRepoStore } from "../store/useRepoStore";
import type { ThemeName } from "../types/git";

interface ToolbarProps {
  onOpenModal: (modal: "branch" | "stash" | "gitflow-init" | "gitflow-start") => void;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  onToggleLeft: () => void;
  onToggleRight: () => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  onOpenModal,
  leftCollapsed,
  rightCollapsed,
  onToggleLeft,
  onToggleRight,
}) => {
  const {
    config,
    activeRepoPath,
    terminalOpen,
    setTerminalOpen,
    setCommandPaletteOpen,
    setPatchModalOpen,
    setTheme,
    addToast,
  } = useAppStore();
  const { undoState, gitflow, searchQuery, setSearchQuery, refreshCore } = useRepoStore();

  const [busy, setBusy] = useState<string | null>(null);
  const [openMenu, setOpenMenu] = useState<"pull" | "push" | "theme" | null>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openMenu]);

  const runAction = async (label: string, fn: () => Promise<unknown>) => {
    if (!activeRepoPath) return;
    setBusy(label);
    try {
      const res = await fn();
      await refreshCore();
      addToast("success", typeof res === "string" && res.trim() ? res.split("\n")[0] : `${label} completed`);
    } catch (err) {
      addToast("error", `${label} failed: ${String(err)}`);
    } finally {
      setBusy(null);
    }
  };

  const themes: { id: ThemeName; label: string }[] = [
    { id: "dark", label: "GitKraken Dark" },
    { id: "midnight", label: "Midnight" },
    { id: "light", label: "GitKraken Light" },
    { id: "high-contrast", label: "High Contrast" },
  ];

  return (
    <div
      className="flex items-center justify-between h-11 px-2.5 border-b gap-2 relative z-20 min-w-0"
      style={{
        backgroundColor: "var(--bg-toolbar)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {openMenu && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setOpenMenu(null)}
        />
      )}

      {/* Left: Panel toggle + Undo/Redo + Fetch/Pull/Push */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onToggleLeft}
          className="gk-btn px-2 h-7"
          style={{
            backgroundColor: !leftCollapsed ? "var(--accent-teal-soft)" : "var(--bg-elevated)",
            borderColor: !leftCollapsed ? "var(--accent-teal)" : "var(--border-default)",
            color: !leftCollapsed ? "var(--accent-teal)" : "var(--text-secondary)",
          }}
          title="Toggle Left Sidebar (Ctrl+B)"
        >
          <PanelLeft size={14} />
        </button>

        <div className="flex items-center rounded overflow-hidden border" style={{ borderColor: "var(--border-default)" }}>
          <button
            type="button"
            disabled={!activeRepoPath || !undoState.canUndo || !!busy}
            onClick={() => runAction("Undo", () => api.undoLastAction(activeRepoPath!))}
            className="gk-btn px-2 h-7 rounded-none"
            style={{ backgroundColor: "var(--bg-elevated)", color: "var(--text-primary)" }}
            title={undoState.undoLabel ? `Undo: ${undoState.undoLabel}` : "Undo"}
          >
            <Undo2 size={14} />
          </button>
          <div className="w-px h-5" style={{ backgroundColor: "var(--border-default)" }} />
          <button
            type="button"
            disabled={!activeRepoPath || !undoState.canRedo || !!busy}
            onClick={() => runAction("Redo", () => api.redoLastAction(activeRepoPath!))}
            className="gk-btn px-2 h-7 rounded-none"
            style={{ backgroundColor: "var(--bg-elevated)", color: "var(--text-primary)" }}
            title={undoState.redoLabel ? `Redo: ${undoState.redoLabel}` : "Redo"}
          >
            <Redo2 size={14} />
          </button>
        </div>

        {/* Fetch */}
        <button
          type="button"
          disabled={!activeRepoPath || !!busy}
          onClick={() => runAction("Fetch", () => api.fetchAll(activeRepoPath!))}
          className="gk-btn px-2 lg:px-2.5 h-7"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-default)",
            color: "var(--text-primary)",
          }}
          title="Fetch all remotes (--prune)"
        >
          <RefreshCw size={13} className={busy === "Fetch" ? "animate-spin" : ""} />
          <span className="hidden lg:inline">Fetch</span>
        </button>

        {/* Pull Split Button */}
        <div className="relative flex items-center">
          <button
            type="button"
            disabled={!activeRepoPath || !!busy}
            onClick={() => runAction("Pull", () => api.pullRepo(activeRepoPath!, "default"))}
            className="gk-btn px-2 md:px-2.5 h-7 rounded-r-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
            title="Pull from upstream"
          >
            <ArrowDownToLine size={13} style={{ color: "var(--accent-teal)" }} />
            <span className="hidden md:inline">Pull</span>
          </button>
          <button
            type="button"
            disabled={!activeRepoPath || !!busy}
            onClick={() => setOpenMenu(openMenu === "pull" ? null : "pull")}
            className="gk-btn px-1 h-7 rounded-l-none border-l-0"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-default)",
              color: "var(--text-secondary)",
            }}
            title="Pull options"
          >
            <ChevronDown size={12} />
          </button>
          {openMenu === "pull" && (
            <div
              className="ok-animate-in absolute left-0 top-8 w-48 rounded-md p-1 z-50 border"
              style={{
                backgroundColor: "var(--bg-modal)",
                borderColor: "var(--border-default)",
                boxShadow: "var(--shadow-popover)",
              }}
            >
              {[
                { mode: "default" as const, label: "Pull (fast-forward if possible)" },
                { mode: "ff-only" as const, label: "Pull (fast-forward only)" },
                { mode: "rebase" as const, label: "Pull (rebase)" },
              ].map((item) => (
                <button
                  key={item.mode}
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    runAction(`Pull (${item.mode})`, () => api.pullRepo(activeRepoPath!, item.mode));
                  }}
                  className="w-full text-left px-2.5 py-1.5 text-xs rounded gk-hover cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Push Split Button */}
        <div className="relative flex items-center">
          <button
            type="button"
            disabled={!activeRepoPath || !!busy}
            onClick={() => runAction("Push", () => api.pushRepo(activeRepoPath!, false, false))}
            className="gk-btn px-2 md:px-2.5 h-7 rounded-r-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
            title="Push to remote"
          >
            <ArrowUpFromLine size={13} style={{ color: "var(--accent-green)" }} />
            <span className="hidden md:inline">Push</span>
          </button>
          <button
            type="button"
            disabled={!activeRepoPath || !!busy}
            onClick={() => setOpenMenu(openMenu === "push" ? null : "push")}
            className="gk-btn px-1 h-7 rounded-l-none border-l-0"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-default)",
              color: "var(--text-secondary)",
            }}
            title="Push options"
          >
            <ChevronDown size={12} />
          </button>
          {openMenu === "push" && (
            <div
              className="ok-animate-in absolute left-0 top-8 w-52 rounded-md p-1 z-50 border"
              style={{
                backgroundColor: "var(--bg-modal)",
                borderColor: "var(--border-default)",
                boxShadow: "var(--shadow-popover)",
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  runAction("Push", () => api.pushRepo(activeRepoPath!, false, false));
                }}
                className="w-full text-left px-2.5 py-1.5 text-xs rounded gk-hover cursor-pointer"
              >
                Push
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  runAction("Push + Tags", () => api.pushRepo(activeRepoPath!, false, true));
                }}
                className="w-full text-left px-2.5 py-1.5 text-xs rounded gk-hover cursor-pointer"
              >
                Push with Tags
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  runAction("Force Push (with lease)", () =>
                    api.pushRepo(activeRepoPath!, true, false)
                  );
                }}
                className="w-full text-left px-2.5 py-1.5 text-xs rounded gk-hover cursor-pointer"
                style={{ color: "var(--accent-amber)" }}
              >
                Force Push (--force-with-lease)
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Center: Branch, Stash, Pop, GitFlow, Patch, Terminal */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          disabled={!activeRepoPath}
          onClick={() => onOpenModal("branch")}
          className="gk-btn px-2 md:px-2.5 h-7"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-default)",
            color: "var(--text-primary)",
          }}
          title="Create Branch"
        >
          <GitBranch size={13} style={{ color: "var(--accent-purple)" }} />
          <span className="hidden md:inline">Branch</span>
        </button>

        <div className="flex items-center rounded overflow-hidden border" style={{ borderColor: "var(--border-default)" }}>
          <button
            type="button"
            disabled={!activeRepoPath || !!busy}
            onClick={() => onOpenModal("stash")}
            className="gk-btn px-2 lg:px-2.5 h-7 rounded-none"
            style={{ backgroundColor: "var(--bg-elevated)", color: "var(--text-primary)" }}
            title="Stash current changes"
          >
            <Archive size={13} />
            <span className="hidden lg:inline">Stash</span>
          </button>
          <div className="w-px h-5" style={{ backgroundColor: "var(--border-default)" }} />
          <button
            type="button"
            disabled={!activeRepoPath || !!busy}
            onClick={() => runAction("Pop Stash", () => api.popStash(activeRepoPath!, 0))}
            className="gk-btn px-2 h-7 rounded-none"
            style={{ backgroundColor: "var(--bg-elevated)", color: "var(--text-secondary)" }}
            title="Pop latest stash (stash@{0})"
          >
            Pop
          </button>
        </div>

        <button
          type="button"
          disabled={!activeRepoPath}
          onClick={() =>
            onOpenModal(gitflow?.initialized ? "gitflow-start" : "gitflow-init")
          }
          className="gk-btn px-2 xl:px-2.5 h-7"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-default)",
            color: "var(--text-primary)",
          }}
          title="GitFlow Workflow"
        >
          <Workflow size={13} style={{ color: "var(--accent-teal)" }} />
          <span className="hidden xl:inline">GitFlow</span>
        </button>

        <button
          type="button"
          disabled={!activeRepoPath}
          onClick={() => setPatchModalOpen(true, "create")}
          className="gk-btn px-2 xl:px-2.5 h-7"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-default)",
            color: "var(--text-primary)",
          }}
          title="Create, Share (Gist) or Apply Git Patch"
        >
          <FileDiff size={13} style={{ color: "var(--accent-blue)" }} />
          <span className="hidden xl:inline">Patch</span>
        </button>

        <button
          type="button"
          onClick={() => setTerminalOpen(!terminalOpen)}
          className="gk-btn px-2 xl:px-2.5 h-7"
          style={{
            backgroundColor: terminalOpen ? "var(--accent-teal-soft)" : "var(--bg-elevated)",
            borderColor: terminalOpen ? "var(--accent-teal)" : "var(--border-default)",
            color: terminalOpen ? "var(--accent-teal)" : "var(--text-primary)",
          }}
          title="Toggle Built-in Terminal (Ctrl+`)"
        >
          <Terminal size={13} />
          <span className="hidden xl:inline">Terminal</span>
        </button>
      </div>

      {/* Right: Search, Command Palette, Theme Switcher, Right Inspector Toggle */}
      <div className="flex items-center gap-1.5 min-w-0">
        <div className="relative min-w-0">
          <Search
            size={13}
            className="absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: "var(--text-muted)" }}
          />
          <input
            id="ok-commit-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search (Ctrl+F)..."
            disabled={!activeRepoPath}
            className="gk-input pl-7 pr-6 h-7 w-24 sm:w-32 md:w-40 lg:w-52 min-w-0 text-xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded gk-hover cursor-pointer"
              style={{ color: "var(--text-muted)" }}
              title="Clear search"
            >
              <X size={11} />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className="gk-btn px-2 h-7 shrink-0"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-default)",
            color: "var(--text-secondary)",
          }}
          title="Fuzzy Command Palette (Ctrl+P / Ctrl+K)"
        >
          <Command size={13} />
          <span className="text-[11px] hidden 2xl:inline">Ctrl+P</span>
        </button>

        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === "theme" ? null : "theme")}
            className="gk-btn px-2 h-7"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-default)",
              color: "var(--text-secondary)",
            }}
            title="Switch Theme"
          >
            <Palette size={13} />
          </button>
          {openMenu === "theme" && (
            <div
              className="ok-animate-in absolute right-0 top-8 w-44 rounded-md p-1 z-50 border"
              style={{
                backgroundColor: "var(--bg-modal)",
                borderColor: "var(--border-default)",
                boxShadow: "var(--shadow-popover)",
              }}
            >
              {themes.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTheme(t.id);
                    setOpenMenu(null);
                  }}
                  className="w-full text-left px-2.5 py-1.5 text-xs rounded gk-hover cursor-pointer flex items-center justify-between"
                  style={{
                    color: config.theme === t.id ? "var(--accent-teal)" : "var(--text-primary)",
                  }}
                >
                  <span>{t.label}</span>
                  {config.theme === t.id && <span>●</span>}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleRight}
          className="gk-btn px-2 h-7 shrink-0"
          style={{
            backgroundColor: !rightCollapsed ? "var(--accent-teal-soft)" : "var(--bg-elevated)",
            borderColor: !rightCollapsed ? "var(--accent-teal)" : "var(--border-default)",
            color: !rightCollapsed ? "var(--accent-teal)" : "var(--text-secondary)",
          }}
          title="Toggle Right Inspector (Ctrl+Shift+B)"
        >
          <PanelRight size={14} />
        </button>
      </div>
    </div>
  );
};
