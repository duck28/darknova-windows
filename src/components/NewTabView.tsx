import React, { useState } from "react";
import {
  Download,
  FolderGit2,
  FolderOpen,
  FolderPlus,
  FolderSearch,
  Rocket,
  Sparkles,
} from "lucide-react";
import { api } from "../api/tauri";
import { useAppStore } from "../store/useAppStore";
import { OpenKrakenLogo } from "./OpenKrakenLogo";

export const NewTabView: React.FC = () => {
  const { config, openRepoTab, setMainView, setOpenWorkspaceModalOpen, addToast } = useAppStore();
  const [mode, setMode] = useState<"menu" | "clone" | "init">("menu");
  const [cloneUrl, setCloneUrl] = useState("");
  const [destDir, setDestDir] = useState("");
  const [initBranch, setInitBranch] = useState("main");
  const [busy, setBusy] = useState(false);

  const handleOpenFolder = async () => {
    const folder = await api.pickFolder("Open Local Git Repository");
    if (!folder) return;
    try {
      await openRepoTab(folder);
    } catch (err) {
      addToast("error", String(err));
    }
  };

  const handleClone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloneUrl.trim() || !destDir.trim()) return;
    setBusy(true);
    try {
      const root = await api.cloneRepository(cloneUrl.trim(), destDir.trim());
      await openRepoTab(root);
      addToast("success", "Repository cloned");
    } catch (err) {
      addToast("error", `Clone failed: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleInit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!destDir.trim()) return;
    setBusy(true);
    try {
      const root = await api.initRepository(destDir.trim(), initBranch.trim() || "main");
      await openRepoTab(root);
      addToast("success", "Initialized new Git repository");
    } catch (err) {
      addToast("error", String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="flex-1 h-full overflow-y-auto p-4 sm:p-6 md:p-8 flex flex-col"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      <div className="max-w-4xl w-full my-auto mx-auto flex flex-col gap-6">
        {/* Hero */}
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3.5">
            <OpenKrakenLogo size={48} />
            <div>
              <h1 className="text-xl font-bold tracking-tight">OpenKraken</h1>
              <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                Free & Open-Source Git GUI — All Pro features unlocked locally with zero paywalls.
              </p>
            </div>
          </div>
          <button
            onClick={() => setMainView("launchpad")}
            className="gk-btn px-3 py-1.5 text-xs"
            style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
          >
            <Rocket size={13} style={{ color: "var(--accent-teal)" }} /> Open Launchpad
          </button>
        </div>

        {/* Action Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            onClick={handleOpenFolder}
            className="p-4 rounded-lg border text-left hover:border-teal-500/70 transition-colors cursor-pointer flex flex-col gap-2"
            style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
          >
            <FolderOpen size={20} style={{ color: "var(--accent-teal)" }} />
            <div className="font-semibold text-sm">Open a Repo</div>
            <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Browse for an existing local Git repository folder.
            </div>
          </button>

          <button
            onClick={() => setOpenWorkspaceModalOpen(true)}
            className="p-4 rounded-lg border text-left hover:border-teal-500/70 transition-colors cursor-pointer flex flex-col gap-2"
            style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
          >
            <FolderSearch size={20} style={{ color: "var(--accent-blue)" }} />
            <div className="font-semibold text-sm">Open Workspace</div>
            <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Recursively discover all Git repositories inside a directory tree.
            </div>
          </button>

          <button
            onClick={() => setMode(mode === "clone" ? "menu" : "clone")}
            className="p-4 rounded-lg border text-left hover:border-teal-500/70 transition-colors cursor-pointer flex flex-col gap-2"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: mode === "clone" ? "var(--accent-teal)" : "var(--border-default)",
            }}
          >
            <Download size={20} style={{ color: "var(--accent-purple)" }} />
            <div className="font-semibold text-sm">Clone a Repo</div>
            <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Clone from GitHub, GitLab, Gitea, or any SSH/HTTPS URL.
            </div>
          </button>

          <button
            onClick={() => setMode(mode === "init" ? "menu" : "init")}
            className="p-4 rounded-lg border text-left hover:border-teal-500/70 transition-colors cursor-pointer flex flex-col gap-2"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: mode === "init" ? "var(--accent-teal)" : "var(--border-default)",
            }}
          >
            <FolderPlus size={20} style={{ color: "var(--accent-green)" }} />
            <div className="font-semibold text-sm">Init New Repo</div>
            <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Create a brand new local Git repository in any folder.
            </div>
          </button>
        </div>

        {/* Clone Form */}
        {mode === "clone" && (
          <form
            onSubmit={handleClone}
            className="p-4 rounded-lg border flex flex-col gap-3"
            style={{ backgroundColor: "var(--bg-sidebar)", borderColor: "var(--border-default)" }}
          >
            <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--accent-purple)" }}>
              Clone Repository
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                required
                value={cloneUrl}
                onChange={(e) => setCloneUrl(e.target.value)}
                placeholder="https://github.com/user/repo.git"
                className="gk-input text-xs"
              />
              <div className="flex gap-1.5">
                <input
                  required
                  value={destDir}
                  onChange={(e) => setDestDir(e.target.value)}
                  placeholder="Destination folder path"
                  className="gk-input flex-1 text-xs"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const p = await api.pickFolder("Select Parent Folder");
                    if (p) {
                      const repoName =
                        cloneUrl.split("/").pop()?.replace(/\.git$/, "") || "repo";
                      setDestDir(`${p}/${repoName}`);
                    }
                  }}
                  className="gk-btn px-2.5"
                  style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
                >
                  Browse
                </button>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="gk-btn px-4 py-1.5 text-xs"
                style={{ backgroundColor: "var(--accent-teal)", color: "var(--text-inverse)" }}
              >
                {busy ? "Cloning..." : "Clone Repository"}
              </button>
            </div>
          </form>
        )}

        {/* Init Form */}
        {mode === "init" && (
          <form
            onSubmit={handleInit}
            className="p-4 rounded-lg border flex flex-col gap-3"
            style={{ backgroundColor: "var(--bg-sidebar)", borderColor: "var(--border-default)" }}
          >
            <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--accent-green)" }}>
              Initialize Repository
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2 flex gap-1.5">
                <input
                  required
                  value={destDir}
                  onChange={(e) => setDestDir(e.target.value)}
                  placeholder="Target folder path"
                  className="gk-input flex-1 text-xs"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const p = await api.pickFolder("Select Folder to Initialize");
                    if (p) setDestDir(p);
                  }}
                  className="gk-btn px-2.5"
                  style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
                >
                  Browse
                </button>
              </div>
              <input
                value={initBranch}
                onChange={(e) => setInitBranch(e.target.value)}
                placeholder="Initial branch (main)"
                className="gk-input text-xs"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="gk-btn px-4 py-1.5 text-xs"
                style={{ backgroundColor: "var(--accent-green)", color: "#fff" }}
              >
                {busy ? "Initializing..." : "Initialize Repo"}
              </button>
            </div>
          </form>
        )}

        {/* Recent Repositories */}
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider mb-2.5 flex items-center gap-1.5" style={{ color: "var(--text-secondary)" }}>
            <Sparkles size={13} style={{ color: "var(--accent-teal)" }} /> Recent Repositories
          </div>
          {config.recentRepos.length === 0 ? (
            <div
              className="p-6 rounded-lg border text-center text-xs"
              style={{
                backgroundColor: "var(--bg-sidebar)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              No recent repositories yet. Click "Open a Repo" above to get started.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              {config.recentRepos.map((repo) => {
                const name = repo.split(/[\\/]/).filter(Boolean).pop() || repo;
                return (
                  <button
                    key={repo}
                    onClick={() =>
                      openRepoTab(repo).catch((e) => addToast("error", String(e)))
                    }
                    className="p-3 rounded-md border text-left hover:border-teal-500/60 cursor-pointer flex items-center gap-2.5"
                    style={{
                      backgroundColor: "var(--bg-sidebar)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <FolderGit2 size={18} style={{ color: "var(--accent-teal)" }} className="shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{name}</div>
                      <div className="text-[10px] mono truncate" style={{ color: "var(--text-muted)" }}>
                        {repo}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
