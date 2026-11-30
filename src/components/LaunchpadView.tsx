import React, { useEffect, useMemo, useState } from "react";
import {
  CircleDot,
  ExternalLink,
  FolderGit2,
  GitBranch,
  GitPullRequest,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  Settings,
} from "lucide-react";
import { api } from "../api/tauri";
import { useAppStore } from "../store/useAppStore";
import type { LaunchpadData } from "../types/git";

export const LaunchpadView: React.FC = () => {
  const { config, openRepoTab, setSettingsOpen, addToast } = useAppStore();
  const [data, setData] = useState<LaunchpadData | null>(null);
  const [loading, setLoading] = useState(false);
  const [filterText, setFilterText] = useState("");
  const [selectedWsId, setSelectedWsId] = useState<string>("all");
  const [createPrOpen, setCreatePrOpen] = useState(false);

  // Create PR modal fields
  const [prRepo, setPrRepo] = useState("");
  const [prTitle, setPrTitle] = useState("");
  const [prBody, setPrBody] = useState("");
  const [prHead, setPrHead] = useState("");
  const [prBase, setPrBase] = useState("main");
  const [prDraft, setPrDraft] = useState(false);

  const repoPaths = useMemo(() => {
    if (selectedWsId !== "all") {
      const ws = config.workspaces.find((w) => w.id === selectedWsId);
      return ws ? ws.repoPaths : [];
    }
    const set = new Set<string>([
      ...config.openTabs,
      ...config.recentRepos.slice(0, 8),
      ...config.workspaces.flatMap((w) => w.repoPaths),
    ]);
    return Array.from(set);
  }, [config, selectedWsId]);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getLaunchpadSummary(repoPaths);
      setData(res);
    } catch (err) {
      addToast("error", String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [repoPaths.join("|")]);

  const q = filterText.trim().toLowerCase();
  const prs = (data?.pullRequests || []).filter(
    (p) =>
      !q ||
      p.title.toLowerCase().includes(q) ||
      p.repoName.toLowerCase().includes(q) ||
      p.author.toLowerCase().includes(q)
  );
  const issues = (data?.issues || []).filter(
    (i) =>
      !q ||
      i.title.toLowerCase().includes(q) ||
      i.repoName.toLowerCase().includes(q) ||
      i.author.toLowerCase().includes(q)
  );
  const wip = (data?.wipRepos || []).filter(
    (w) => !q || w.name.toLowerCase().includes(q)
  );

  const handleCreatePr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prRepo) return;
    try {
      const pr = await api.createPullRequest(
        prRepo,
        prTitle.trim(),
        prBody.trim(),
        prHead.trim(),
        prBase.trim(),
        prDraft
      );
      addToast("success", `Created PR #${pr.number}`);
      setCreatePrOpen(false);
      await load();
    } catch (err) {
      addToast("error", String(err));
    }
  };

  return (
    <div
      className="flex-1 h-full overflow-y-auto p-6"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      <div className="max-w-6xl mx-auto flex flex-col gap-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Rocket size={22} style={{ color: "var(--accent-teal)" }} />
            <div>
              <h1 className="text-lg font-bold">Launchpad</h1>
              <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                Unified Pull Requests, Issues & Work In Progress across all repositories
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <select
              value={selectedWsId}
              onChange={(e) => setSelectedWsId(e.target.value)}
              className="gk-input text-xs"
            >
              <option value="all">All Tracked Repos ({repoPaths.length})</option>
              {config.workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  Workspace: {w.name}
                </option>
              ))}
            </select>

            <div className="relative flex-1 sm:flex-initial">
              <Search
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Filter PRs, issues, repos..."
                className="gk-input pl-8 text-xs w-full sm:w-48"
              />
            </div>

            <button
              onClick={() => {
                setPrRepo(repoPaths[0] || "");
                setCreatePrOpen(true);
              }}
              disabled={repoPaths.length === 0}
              className="gk-btn px-3 py-1.5 text-xs"
              style={{ backgroundColor: "var(--accent-teal)", color: "var(--text-inverse)" }}
            >
              <Plus size={13} /> New PR
            </button>

            <button
              onClick={load}
              disabled={loading}
              className="gk-btn px-3 py-1.5 text-xs"
              style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh
            </button>

            <button
              onClick={() => setSettingsOpen(true, "forges")}
              className="gk-btn px-2.5 py-1.5 text-xs"
              style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
              title="Configure GitHub / GitLab / Gitea tokens"
            >
              <Settings size={13} /> Accounts
            </button>
          </div>
        </div>

        {/* WIP Across Repos */}
        <section
          className="rounded-lg border p-4"
          style={{ backgroundColor: "var(--bg-sidebar)", borderColor: "var(--border-subtle)" }}
        >
          <h2 className="text-xs font-semibold uppercase tracking-wider mb-3 flex items-center gap-2" style={{ color: "var(--text-secondary)" }}>
            <FolderGit2 size={14} style={{ color: "var(--accent-amber)" }} />
            Work In Progress ({wip.length})
          </h2>
          {wip.length === 0 ? (
            <div className="text-xs" style={{ color: "var(--text-muted)" }}>
              All tracked repositories have clean working trees and are synced.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {wip.map((w) => (
                <div
                  key={w.path}
                  onClick={() => openRepoTab(w.path)}
                  className="p-3 rounded-md border cursor-pointer hover:border-teal-500/60 flex items-center justify-between"
                  style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-xs truncate">{w.name}</div>
                    <div className="text-[11px] flex items-center gap-1.5 mt-0.5" style={{ color: "var(--text-secondary)" }}>
                      <GitBranch size={11} />
                      <span className="truncate">{w.branch || "detached"}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] shrink-0">
                    {w.dirtyCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded" style={{ backgroundColor: "var(--accent-amber-soft)", color: "var(--accent-amber)" }}>
                        {w.dirtyCount} dirty
                      </span>
                    )}
                    {w.ahead > 0 && <span style={{ color: "var(--accent-green)" }}>↑{w.ahead}</span>}
                    {w.behind > 0 && <span style={{ color: "var(--accent-red)" }}>↓{w.behind}</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* PRs + Issues Columns */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Pull Requests */}
          <section
            className="rounded-lg border p-4 flex flex-col gap-2.5"
            style={{ backgroundColor: "var(--bg-sidebar)", borderColor: "var(--border-subtle)" }}
          >
            <h2 className="text-xs font-semibold uppercase tracking-wider flex items-center gap-2" style={{ color: "var(--text-secondary)" }}>
              <GitPullRequest size={14} style={{ color: "var(--accent-green)" }} />
              Open Pull Requests ({prs.length})
            </h2>
            {prs.length === 0 ? (
              <div className="text-xs py-4" style={{ color: "var(--text-muted)" }}>
                No open pull requests found. Add a GitHub/GitLab/Gitea token in Settings for private repos.
              </div>
            ) : (
              prs.map((pr) => (
                <div
                  key={`${pr.repoPath}-${pr.id}`}
                  className="p-3 rounded-md border flex flex-col gap-1.5"
                  style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold">
                        <span style={{ color: "var(--accent-teal)" }}>#{pr.number}</span>{" "}
                        {pr.title}
                      </div>
                      <div className="text-[11px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
                        {pr.repoName} · {pr.author} ·{" "}
                        <span className="mono">{pr.sourceBranch}</span> →{" "}
                        <span className="mono">{pr.targetBranch}</span>
                      </div>
                    </div>
                    <button
                      onClick={() => api.openExternalUrl(pr.url)}
                      className="p-1 rounded hover:bg-white/10 cursor-pointer shrink-0"
                      title="Open in Browser"
                    >
                      <ExternalLink size={13} />
                    </button>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <button
                      onClick={async () => {
                        try {
                          await api.checkoutPullRequest(pr.repoPath, pr.number, pr.sourceBranch);
                          await openRepoTab(pr.repoPath);
                          addToast("success", `Checked out PR #${pr.number}`);
                        } catch (e) {
                          addToast("error", String(e));
                        }
                      }}
                      className="gk-btn px-2 py-1 text-[11px]"
                      style={{ backgroundColor: "var(--accent-teal-soft)", color: "var(--accent-teal)" }}
                    >
                      Checkout PR Branch
                    </button>
                    <button
                      onClick={() => openRepoTab(pr.repoPath)}
                      className="gk-btn px-2 py-1 text-[11px]"
                      style={{ backgroundColor: "var(--bg-chrome)" }}
                    >
                      Open Repo
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>

          {/* Issues */}
          <section
            className="rounded-lg border p-4 flex flex-col gap-2.5"
            style={{ backgroundColor: "var(--bg-sidebar)", borderColor: "var(--border-subtle)" }}
          >
            <h2 className="text-xs font-semibold uppercase tracking-wider flex items-center gap-2" style={{ color: "var(--text-secondary)" }}>
              <CircleDot size={14} style={{ color: "var(--accent-purple)" }} />
              Open Issues ({issues.length})
            </h2>
            {issues.length === 0 ? (
              <div className="text-xs py-4" style={{ color: "var(--text-muted)" }}>
                No open issues found.
              </div>
            ) : (
              issues.map((iss) => (
                <div
                  key={`${iss.repoPath}-${iss.id}`}
                  className="p-3 rounded-md border flex flex-col gap-1.5"
                  style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold">
                        <span style={{ color: "var(--accent-purple)" }}>#{iss.number}</span>{" "}
                        {iss.title}
                      </div>
                      <div className="text-[11px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
                        {iss.repoName} · opened by {iss.author}
                      </div>
                    </div>
                    <button
                      onClick={() => api.openExternalUrl(iss.url)}
                      className="p-1 rounded hover:bg-white/10 cursor-pointer shrink-0"
                    >
                      <ExternalLink size={13} />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {iss.labels.map((lbl) => (
                      <span
                        key={lbl}
                        className="px-1.5 py-0.5 rounded text-[10px]"
                        style={{ backgroundColor: "var(--bg-chrome)", color: "var(--text-secondary)" }}
                      >
                        {lbl}
                      </span>
                    ))}
                    <button
                      onClick={async () => {
                        const slug = iss.title
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, "-")
                          .replace(/^-|-$/g, "")
                          .slice(0, 32);
                        const br = `issue-${iss.number}-${slug}`;
                        try {
                          await api.createBranch(iss.repoPath, br, undefined, true);
                          await openRepoTab(iss.repoPath);
                          addToast("success", `Created branch ${br}`);
                        } catch (e) {
                          addToast("error", String(e));
                        }
                      }}
                      className="gk-btn px-2 py-0.5 text-[11px] ml-auto"
                      style={{ backgroundColor: "var(--accent-teal-soft)", color: "var(--accent-teal)" }}
                    >
                      Start Branch
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>
        </div>
      </div>

      {/* Create Pull Request Modal */}
      {createPrOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3"
          onClick={() => setCreatePrOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreatePr}
            className="ok-animate-in w-[460px] max-w-[94vw] max-h-[90vh] overflow-y-auto rounded-lg border p-4 flex flex-col gap-3"
            style={{
              backgroundColor: "var(--bg-modal)",
              borderColor: "var(--border-default)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <h3 className="text-sm font-semibold">Create Pull / Merge Request</h3>
            <label className="flex flex-col gap-1 text-xs">
              <span style={{ color: "var(--text-secondary)" }}>Repository</span>
              <select
                value={prRepo}
                onChange={(e) => setPrRepo(e.target.value)}
                className="gk-input"
              >
                {repoPaths.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span style={{ color: "var(--text-secondary)" }}>Title</span>
              <input
                required
                value={prTitle}
                onChange={(e) => setPrTitle(e.target.value)}
                placeholder="feat: implement ..."
                className="gk-input"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1 text-xs">
                <span style={{ color: "var(--text-secondary)" }}>Source Branch (head)</span>
                <input
                  required
                  value={prHead}
                  onChange={(e) => setPrHead(e.target.value)}
                  placeholder="feature/xyz"
                  className="gk-input"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span style={{ color: "var(--text-secondary)" }}>Target Branch (base)</span>
                <input
                  required
                  value={prBase}
                  onChange={(e) => setPrBase(e.target.value)}
                  placeholder="main"
                  className="gk-input"
                />
              </label>
            </div>
            <label className="flex flex-col gap-1 text-xs">
              <span style={{ color: "var(--text-secondary)" }}>Description</span>
              <textarea
                rows={4}
                value={prBody}
                onChange={(e) => setPrBody(e.target.value)}
                className="gk-input resize-none"
              />
            </label>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input type="checkbox" checked={prDraft} onChange={(e) => setPrDraft(e.target.checked)} />
              <span>Create as Draft PR</span>
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreatePrOpen(false)}
                className="gk-btn px-3 py-1.5"
                style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="gk-btn px-3.5 py-1.5"
                style={{ backgroundColor: "var(--accent-teal)", color: "var(--text-inverse)" }}
              >
                Create Pull Request
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
