import React, { useEffect, useMemo, useState } from "react";
import {
  Command,
  FileDiff,
  FolderGit2,
  FolderSearch,
  GitBranch,
  Layers,
  Palette,
  RefreshCw,
  Rocket,
  Settings,
  Terminal,
} from "lucide-react";
import { api } from "../api/tauri";
import { useAppStore } from "../store/useAppStore";
import { useRepoStore } from "../store/useRepoStore";

interface PaletteItem {
  id: string;
  label: string;
  category: string;
  icon: React.ReactNode;
  run: () => void;
}

export const CommandPalette: React.FC = () => {
  const {
    config,
    activeRepoPath,
    commandPaletteOpen,
    setCommandPaletteOpen,
    setMainView,
    setTerminalOpen,
    terminalOpen,
    setSettingsOpen,
    setPatchModalOpen,
    setOpenWorkspaceModalOpen,
    setTheme,
    openRepoTab,
    addToast,
  } = useAppStore();
  const { branches, refreshCore } = useRepoStore();
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    if (commandPaletteOpen) {
      setQuery("");
      setActiveIdx(0);
    }
  }, [commandPaletteOpen]);

  const items: PaletteItem[] = useMemo(() => {
    const list: PaletteItem[] = [];

    if (activeRepoPath) {
      list.push(
        {
          id: "fetch",
          label: "Git: Fetch All Remotes",
          category: "Git",
          icon: <RefreshCw size={14} />,
          run: () =>
            api
              .fetchAll(activeRepoPath)
              .then(() => refreshCore())
              .then(() => addToast("success", "Fetched all remotes")),
        },
        {
          id: "pull",
          label: "Git: Pull",
          category: "Git",
          icon: <RefreshCw size={14} />,
          run: () =>
            api
              .pullRepo(activeRepoPath, "default")
              .then(() => refreshCore())
              .then(() => addToast("success", "Pull complete")),
        },
        {
          id: "push",
          label: "Git: Push",
          category: "Git",
          icon: <RefreshCw size={14} />,
          run: () =>
            api
              .pushRepo(activeRepoPath, false, false)
              .then(() => refreshCore())
              .then(() => addToast("success", "Push complete")),
        },
        {
          id: "patch-create",
          label: "Patch: Create / Share Gist Patch",
          category: "Premium",
          icon: <FileDiff size={14} />,
          run: () => setPatchModalOpen(true, "create"),
        },
        {
          id: "patch-apply",
          label: "Patch: Apply Patch from File or URL",
          category: "Premium",
          icon: <FileDiff size={14} />,
          run: () => setPatchModalOpen(true, "apply"),
        }
      );

      for (const b of branches.slice(0, 60)) {
        list.push({
          id: `checkout-${b.fullName}`,
          label: `Checkout Branch: ${b.name}`,
          category: b.isRemote ? "Remote Branch" : "Local Branch",
          icon: <GitBranch size={14} />,
          run: () =>
            api
              .checkoutTarget(activeRepoPath, b.name)
              .then(() => refreshCore())
              .then(() => addToast("success", `Checked out ${b.name}`))
              .catch((e) => addToast("error", String(e))),
        });
      }
    }

    for (const r of config.recentRepos) {
      list.push({
        id: `open-${r}`,
        label: `Open Repo: ${r}`,
        category: "Repositories",
        icon: <FolderGit2 size={14} />,
        run: () => openRepoTab(r),
      });
    }

    list.push(
      {
        id: "view-launchpad",
        label: "Open Launchpad (PRs, Issues, WIP)",
        category: "Navigation",
        icon: <Rocket size={14} />,
        run: () => setMainView("launchpad"),
      },
      {
        id: "open-workspace-scan",
        label: "Workspace: Open Folder & Discover Git Repos",
        category: "Navigation",
        icon: <FolderSearch size={14} />,
        run: () => setOpenWorkspaceModalOpen(true),
      },
      {
        id: "view-workspaces",
        label: "Open Workspaces",
        category: "Navigation",
        icon: <Layers size={14} />,
        run: () => setMainView("workspaces"),
      },
      {
        id: "toggle-term",
        label: "Toggle Built-in Terminal",
        category: "View",
        icon: <Terminal size={14} />,
        run: () => setTerminalOpen(!terminalOpen),
      },
      {
        id: "open-settings",
        label: "Open Preferences & Integrations",
        category: "View",
        icon: <Settings size={14} />,
        run: () => setSettingsOpen(true),
      },
      {
        id: "theme-dark",
        label: "Theme: GitKraken Dark",
        category: "Theme",
        icon: <Palette size={14} />,
        run: () => setTheme("dark"),
      },
      {
        id: "theme-light",
        label: "Theme: GitKraken Light",
        category: "Theme",
        icon: <Palette size={14} />,
        run: () => setTheme("light"),
      },
      {
        id: "theme-midnight",
        label: "Theme: Midnight Neon",
        category: "Theme",
        icon: <Palette size={14} />,
        run: () => setTheme("midnight"),
      },
      {
        id: "theme-hc",
        label: "Theme: High Contrast",
        category: "Theme",
        icon: <Palette size={14} />,
        run: () => setTheme("high-contrast"),
      }
    );

    return list;
  }, [activeRepoPath, branches, config.recentRepos, terminalOpen]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 20);
    return items.filter(
      (i) => i.label.toLowerCase().includes(q) || i.category.toLowerCase().includes(q)
    );
  }, [items, query]);

  if (!commandPaletteOpen) return null;

  const exec = (item: PaletteItem | undefined) => {
    if (!item) return;
    setCommandPaletteOpen(false);
    item.run();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-20 bg-black/50"
      onClick={() => setCommandPaletteOpen(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ok-animate-in w-[560px] max-w-[92vw] rounded-lg border overflow-hidden flex flex-col"
        style={{
          backgroundColor: "var(--bg-modal)",
          borderColor: "var(--border-default)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        <div
          className="flex items-center gap-2 px-3 py-2.5 border-b"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <Command size={15} style={{ color: "var(--accent-teal)" }} />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIdx((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIdx((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                exec(filtered[activeIdx]);
              } else if (e.key === "Escape") {
                setCommandPaletteOpen(false);
              }
            }}
            placeholder="Type a command, branch name, or repository..."
            className="flex-1 bg-transparent outline-none text-sm"
            style={{ color: "var(--text-primary)" }}
          />
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5 flex flex-col gap-0.5">
          {filtered.map((item, idx) => (
            <button
              key={item.id}
              onClick={() => exec(item)}
              className="w-full flex items-center justify-between px-3 py-2 rounded text-xs text-left cursor-pointer"
              style={{
                backgroundColor:
                  idx === activeIdx ? "var(--accent-teal-soft)" : "transparent",
                color: idx === activeIdx ? "var(--accent-teal)" : "var(--text-primary)",
              }}
            >
              <span className="flex items-center gap-2.5 truncate">
                {item.icon}
                <span className="truncate">{item.label}</span>
              </span>
              <span className="text-[10px] uppercase shrink-0" style={{ color: "var(--text-muted)" }}>
                {item.category}
              </span>
            </button>
          ))}
          {filtered.length === 0 && (
            <div className="py-6 text-center text-xs" style={{ color: "var(--text-muted)" }}>
              No matching commands
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
