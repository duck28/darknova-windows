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
        className="dn-animate-in dn-surface w-[680px] max-w-[94vw] h-[560px] max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div
          className="pl-4 pr-2 h-12 border-b flex items-center justify-between gap-2"
          style={{ borderColor: "var(--line)" }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <FolderSearch size={16} className="shrink-0" />
            <h2 className="dn-heading text-lg m-0 truncate">Open workspace</h2>
            <span className="dn-label hidden sm:inline">Recursive discovery</span>
          </div>
          <button
            onClick={() => setOpenWorkspaceModalOpen(false)}
            className="dn-icon-btn w-8 h-8 shrink-0"
            title="Close"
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
              className="dn-input flex-1 min-w-[220px] text-xs mono"
            />
            <button
              type="button"
              onClick={handleBrowse}
              className="dn-btn dn-btn-primary px-3"
            >
              Browse folder...
            </button>
            <select
              value={maxDepth}
              onChange={(e) => setMaxDepth(Number(e.target.value))}
              className="dn-input text-xs"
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
              className="dn-btn px-2.5"
            >
              <RefreshCw size={12} className={scanning ? "animate-spin" : ""} /> Scan
            </button>
          </div>

          {/* Workspace Name + Filter + Bulk Select */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              value={workspaceName}
              onChange={(e) => setWorkspaceName(e.target.value)}
              placeholder="Workspace name"
              className="dn-input text-xs w-full sm:w-52"
            />

            <div className="flex flex-wrap items-center gap-2 flex-1 justify-end min-w-0">
              <div className="relative flex-1 sm:flex-initial min-w-[140px]">
                <Search
                  size={12}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2"
                  style={{ color: "var(--muted)" }}
                />
                <input
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Filter discovered repos..."
                  className="dn-input pl-7 text-xs w-full sm:w-44"
                />
              </div>
              <button
                type="button"
                disabled={repos.length === 0}
                onClick={() => setSelectedPaths(new Set(repos.map((r) => r.path)))}
                className="dn-btn px-2"
              >
                Select all
              </button>
              <button
                type="button"
                disabled={repos.length === 0}
                onClick={() => setSelectedPaths(new Set())}
                className="dn-btn px-2"
              >
                Clear
              </button>
            </div>
          </div>

          {/* Discovered Repos List */}
          <div
            className="flex-1 min-h-0 border-t border-b overflow-y-auto flex flex-col"
            style={{ borderColor: "var(--line)" }}
          >
            {scanning ? (
              <div className="flex items-center justify-center h-full text-xs" style={{ color: "var(--soft)" }}>
                <RefreshCw size={15} className="animate-spin mr-2" /> Scanning folder tree for Git repositories...
              </div>
            ) : !hasScanned ? (
              <div className="flex flex-col items-center justify-center h-full gap-2 text-xs text-center px-4" style={{ color: "var(--muted)" }}>
                <Layers size={22} />
                <span>Pick a parent folder to recursively discover all Git repositories inside it.</span>
              </div>
            ) : filteredRepos.length === 0 ? (
              <div className="flex items-center justify-center h-full text-xs" style={{ color: "var(--muted)" }}>
                No Git repositories found{filterText ? " matching filter" : " in this folder"}.
              </div>
            ) : (
              filteredRepos.map((repo) => {
                const checked = selectedPaths.has(repo.path);
                return (
                  <div
                    key={repo.path}
                    onClick={() => toggleRepo(repo.path)}
                    className={`flex items-center justify-between px-2.5 py-2 text-xs cursor-pointer border-b dn-hover ${
                      checked ? "dn-selected" : ""
                    }`}
                    style={{ borderColor: "var(--line)" }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {checked ? (
                        <CheckSquare size={15} style={{ color: "var(--fg)" }} className="shrink-0" />
                      ) : (
                        <Square size={15} style={{ color: "var(--muted)" }} className="shrink-0" />
                      )}
                      <FolderGit2 size={14} style={{ color: "var(--soft)" }} className="shrink-0" />
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{repo.name}</div>
                        <div className="text-[11px] mono truncate" style={{ color: "var(--muted)" }}>
                          {repo.relativePath}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {repo.dirtyCount > 0 && (
                        <span
                          className="mono flex items-center gap-1.5 text-[10.5px]"
                          style={{ color: "var(--warning)" }}
                        >
                          <span className="dn-dot" style={{ backgroundColor: "var(--warning)" }} />
                          {repo.dirtyCount}
                        </span>
                      )}
                      <span
                        className="mono inline-flex items-center gap-1 px-1.5 text-[11px] border"
                        style={{ borderColor: "var(--line-strong)", color: "var(--soft)" }}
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
            <span className="text-xs" style={{ color: "var(--soft)" }}>
              <span className="mono">{selectedPaths.size}</span> of{" "}
              <span className="mono">{repos.length}</span> repository(ies) selected
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOpenWorkspaceModalOpen(false)}
                className="dn-btn px-3"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={selectedPaths.size === 0 || scanning}
                onClick={handleCreate}
                className="dn-btn dn-btn-primary px-4"
              >
                Open workspace ({selectedPaths.size})
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
