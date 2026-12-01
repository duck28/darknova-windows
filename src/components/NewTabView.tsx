import React, { useState } from "react";
import {
  ArrowRight,
  Download,
  FolderGit2,
  FolderOpen,
  FolderPlus,
  FolderSearch,
  Rocket,
} from "lucide-react";
import { api } from "../api/tauri";
import { useAppStore } from "../store/useAppStore";
import { DarknovaLogo } from "./DarknovaLogo";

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

  const actions: {
    id: string;
    title: string;
    detail: string;
    icon: React.ReactNode;
    active?: boolean;
    run: () => void;
  }[] = [
    {
      id: "open",
      title: "Open a repo",
      detail: "Browse for an existing local Git repository folder.",
      icon: <FolderOpen size={15} strokeWidth={1.5} />,
      run: handleOpenFolder,
    },
    {
      id: "workspace",
      title: "Open workspace",
      detail: "Discover every Git repository inside a directory tree.",
      icon: <FolderSearch size={15} strokeWidth={1.5} />,
      run: () => setOpenWorkspaceModalOpen(true),
    },
    {
      id: "clone",
      title: "Clone a repo",
      detail: "From GitHub, GitLab, Gitea, or any SSH/HTTPS URL.",
      icon: <Download size={15} strokeWidth={1.5} />,
      active: mode === "clone",
      run: () => setMode(mode === "clone" ? "menu" : "clone"),
    },
    {
      id: "init",
      title: "Init new repo",
      detail: "Create a new local Git repository in any folder.",
      icon: <FolderPlus size={15} strokeWidth={1.5} />,
      active: mode === "init",
      run: () => setMode(mode === "init" ? "menu" : "init"),
    },
  ];

  return (
    <div
      className="flex-1 h-full overflow-y-auto p-4 sm:p-6 md:p-10 flex flex-col"
      style={{ backgroundColor: "var(--bg)" }}
    >
      <div className="max-w-4xl w-full my-auto mx-auto flex flex-col gap-10">
        {/* Hero */}
        <div className="flex items-end justify-between flex-wrap gap-6">
          <div className="flex flex-col gap-5 min-w-0">
            <DarknovaLogo size={36} />
            <h1 className="dn-display text-[clamp(44px,8vw,84px)] m-0">Darknova</h1>
            <p className="text-[13px] m-0" style={{ color: "var(--soft)" }}>
              A free, open-source Git client. Every feature included, no account, no telemetry.
            </p>
          </div>
          <button onClick={() => setMainView("launchpad")} className="dn-btn px-3 h-8">
            <Rocket size={13} strokeWidth={1.5} /> Launchpad
          </button>
        </div>

        {/* Actions: numbered rows split by hairlines */}
        <div>
          <div className="dn-label pb-2.5">Start</div>
          <div
            className="grid grid-cols-1 md:grid-cols-2 border-t"
            style={{ borderColor: "var(--line)" }}
          >
            {actions.map((a, idx) => (
              <button
                key={a.id}
                onClick={a.run}
                className={`group flex items-start gap-4 px-3 py-4 text-left cursor-pointer border-b dn-hover ${
                  idx % 2 === 0 ? "md:border-r" : ""
                } ${a.active ? "dn-selected" : ""}`}
                style={{ borderColor: "var(--line)", backgroundColor: "transparent" }}
              >
                <span className="mono text-[12px] pt-px" style={{ color: "var(--muted)" }}>
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <span className="flex-1 min-w-0 flex flex-col gap-1">
                  <span className="flex items-center gap-2 text-[13px] font-semibold">
                    <span className="flex" style={{ color: "var(--soft)" }}>
                      {a.icon}
                    </span>
                    {a.title}
                  </span>
                  <span className="text-xs" style={{ color: "var(--soft)" }}>
                    {a.detail}
                  </span>
                </span>
                <ArrowRight
                  size={14}
                  strokeWidth={1.5}
                  className="mt-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                  style={{ color: "var(--fg)" }}
                />
              </button>
            ))}
          </div>
        </div>

        {/* Clone Form */}
        {mode === "clone" && (
          <form
            onSubmit={handleClone}
            className="dn-animate-in flex flex-col gap-3 border-t pt-4"
            style={{ borderColor: "var(--line)" }}
          >
            <div className="dn-label">Clone repository</div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                required
                value={cloneUrl}
                onChange={(e) => setCloneUrl(e.target.value)}
                placeholder="https://github.com/user/repo.git"
                className="dn-input text-xs mono"
              />
              <div className="flex gap-1.5">
                <input
                  required
                  value={destDir}
                  onChange={(e) => setDestDir(e.target.value)}
                  placeholder="Destination folder path"
                  className="dn-input flex-1 min-w-0 text-xs mono"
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
                  className="dn-btn px-2.5"
                >
                  Browse
                </button>
              </div>
            </div>
            <div className="flex justify-end">
              <button type="submit" disabled={busy} className="dn-btn dn-btn-primary px-4 h-8">
                {busy ? "Cloning..." : "Clone repository"}
              </button>
            </div>
          </form>
        )}

        {/* Init Form */}
        {mode === "init" && (
          <form
            onSubmit={handleInit}
            className="dn-animate-in flex flex-col gap-3 border-t pt-4"
            style={{ borderColor: "var(--line)" }}
          >
            <div className="dn-label">Initialize repository</div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2 flex gap-1.5">
                <input
                  required
                  value={destDir}
                  onChange={(e) => setDestDir(e.target.value)}
                  placeholder="Target folder path"
                  className="dn-input flex-1 min-w-0 text-xs mono"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const p = await api.pickFolder("Select Folder to Initialize");
                    if (p) setDestDir(p);
                  }}
                  className="dn-btn px-2.5"
                >
                  Browse
                </button>
              </div>
              <input
                value={initBranch}
                onChange={(e) => setInitBranch(e.target.value)}
                placeholder="Initial branch (main)"
                className="dn-input text-xs mono"
              />
            </div>
            <div className="flex justify-end">
              <button type="submit" disabled={busy} className="dn-btn dn-btn-primary px-4 h-8">
                {busy ? "Initializing..." : "Initialize repo"}
              </button>
            </div>
          </form>
        )}

        {/* Recent Repositories */}
        <div>
          <div className="dn-label pb-2.5">Recent repositories</div>
          {config.recentRepos.length === 0 ? (
            <div
              className="py-6 border-t text-xs"
              style={{ borderColor: "var(--line)", color: "var(--muted)" }}
            >
              No recent repositories yet. Open a repo above to get started.
            </div>
          ) : (
            <div className="border-t" style={{ borderColor: "var(--line)" }}>
              {config.recentRepos.map((repo) => {
                const name = repo.split(/[\\/]/).filter(Boolean).pop() || repo;
                return (
                  <button
                    key={repo}
                    onClick={() => openRepoTab(repo).catch((e) => addToast("error", String(e)))}
                    className="w-full px-3 py-2 border-b text-left cursor-pointer flex items-center gap-3 dn-hover"
                    style={{ borderColor: "var(--line)", backgroundColor: "transparent" }}
                  >
                    <FolderGit2
                      size={14}
                      strokeWidth={1.5}
                      style={{ color: "var(--soft)" }}
                      className="shrink-0"
                    />
                    <span className="text-[13px] font-medium truncate shrink-0 max-w-[45%]">
                      {name}
                    </span>
                    <span
                      className="flex-1 min-w-0 text-[11px] mono truncate text-right"
                      style={{ color: "var(--muted)" }}
                    >
                      {repo}
                    </span>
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
