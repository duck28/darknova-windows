import React, { useEffect, useState } from "react";
import {
  Archive,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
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
import { THEME_OPTIONS } from "../utils/theme";

interface ToolbarProps {
  onOpenModal: (modal: "branch" | "stash" | "gitflow-init" | "gitflow-start") => void;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  onToggleLeft: () => void;
  onToggleRight: () => void;
}

const menuItemClass = "w-full text-left px-3 py-1.5 text-xs dn-hover cursor-pointer";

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

  return (
    <div
      className="flex items-center justify-between h-11 px-2 border-b gap-2 relative z-20 min-w-0"
      style={{
        backgroundColor: "var(--bg)",
        borderColor: "var(--line)",
      }}
    >
      {openMenu && <div className="fixed inset-0 z-40" onClick={() => setOpenMenu(null)} />}

      {/* Left: Panel toggle + Undo/Redo + Fetch/Pull/Push */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onToggleLeft}
          className="dn-icon-btn w-7 h-7"
          style={{ color: !leftCollapsed ? "var(--fg)" : undefined }}
          aria-pressed={!leftCollapsed}
          title="Toggle Left Sidebar (Ctrl+B)"
        >
          <PanelLeft size={15} />
        </button>

        <div className="flex items-center">
          <button
            type="button"
            disabled={!activeRepoPath || !undoState.canUndo || !!busy}
            onClick={() => runAction("Undo", () => api.undoLastAction(activeRepoPath!))}
            className="dn-icon-btn w-7 h-7"
            title={undoState.undoLabel ? `Undo: ${undoState.undoLabel}` : "Undo"}
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            disabled={!activeRepoPath || !undoState.canRedo || !!busy}
            onClick={() => runAction("Redo", () => api.redoLastAction(activeRepoPath!))}
            className="dn-icon-btn w-7 h-7"
            title={undoState.redoLabel ? `Redo: ${undoState.redoLabel}` : "Redo"}
          >
            <Redo2 size={14} />
          </button>
        </div>

        <div className="w-px h-5 mx-0.5" style={{ backgroundColor: "var(--line)" }} />

        {/* Fetch */}
        <button
          type="button"
          disabled={!activeRepoPath || !!busy}
          onClick={() => runAction("Fetch", () => api.fetchAll(activeRepoPath!))}
          className="dn-btn px-2 lg:px-2.5 h-7"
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
            className="dn-btn px-2 md:px-2.5 h-7"
            title="Pull from upstream"
          >
            <ArrowDownToLine size={13} />
            <span className="hidden md:inline">Pull</span>
          </button>
          <button
            type="button"
            disabled={!activeRepoPath || !!busy}
            onClick={() => setOpenMenu(openMenu === "pull" ? null : "pull")}
            className="dn-btn px-1 h-7 -ml-px"
            title="Pull options"
          >
            <ChevronDown size={12} />
          </button>
          {openMenu === "pull" && (
            <div className="dn-animate-in dn-surface absolute left-0 top-8 w-52 py-1 z-50">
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
                  className={menuItemClass}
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
            className="dn-btn px-2 md:px-2.5 h-7"
            title="Push to remote"
          >
            <ArrowUpFromLine size={13} />
            <span className="hidden md:inline">Push</span>
          </button>
          <button
            type="button"
            disabled={!activeRepoPath || !!busy}
            onClick={() => setOpenMenu(openMenu === "push" ? null : "push")}
            className="dn-btn px-1 h-7 -ml-px"
            title="Push options"
          >
            <ChevronDown size={12} />
          </button>
          {openMenu === "push" && (
            <div className="dn-animate-in dn-surface absolute left-0 top-8 w-56 py-1 z-50">
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  runAction("Push", () => api.pushRepo(activeRepoPath!, false, false));
                }}
                className={menuItemClass}
              >
                Push
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  runAction("Push + Tags", () => api.pushRepo(activeRepoPath!, false, true));
                }}
                className={menuItemClass}
              >
                Push with tags
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  runAction("Force Push (with lease)", () =>
                    api.pushRepo(activeRepoPath!, true, false)
                  );
                }}
                className={menuItemClass}
                style={{ color: "var(--warning)" }}
              >
                Force push (--force-with-lease)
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
          className="dn-btn px-2 md:px-2.5 h-7"
          title="Create Branch"
        >
          <GitBranch size={13} />
          <span className="hidden md:inline">Branch</span>
        </button>

        <div className="flex items-center">
          <button
            type="button"
            disabled={!activeRepoPath || !!busy}
            onClick={() => onOpenModal("stash")}
            className="dn-btn px-2 lg:px-2.5 h-7"
            title="Stash current changes"
          >
            <Archive size={13} />
            <span className="hidden lg:inline">Stash</span>
          </button>
          <button
            type="button"
            disabled={!activeRepoPath || !!busy}
            onClick={() => runAction("Pop Stash", () => api.popStash(activeRepoPath!, 0))}
            className="dn-btn px-2 h-7 -ml-px"
            title="Pop latest stash (stash@{0})"
          >
            Pop
          </button>
        </div>

        <button
          type="button"
          disabled={!activeRepoPath}
          onClick={() => onOpenModal(gitflow?.initialized ? "gitflow-start" : "gitflow-init")}
          className="dn-btn px-2 xl:px-2.5 h-7"
          title="GitFlow Workflow"
        >
          <Workflow size={13} />
          <span className="hidden xl:inline">GitFlow</span>
        </button>

        <button
          type="button"
          disabled={!activeRepoPath}
          onClick={() => setPatchModalOpen(true, "create")}
          className="dn-btn px-2 xl:px-2.5 h-7"
          title="Create, Share (Gist) or Apply Git Patch"
        >
          <FileDiff size={13} />
          <span className="hidden xl:inline">Patch</span>
        </button>

        <button
          type="button"
          onClick={() => setTerminalOpen(!terminalOpen)}
          className={`dn-btn px-2 xl:px-2.5 h-7 ${terminalOpen ? "dn-btn-on" : ""}`}
          aria-pressed={terminalOpen}
          title="Toggle Built-in Terminal (Ctrl+`)"
        >
          <Terminal size={13} />
          <span className="hidden xl:inline">Terminal</span>
        </button>
      </div>

      {/* Right: Search, Command Palette, Theme Switcher, Right Inspector Toggle */}
      <div className="flex items-center gap-1 min-w-0">
        <div className="relative min-w-0">
          <Search
            size={13}
            className="absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: "var(--muted)" }}
          />
          <input
            id="dn-commit-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search (Ctrl+F)"
            disabled={!activeRepoPath}
            className="dn-input pl-7 pr-6 h-7 w-24 sm:w-32 md:w-40 lg:w-52 min-w-0 text-xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="dn-icon-btn absolute right-1 top-1/2 -translate-y-1/2 w-5 h-5"
              title="Clear search"
            >
              <X size={11} />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className="dn-icon-btn h-7 px-1.5 gap-1.5 shrink-0"
          title="Fuzzy Command Palette (Ctrl+P / Ctrl+K)"
        >
          <Command size={14} />
          <span className="mono text-[11px] hidden 2xl:inline">Ctrl+P</span>
        </button>

        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === "theme" ? null : "theme")}
            className="dn-icon-btn w-7 h-7"
            style={{ color: openMenu === "theme" ? "var(--fg)" : undefined }}
            title="Switch Theme"
          >
            <Palette size={14} />
          </button>
          {openMenu === "theme" && (
            <div className="dn-animate-in dn-surface absolute right-0 top-8 w-44 py-1 z-50">
              <div className="dn-label px-3 pt-1.5 pb-1">Theme</div>
              {THEME_OPTIONS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTheme(t.id);
                    setOpenMenu(null);
                  }}
                  className={`${menuItemClass} flex items-center justify-between ${
                    config.theme === t.id ? "dn-selected" : ""
                  }`}
                >
                  <span>{t.label}</span>
                  {config.theme === t.id && <Check size={12} />}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleRight}
          className="dn-icon-btn w-7 h-7 shrink-0"
          style={{ color: !rightCollapsed ? "var(--fg)" : undefined }}
          aria-pressed={!rightCollapsed}
          title="Toggle Right Inspector (Ctrl+Shift+B)"
        >
          <PanelRight size={15} />
        </button>
      </div>
    </div>
  );
};
