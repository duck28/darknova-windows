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
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {/* Left Workspaces List */}
      <div
        className="@container w-full max-h-44 border-b md:max-h-none md:w-60 lg:w-64 md:border-b-0 md:border-r p-3 flex flex-col gap-2 shrink-0 min-w-0 overflow-x-hidden"
        style={{ backgroundColor: "var(--bg-sidebar)", borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center justify-between gap-2 min-w-0">
          <span className="min-w-0 text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5" style={{ color: "var(--text-secondary)" }}>
            <Layers size={14} className="shrink-0" style={{ color: "var(--accent-teal)" }} />
            <span className="truncate">Workspaces</span>
          </span>
          {/* Labels only when the column is wide enough; icon-only (with tooltips) otherwise */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => setOpenWorkspaceModalOpen(true)}
              className="gk-btn px-2 py-1 text-xs whitespace-nowrap"
              style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
              title="Scan: open folder & recursively discover Git repos"
              aria-label="Scan folder for repositories"
            >
              <FolderSearch size={12} className="shrink-0" />
              <span className="hidden @[17.5rem]:inline">Scan</span>
            </button>
            <button
              onClick={() => setCreating(true)}
              className="gk-btn px-2 py-1 text-xs whitespace-nowrap"
              style={{ backgroundColor: "var(--accent-teal)", color: "var(--text-inverse)" }}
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
              className="gk-input flex-1 min-w-0 text-xs py-1"
            />
            <button
              type="submit"
              className="gk-btn px-2 text-xs shrink-0"
              style={{ backgroundColor: "var(--accent-green)", color: "#fff" }}
            >
              Add
            </button>
          </form>
        )}

        <div className="flex-1 overflow-y-auto flex flex-col gap-1 mt-1">
          {config.workspaces.map((ws) => (
            <div
              key={ws.id}
              onClick={() => selectWs(ws.id)}
              style={{
                backgroundColor:
                  ws.id === selectedId ? "var(--accent-teal-soft)" : "transparent",
                color: ws.id === selectedId ? "var(--accent-teal)" : "var(--text-primary)",
              }}
              className="group flex items-center justify-between gap-2 px-2.5 py-2 rounded text-xs cursor-pointer hover:bg-white/5 min-w-0"
              title={ws.name}
            >
              <div className="min-w-0 flex-1">
                <div className="font-semibold truncate">{ws.name}</div>
                <div className="text-[10px] truncate" style={{ color: "var(--text-muted)" }}>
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
                className="opacity-0 group-hover:opacity-75 hover:!opacity-100 cursor-pointer shrink-0"
                title="Delete workspace"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
          {config.workspaces.length === 0 && (
            <div className="text-xs py-6 text-center" style={{ color: "var(--text-muted)" }}>
              Create a workspace to group & manage related repositories together.
            </div>
          )}
        </div>
      </div>

      {/* Right Workspace Detail */}
      <div className="flex-1 min-w-0 p-4 md:p-6 overflow-y-auto">
        {!selectedWs ? (
          <div className="flex flex-col items-center justify-center h-full gap-2 text-center" style={{ color: "var(--text-muted)" }}>
            <Layers size={32} />
            <div className="text-sm">Select or create a Workspace</div>
          </div>
        ) : (
          <div className="max-w-5xl mx-auto flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h1 className="text-lg font-bold truncate">{selectedWs.name}</h1>
                <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                  {selectedWs.repoPaths.length} repositories in workspace
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleAddRepoToWs}
                  className="gk-btn px-3 py-1.5 text-xs"
                  style={{ backgroundColor: "var(--accent-teal)", color: "var(--text-inverse)" }}
                >
                  <FolderPlus size={13} /> Add Repository
                </button>
                <button
                  onClick={handleBulkFetch}
                  disabled={loading || selectedWs.repoPaths.length === 0}
                  className="gk-btn px-3 py-1.5 text-xs"
                  style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
                >
                  <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Fetch All
                </button>
                <button
                  onClick={handleBulkPull}
                  disabled={loading || selectedWs.repoPaths.length === 0}
                  className="gk-btn px-3 py-1.5 text-xs"
                  style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
                >
                  <ArrowDownToLine size={13} /> Pull All
                </button>
              </div>
            </div>

            <div
              className="rounded-lg border overflow-x-auto"
              style={{ borderColor: "var(--border-default)" }}
            >
              <table className="w-full min-w-[540px] text-left text-xs border-collapse">
                <thead>
                  <tr
                    className="border-b text-[11px] uppercase"
                    style={{
                      backgroundColor: "var(--bg-chrome)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    <th className="py-2 px-3">Repository</th>
                    <th className="py-2 px-3">Branch</th>
                    <th className="py-2 px-3">Changes</th>
                    <th className="py-2 px-3">Sync</th>
                    <th className="py-2 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {summaries.map((s) => (
                    <tr
                      key={s.path}
                      className="border-b hover:bg-white/5"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <td className="py-2.5 px-3">
                        <div className="font-semibold">{s.name}</div>
                        <div className="text-[11px] mono truncate max-w-xs" style={{ color: "var(--text-muted)" }}>
                          {s.path}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded" style={{ backgroundColor: "var(--bg-elevated)" }}>
                          <GitBranch size={11} style={{ color: "var(--accent-teal)" }} />
                          {s.branch || (s.isValid ? "detached" : "invalid")}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        {s.dirtyCount > 0 ? (
                          <span style={{ color: "var(--accent-amber)" }}>{s.dirtyCount} uncommitted</span>
                        ) : (
                          <span style={{ color: "var(--accent-green)" }}>Clean</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 mono">
                        ↑{s.ahead} ↓{s.behind}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => openRepoTab(s.path)}
                            className="gk-btn px-2.5 py-1 text-[11px]"
                            style={{ backgroundColor: "var(--accent-teal-soft)", color: "var(--accent-teal)" }}
                          >
                            Open Tab
                          </button>
                          <button
                            onClick={() => handleRemoveRepo(s.path)}
                            className="gk-btn p-1"
                            style={{ color: "var(--accent-red)" }}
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
                      <td colSpan={5} className="py-8 text-center" style={{ color: "var(--text-muted)" }}>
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
