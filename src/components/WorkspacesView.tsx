import React, { useEffect, useState } from "react";
import {
  ArrowDownToLine,
  FolderPlus,
  FolderSearch,
  GitBranch,
  Layers,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { api } from "../api/tauri";
import { useAppStore } from "../store/useAppStore";
import type { WorkspaceConfig, WorkspaceRepoSummary } from "../types/git";

export const WorkspacesView: React.FC = () => {
  const {
    config,
    saveConfig,
    openRepoTab,
    setOpenWorkspaceModalOpen,
    selectedWorkspaceId,
    setSelectedWorkspaceId,
    addToast,
  } = useAppStore();
  const [selectedId, setSelectedId] = useState<string | null>(
    selectedWorkspaceId || config.workspaces[0]?.id || null
  );
  const [summaries, setSummaries] = useState<WorkspaceRepoSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [newWsName, setNewWsName] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (selectedWorkspaceId) {
      setSelectedId(selectedWorkspaceId);
    }
  }, [selectedWorkspaceId]);

  const selectWs = (id: string | null) => {
    setSelectedId(id);
    setSelectedWorkspaceId(id);
  };

  const selectedWs = config.workspaces.find((w) => w.id === selectedId) || null;

  const refreshSummaries = async (ws: WorkspaceConfig | null) => {
    if (!ws || ws.repoPaths.length === 0) {
      setSummaries([]);
      return;
    }
    setLoading(true);
    try {
      const res = await api.getWorkspaceSummaries(ws.repoPaths);
      setSummaries(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshSummaries(selectedWs);
  }, [selectedId, selectedWs?.repoPaths.join("|")]);

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWsName.trim()) return;
    const ws: WorkspaceConfig = {
      id: `ws-${Date.now()}`,
      name: newWsName.trim(),
      description: "",
      repoPaths: [],
    };
    const next = { ...config, workspaces: [...config.workspaces, ws] };
    await saveConfig(next);
    setSelectedId(ws.id);
    setNewWsName("");
    setCreating(false);
  };

  const handleAddRepoToWs = async () => {
    if (!selectedWs) return;
    const folder = await api.pickFolder("Add Repository to Workspace");
    if (!folder) return;
    try {
      const root = await api.openRepository(folder);
      if (selectedWs.repoPaths.includes(root)) return;
      const updated = config.workspaces.map((w) =>
        w.id === selectedWs.id ? { ...w, repoPaths: [...w.repoPaths, root] } : w
      );
      await saveConfig({ ...config, workspaces: updated });
      addToast("success", `Added ${root} to ${selectedWs.name}`);
    } catch (err) {
      addToast("error", String(err));
    }
  };

  const handleRemoveRepo = async (repoPath: string) => {
    if (!selectedWs) return;
    const updated = config.workspaces.map((w) =>
      w.id === selectedWs.id
        ? { ...w, repoPaths: w.repoPaths.filter((p) => p !== repoPath) }
        : w
    );
    await saveConfig({ ...config, workspaces: updated });
  };

  const handleBulkFetch = async () => {
    if (!selectedWs) return;
    setLoading(true);
    let ok = 0;
    for (const p of selectedWs.repoPaths) {
      try {
        await api.fetchAll(p);
        ok++;
      } catch {
        // continue
      }
    }
    await refreshSummaries(selectedWs);
    addToast("success", `Fetched ${ok}/${selectedWs.repoPaths.length} repositories`);
  };

  const handleBulkPull = async () => {
    if (!selectedWs) return;
    setLoading(true);
    let ok = 0;
    for (const p of selectedWs.repoPaths) {
      try {
        await api.pullRepo(p, "default");
        ok++;
      } catch {
        // continue
      }
    }
    await refreshSummaries(selectedWs);
    addToast("success", `Pulled ${ok}/${selectedWs.repoPaths.length} repositories`);
  };

  return (
    <div
      className="flex-1 h-full flex flex-col md:flex-row overflow-hidden"
      style={{ backgroundColor: "var(--bg)" }}
    >
      {/* Left Workspaces List */}
      <div
        className="@container w-full max-h-44 border-b md:max-h-none md:w-60 lg:w-64 md:border-b-0 md:border-r p-3 flex flex-col gap-2 shrink-0 min-w-0 overflow-x-hidden"
        style={{ backgroundColor: "var(--panel)", borderColor: "var(--line)" }}
      >
        <div className="flex items-center justify-between gap-2 min-w-0">
          <span className="dn-label min-w-0 flex items-center gap-1.5">
            <Layers size={12} className="shrink-0" />
            <span className="truncate">Workspaces</span>
          </span>
          {/* Labels only when the column is wide enough; icon-only (with tooltips) otherwise */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => setOpenWorkspaceModalOpen(true)}
              className="dn-btn px-2 whitespace-nowrap"
              title="Scan: open folder & recursively discover Git repos"
              aria-label="Scan folder for repositories"
            >
              <FolderSearch size={12} className="shrink-0" />
              <span className="hidden @[17.5rem]:inline">Scan</span>
            </button>
            <button
              onClick={() => setCreating(true)}
              className="dn-btn dn-btn-primary px-2 whitespace-nowrap"
              title="New workspace"
              aria-label="New workspace"
            >
              <Plus size={12} className="shrink-0" />
              <span className="hidden @[17.5rem]:inline">New</span>
            </button>
          </div>
        </div>

        {creating && (
          <form onSubmit={handleCreateWorkspace} className="flex gap-1 min-w-0">
            <input
              autoFocus
              value={newWsName}
              onChange={(e) => setNewWsName(e.target.value)}
              placeholder="Workspace name..."
              className="dn-input flex-1 min-w-0 text-xs py-1"
            />
            <button
              type="submit"
              className="dn-btn dn-btn-primary px-2 shrink-0"
            >
              Add
            </button>
          </form>
        )}

        <div className="flex-1 overflow-y-auto flex flex-col mt-1 -mx-3 border-t" style={{ borderColor: "var(--line)" }}>
          {config.workspaces.map((ws) => (
            <div
              key={ws.id}
              onClick={() => selectWs(ws.id)}
              style={{ borderColor: "var(--line)" }}
              className={`group flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer border-b dn-hover min-w-0 ${
                ws.id === selectedId ? "dn-selected" : ""
              }`}
              title={ws.name}
            >
              <div className="min-w-0 flex-1">
                <div className="font-semibold truncate">{ws.name}</div>
                <div className="mono text-[10.5px] truncate" style={{ color: "var(--muted)" }}>
                  {ws.repoPaths.length} repo(s)
                </div>
              </div>
              <button
                onClick={async (e) => {
                  e.stopPropagation();
                  const next = {
                    ...config,
                    workspaces: config.workspaces.filter((w) => w.id !== ws.id),
                  };
                  await saveConfig(next);
                  if (selectedId === ws.id) {
                    setSelectedId(next.workspaces[0]?.id || null);
                  }
                }}
                className="dn-icon-btn w-6 h-6 opacity-0 group-hover:opacity-75 hover:!opacity-100 shrink-0"
                title="Delete workspace"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
          {config.workspaces.length === 0 && (
            <div className="text-xs px-3 py-6" style={{ color: "var(--muted)" }}>
              Create a workspace to group & manage related repositories together.
            </div>
          )}
        </div>
      </div>

      {/* Right Workspace Detail */}
      <div className="flex-1 min-w-0 p-4 md:p-6 overflow-y-auto">
        {!selectedWs ? (
          <div className="flex flex-col items-center justify-center h-full gap-3 text-center" style={{ color: "var(--muted)" }}>
            <Layers size={24} />
            <div className="dn-display text-3xl">No workspace</div>
            <div className="text-xs">Select or create a workspace.</div>
          </div>
        ) : (
          <div className="max-w-5xl mx-auto flex flex-col gap-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0 flex flex-col gap-2">
                <span className="dn-label">Workspace</span>
                <h1 className="dn-display text-[clamp(28px,4vw,44px)] m-0 truncate">{selectedWs.name}</h1>
                <p className="text-xs m-0" style={{ color: "var(--soft)" }}>
                  <span className="mono">{selectedWs.repoPaths.length}</span> repositories
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleAddRepoToWs}
                  className="dn-btn dn-btn-primary px-3"
                >
                  <FolderPlus size={13} /> Add repository
                </button>
                <button
                  onClick={handleBulkFetch}
                  disabled={loading || selectedWs.repoPaths.length === 0}
                  className="dn-btn px-3"
                >
                  <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Fetch all
                </button>
                <button
                  onClick={handleBulkPull}
                  disabled={loading || selectedWs.repoPaths.length === 0}
                  className="dn-btn px-3"
                >
                  <ArrowDownToLine size={13} /> Pull all
                </button>
              </div>
            </div>

            <div className="border-t overflow-x-auto" style={{ borderColor: "var(--line-strong)" }}>
              <table className="w-full min-w-[540px] text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b" style={{ borderColor: "var(--line)" }}>
                    <th className="dn-label py-2 px-3">Repository</th>
                    <th className="dn-label py-2 px-3">Branch</th>
                    <th className="dn-label py-2 px-3">Changes</th>
                    <th className="dn-label py-2 px-3">Sync</th>
                    <th className="dn-label py-2 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {summaries.map((s) => (
                    <tr
                      key={s.path}
                      className="border-b dn-hover"
                      style={{ borderColor: "var(--line)" }}
                    >
                      <td className="py-2.5 px-3">
                        <div className="font-semibold">{s.name}</div>
                        <div className="text-[11px] mono truncate max-w-xs" style={{ color: "var(--muted)" }}>
                          {s.path}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className="mono inline-flex items-center gap-1 px-1.5 text-[11px] border"
                          style={{ borderColor: "var(--line-strong)" }}
                        >
                          <GitBranch size={11} />
                          {s.branch || (s.isValid ? "detached" : "invalid")}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        {s.dirtyCount > 0 ? (
                          <span className="flex items-center gap-1.5" style={{ color: "var(--warning)" }}>
                            <span className="dn-dot" style={{ backgroundColor: "var(--warning)" }} />
                            <span className="mono">{s.dirtyCount}</span> uncommitted
                          </span>
                        ) : (
                          <span className="flex items-center gap-1.5" style={{ color: "var(--soft)" }}>
                            <span className="dn-dot" style={{ backgroundColor: "var(--success)" }} />
                            Clean
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 mono">
                        ↑{s.ahead} ↓{s.behind}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => openRepoTab(s.path)}
                            className="dn-btn px-2.5 h-6 min-h-0"
                          >
                            Open tab
                          </button>
                          <button
                            onClick={() => handleRemoveRepo(s.path)}
                            className="dn-icon-btn w-6 h-6"
                            style={{ color: "var(--danger)" }}
                            title="Remove from workspace"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {summaries.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center" style={{ color: "var(--muted)" }}>
                        No repositories added to this workspace yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
