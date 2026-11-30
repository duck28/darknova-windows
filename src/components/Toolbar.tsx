import React, { useState } from "react";
import {
  Archive,
  ArrowDownToLine,
  ArrowUpFromLine,
  ChevronDown,
  Command,
  FileDiff,
  GitBranch,
  Palette,
  RefreshCw,
  Redo2,
  Search,
  Terminal,
  Undo2,
  Workflow,
} from "lucide-react";
import { api } from "../api/tauri";
import { useAppStore } from "../store/useAppStore";
import { useRepoStore } from "../store/useRepoStore";
import type { ThemeName } from "../types/git";

interface ToolbarProps {
  onOpenModal: (modal: "branch" | "stash" | "gitflow-init" | "gitflow-start") => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({ onOpenModal }) => {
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
  const [pullMenu, setPullMenu] = useState(false);
  const [pushMenu, setPushMenu] = useState(false);
  const [themeMenu, setThemeMenu] = useState(false);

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
      className="flex items-center justify-between h-11 px-3 border-b gap-2 relative z-20"
      style={{
        backgroundColor: "var(--bg-toolbar)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Left: Undo / Redo + Pull / Push / Fetch */}
      <div className="flex items-center gap-1.5">
        <div className="flex items-center rounded overflow-hidden border" style={{ borderColor: "var(--border-default)" }}>
          <button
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
          disabled={!activeRepoPath || !!busy}
          onClick={() => runAction("Fetch", () => api.fetchAll(activeRepoPath!))}
          className="gk-btn px-2.5 h-7"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-default)",
            color: "var(--text-primary)",
          }}
          title="Fetch all remotes (--prune)"
        >
          <RefreshCw size={13} className={busy === "Fetch" ? "animate-spin" : ""} />
          <span className="hidden md:inline">Fetch</span>
        </button>

        {/* Pull Split Button */}
        <div className="relative flex items-center">
          <button
            disabled={!activeRepoPath || !!busy}
            onClick={() => runAction("Pull", () => api.pullRepo(activeRepoPath!, "default"))}
            className="gk-btn px-2.5 h-7 rounded-r-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
            title="Pull from upstream"
          >
            <ArrowDownToLine size={13} style={{ color: "var(--accent-teal)" }} />
            <span>Pull</span>
          </button>
          <button
            disabled={!activeRepoPath || !!busy}
            onClick={() => setPullMenu((v) => !v)}
            className="gk-btn px-1 h-7 rounded-l-none border-l-0"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-default)",
              color: "var(--text-secondary)",
            }}
          >
            <ChevronDown size={12} />
          </button>
          {pullMenu && (
            <div
              className="absolute left-0 top-8 w-44 rounded-md p-1 z-50 border"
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
                  onClick={() => {
                    setPullMenu(false);
                    runAction(`Pull (${item.mode})`, () => api.pullRepo(activeRepoPath!, item.mode));
                  }}
                  className="w-full text-left px-2.5 py-1.5 text-xs rounded hover:bg-white/5 cursor-pointer"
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
            disabled={!activeRepoPath || !!busy}
            onClick={() => runAction("Push", () => api.pushRepo(activeRepoPath!, false, false))}
            className="gk-btn px-2.5 h-7 rounded-r-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
            title="Push to remote"
          >
            <ArrowUpFromLine size={13} style={{ color: "var(--accent-green)" }} />
            <span>Push</span>
          </button>
          <button
            disabled={!activeRepoPath || !!busy}
            onClick={() => setPushMenu((v) => !v)}
            className="gk-btn px-1 h-7 rounded-l-none border-l-0"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-default)",
              color: "var(--text-secondary)",
            }}
          >
            <ChevronDown size={12} />
          </button>
          {pushMenu && (
            <div
              className="absolute left-0 top-8 w-48 rounded-md p-1 z-50 border"
              style={{
                backgroundColor: "var(--bg-modal)",
                borderColor: "var(--border-default)",
                boxShadow: "var(--shadow-popover)",
              }}
            >
              <button
                onClick={() => {
                  setPushMenu(false);
                  runAction("Push", () => api.pushRepo(activeRepoPath!, false, false));
                }}
                className="w-full text-left px-2.5 py-1.5 text-xs rounded hover:bg-white/5 cursor-pointer"
              >
                Push
              </button>
              <button
                onClick={() => {
                  setPushMenu(false);
                  runAction("Push + Tags", () => api.pushRepo(activeRepoPath!, false, true));
                }}
                className="w-full text-left px-2.5 py-1.5 text-xs rounded hover:bg-white/5 cursor-pointer"
              >
                Push with Tags
              </button>
              <button
                onClick={() => {
                  setPushMenu(false);
                  runAction("Force Push (with lease)", () =>
                    api.pushRepo(activeRepoPath!, true, false)
                  );
                }}
                className="w-full text-left px-2.5 py-1.5 text-xs rounded hover:bg-white/5 cursor-pointer"
                style={{ color: "var(--accent-amber)" }}
              >
                Force Push (--force-with-lease)
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Center: Branch, Stash, Pop, Terminal, GitFlow, Patch */}
      <div className="flex items-center gap-1.5">
        <button
          disabled={!activeRepoPath}
          onClick={() => onOpenModal("branch")}
          className="gk-btn px-2.5 h-7"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-default)",
            color: "var(--text-primary)",
          }}
          title="Create Branch"
        >
          <GitBranch size={13} style={{ color: "var(--accent-purple)" }} />
          <span>Branch</span>
        </button>

        <div className="flex items-center rounded overflow-hidden border" style={{ borderColor: "var(--border-default)" }}>
          <button
            disabled={!activeRepoPath || !!busy}
            onClick={() => onOpenModal("stash")}
            className="gk-btn px-2.5 h-7 rounded-none"
            style={{ backgroundColor: "var(--bg-elevated)", color: "var(--text-primary)" }}
            title="Stash current changes"
          >
            <Archive size={13} />
            <span>Stash</span>
          </button>
          <div className="w-px h-5" style={{ backgroundColor: "var(--border-default)" }} />
          <button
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
          disabled={!activeRepoPath}
          onClick={() =>
            onOpenModal(gitflow?.initialized ? "gitflow-start" : "gitflow-init")
          }
          className="gk-btn px-2.5 h-7"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-default)",
            color: "var(--text-primary)",
          }}
          title="GitFlow Workflow"
        >
          <Workflow size={13} style={{ color: "var(--accent-teal)" }} />
          <span className="hidden lg:inline">GitFlow</span>
        </button>

        <button
          disabled={!activeRepoPath}
          onClick={() => setPatchModalOpen(true, "create")}
          className="gk-btn px-2.5 h-7"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-default)",
            color: "var(--text-primary)",
          }}
          title="Create, Share (Gist) or Apply Git Patch"
        >
          <FileDiff size={13} style={{ color: "var(--accent-blue)" }} />
          <span className="hidden lg:inline">Patch</span>
        </button>

        <button
          onClick={() => setTerminalOpen(!terminalOpen)}
          className="gk-btn px-2.5 h-7"
          style={{
            backgroundColor: terminalOpen ? "var(--accent-teal-soft)" : "var(--bg-elevated)",
            borderColor: terminalOpen ? "var(--accent-teal)" : "var(--border-default)",
            color: terminalOpen ? "var(--accent-teal)" : "var(--text-primary)",
          }}
          title="Toggle Built-in Terminal (Ctrl+`)"
        >
          <Terminal size={13} />
          <span className="hidden lg:inline">Terminal</span>
        </button>
      </div>

      {/* Right: Search, Command Palette, Theme Switcher */}
      <div className="flex items-center gap-1.5">
        <div className="relative">
          <Search
            size={13}
            className="absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: "var(--text-muted)" }}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search commits (Ctrl+F)..."
            disabled={!activeRepoPath}
            className="gk-input pl-7 pr-2 h-7 w-40 lg:w-52 text-xs"
          />
        </div>

        <button
          onClick={() => setCommandPaletteOpen(true)}
          className="gk-btn px-2 h-7"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-default)",
            color: "var(--text-secondary)",
          }}
          title="Fuzzy Command Palette (Ctrl+P / Ctrl+K)"
        >
          <Command size={13} />
          <span className="text-[11px] hidden xl:inline">Ctrl+P</span>
        </button>

        <div className="relative">
          <button
            onClick={() => setThemeMenu((v) => !v)}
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
          {themeMenu && (
            <div
              className="absolute right-0 top-8 w-44 rounded-md p-1 z-50 border"
              style={{
                backgroundColor: "var(--bg-modal)",
                borderColor: "var(--border-default)",
                boxShadow: "var(--shadow-popover)",
              }}
            >
              {themes.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    setTheme(t.id);
                    setThemeMenu(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 text-xs rounded hover:bg-white/5 cursor-pointer flex items-center justify-between"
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
      </div>
    </div>
  );
};
