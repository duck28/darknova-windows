import React, { useEffect, useMemo, useState } from "react";
import {
  CheckSquare,
  FolderGit2,
  FolderSearch,
  GitBranch,
  Layers,
  RefreshCw,
  Search,
  Square,
  X,
} from "lucide-react";
import { api } from "../api/tauri";
import { useAppStore } from "../store/useAppStore";
import type { DiscoveredRepo, WorkspaceConfig } from "../types/git";

export const OpenWorkspaceModal: React.FC = () => {
  const {
    config,
    saveConfig,
    openWorkspaceModalOpen,
    setOpenWorkspaceModalOpen,
    setSelectedWorkspaceId,
    setMainView,
    addToast,
  } = useAppStore();

  const [rootPath, setRootPath] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [maxDepth, setMaxDepth] = useState(5);
  const [scanning, setScanning] = useState(false);
  const [repos, setRepos] = useState<DiscoveredRepo[]>([]);
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [filterText, setFilterText] = useState("");
  const [hasScanned, setHasScanned] = useState(false);

  const filteredRepos = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return repos;
    return repos.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.relativePath.toLowerCase().includes(q) ||
        (r.branch || "").toLowerCase().includes(q)
    );
  }, [repos, filterText]);

  useEffect(() => {
    if (!openWorkspaceModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenWorkspaceModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openWorkspaceModalOpen, setOpenWorkspaceModalOpen]);

  if (!openWorkspaceModalOpen) return null;

  const runScan = async (pathToScan: string, depth = maxDepth) => {
    const clean = pathToScan.trim();
    if (!clean) return;
    setScanning(true);
    setHasScanned(true);
    try {
      const found = await api.discoverGitRepos(clean, depth);
      setRepos(found);
      setSelectedPaths(new Set(found.map((r) => r.path)));
      if (!workspaceName.trim()) {
        const base = clean.split(/[\\/]/).filter(Boolean).pop() || "Workspace";
        setWorkspaceName(base);
      }
    } catch (err) {
      addToast("error", `Scan failed: ${String(err)}`);
      setRepos([]);
      setSelectedPaths(new Set());
    } finally {
      setScanning(false);
    }
  };

  const handleBrowse = async () => {
    const folder = await api.pickFolder("Select Root Folder to Scan for Git Repositories");
    if (!folder) return;
    setRootPath(folder);
    const base = folder.split(/[\\/]/).filter(Boolean).pop() || "Workspace";
    setWorkspaceName(base);
    await runScan(folder, maxDepth);
  };

  const toggleRepo = (path: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const handleCreate = async () => {
    const paths = repos
      .filter((r) => selectedPaths.has(r.path))
      .map((r) => r.path);
    if (paths.length === 0) {
      addToast("error", "Select at least one Git repository");
      return;
    }

    const name =
      workspaceName.trim() ||
      rootPath.split(/[\\/]/).filter(Boolean).pop() ||
      "Discovered Workspace";

    const ws: WorkspaceConfig = {
      id: `ws-${Date.now()}`,
      name,
      description: `Discovered from ${rootPath}`,
      repoPaths: paths,
    };

    await saveConfig({
      ...config,
      workspaces: [...config.workspaces, ws],
    });
    setSelectedWorkspaceId(ws.id);
    setMainView("workspaces");
    setOpenWorkspaceModalOpen(false);
    addToast("success", `Opened workspace "${name}" with ${paths.length} repo(s)`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3"
      onClick={() => setOpenWorkspaceModalOpen(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ok-animate-in w-[680px] max-w-[94vw] h-[560px] max-h-[90vh] rounded-lg border flex flex-col overflow-hidden"
        style={{
          backgroundColor: "var(--bg-modal)",
          borderColor: "var(--border-default)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between"
          style={{ backgroundColor: "var(--bg-chrome)", borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2">
            <FolderSearch size={16} style={{ color: "var(--accent-teal)" }} />
            <h2 className="text-sm font-semibold">Open Workspace — Recursive Git Discovery</h2>
          </div>
          <button
            onClick={() => setOpenWorkspaceModalOpen(false)}
            className="p-1 rounded hover:bg-white/10 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3 flex-1 min-h-0">
          {/* Root Path + Depth + Scan */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={rootPath}
              onChange={(e) => setRootPath(e.target.value)}
              placeholder="Choose or paste a parent directory (e.g. C:\Users\...\Git)"
              className="gk-input flex-1 min-w-[220px] text-xs mono"
            />
            <button
              type="button"
              onClick={handleBrowse}
              className="gk-btn px-3 py-1.5 text-xs"
              style={{ backgroundColor: "var(--accent-teal)", color: "var(--text-inverse)" }}
            >
              Browse Folder...
            </button>
            <select
              value={maxDepth}
              onChange={(e) => setMaxDepth(Number(e.target.value))}
              className="gk-input text-xs"
              title="Maximum recursion depth"
            >
              {[2, 3, 4, 5, 6, 8].map((d) => (
                <option key={d} value={d}>
                  Depth {d}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={scanning || !rootPath.trim()}
              onClick={() => runScan(rootPath, maxDepth)}
              className="gk-btn px-2.5 py-1.5 text-xs"
              style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
            >
              <RefreshCw size={12} className={scanning ? "animate-spin" : ""} /> Scan
            </button>
          </div>

          {/* Workspace Name + Filter + Bulk Select */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              value={workspaceName}
              onChange={(e) => setWorkspaceName(e.target.value)}
              placeholder="Workspace Name"
              className="gk-input text-xs w-full sm:w-52"
            />

            <div className="flex flex-wrap items-center gap-2 flex-1 justify-end min-w-0">
              <div className="relative flex-1 sm:flex-initial min-w-[140px]">
                <Search
                  size={12}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2"
                  style={{ color: "var(--text-muted)" }}
                />
                <input
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Filter discovered repos..."
                  className="gk-input pl-7 text-xs w-full sm:w-44"
                />
              </div>
              <button
                type="button"
                disabled={repos.length === 0}
                onClick={() => setSelectedPaths(new Set(repos.map((r) => r.path)))}
                className="text-xs underline cursor-pointer disabled:opacity-40"
                style={{ color: "var(--accent-teal)" }}
              >
                Select All
              </button>
              <button
                type="button"
                disabled={repos.length === 0}
                onClick={() => setSelectedPaths(new Set())}
                className="text-xs underline cursor-pointer disabled:opacity-40"
                style={{ color: "var(--text-secondary)" }}
              >
                Clear
              </button>
            </div>
          </div>

          {/* Discovered Repos List */}
          <div
            className="flex-1 min-h-0 rounded border overflow-y-auto p-1.5 flex flex-col gap-1"
            style={{ backgroundColor: "var(--bg-input)", borderColor: "var(--border-subtle)" }}
          >
            {scanning ? (
              <div className="flex items-center justify-center h-full text-xs" style={{ color: "var(--text-secondary)" }}>
                <RefreshCw size={15} className="animate-spin mr-2" /> Scanning folder tree for Git repositories...
              </div>
            ) : !hasScanned ? (
              <div className="flex flex-col items-center justify-center h-full gap-2 text-xs" style={{ color: "var(--text-muted)" }}>
                <Layers size={26} />
                <span>Pick a parent folder to recursively discover all Git repositories inside it.</span>
              </div>
            ) : filteredRepos.length === 0 ? (
              <div className="flex items-center justify-center h-full text-xs" style={{ color: "var(--text-muted)" }}>
                No Git repositories found{filterText ? " matching filter" : " in this folder"}.
              </div>
            ) : (
              filteredRepos.map((repo) => {
                const checked = selectedPaths.has(repo.path);
                return (
                  <div
                    key={repo.path}
                    onClick={() => toggleRepo(repo.path)}
                    className="flex items-center justify-between px-2.5 py-2 rounded text-xs cursor-pointer hover:bg-white/5"
                    style={{
                      backgroundColor: checked ? "var(--accent-teal-soft)" : "transparent",
                    }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {checked ? (
                        <CheckSquare size={15} style={{ color: "var(--accent-teal)" }} className="shrink-0" />
                      ) : (
                        <Square size={15} style={{ color: "var(--text-muted)" }} className="shrink-0" />
                      )}
                      <FolderGit2 size={14} style={{ color: "var(--accent-teal)" }} className="shrink-0" />
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{repo.name}</div>
                        <div className="text-[11px] mono truncate" style={{ color: "var(--text-muted)" }}>
                          {repo.relativePath}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {repo.dirtyCount > 0 && (
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px]"
                          style={{ backgroundColor: "var(--accent-amber-soft)", color: "var(--accent-amber)" }}
                        >
                          {repo.dirtyCount} dirty
                        </span>
                      )}
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px]"
                        style={{ backgroundColor: "var(--bg-elevated)", color: "var(--text-secondary)" }}
                      >
                        <GitBranch size={10} />
                        {repo.branch || "HEAD"}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
              {selectedPaths.size} of {repos.length} repository(ies) selected
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOpenWorkspaceModalOpen(false)}
                className="gk-btn px-3 py-1.5 text-xs"
                style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={selectedPaths.size === 0 || scanning}
                onClick={handleCreate}
                className="gk-btn px-4 py-1.5 text-xs font-semibold"
                style={{ backgroundColor: "var(--accent-teal)", color: "var(--text-inverse)" }}
              >
                Open Workspace ({selectedPaths.size})
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
