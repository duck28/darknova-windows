import React, { useMemo, useState } from "react";
import {
  Archive,
  Box,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Cloud,
  Database,
  ExternalLink,
  Folder,
  FolderTree,
  GitBranch,
  GitPullRequest,
  Laptop,
  Plus,
  RefreshCw,
  Tag,
  Trash2,
  Workflow,
} from "lucide-react";
import { api } from "../api/tauri";
import { useAppStore } from "../store/useAppStore";
import { useRepoStore } from "../store/useRepoStore";
import type { BranchInfo } from "../types/git";
import type { ActiveActionModal } from "./ActionDialogs";

interface BranchTreeNode {
  name: string;
  fullPath: string;
  branch?: BranchInfo;
  children: BranchTreeNode[];
}

function buildBranchTree(branches: BranchInfo[]): BranchTreeNode[] {
  const root: BranchTreeNode[] = [];
  for (const br of branches) {
    const parts = br.name.split("/");
    let currentLevel = root;
    let accum = "";
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      accum = accum ? `${accum}/${part}` : part;
      const isLeaf = i === parts.length - 1;
      let existing = currentLevel.find((n) => n.name === part && !n.branch);
      if (isLeaf) {
        currentLevel.push({
          name: part,
          fullPath: accum,
          branch: br,
          children: [],
        });
      } else {
        if (!existing) {
          existing = { name: part, fullPath: accum, children: [] };
          currentLevel.push(existing);
        }
        currentLevel = existing.children;
      }
    }
  }
  return root;
}

interface LeftSidebarProps {
  width: number;
  onOpenModal: (modal: ActiveActionModal) => void;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({ width, onOpenModal }) => {
  const { activeRepoPath, addToast, openRepoTab } = useAppStore();
  const {
    branches,
    remotes,
    tags,
    stashes,
    worktrees,
    submodules,
    lfsStatus,
    gitflow,
    pullRequests,
    issues,
    branchFilter,
    setBranchFilter,
    refreshCore,
    openInteractiveRebase,
  } = useRepoStore();

  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    local: true,
    remote: true,
    prs: false,
    issues: false,
    worktrees: false,
    tags: false,
    stashes: true,
    submodules: false,
    gitflow: false,
    lfs: false,
  });

  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});
  const [dragDropChoice, setDragDropChoice] = useState<{
    source: string;
    target: string;
    x: number;
    y: number;
  } | null>(null);
  const [lfsPattern, setLfsPattern] = useState("");

  const localBranches = useMemo(() => branches.filter((b) => !b.isRemote), [branches]);
  const remoteBranches = useMemo(() => branches.filter((b) => b.isRemote), [branches]);
  const localTree = useMemo(() => buildBranchTree(localBranches), [localBranches]);

  const toggleSection = (key: string) =>
    setOpenSections((s) => ({ ...s, [key]: !s[key] }));

  const handleCheckout = async (target: string) => {
    if (!activeRepoPath) return;
    try {
      await api.checkoutTarget(activeRepoPath, target);
      await refreshCore();
      addToast("success", `Checked out ${target}`);
    } catch (err) {
      addToast("error", `Checkout failed: ${String(err)}`);
    }
  };

  const handleDeleteBranch = async (name: string) => {
    if (!activeRepoPath) return;
    try {
      await api.deleteBranch(activeRepoPath, name, false);
      await refreshCore();
      addToast("success", `Deleted branch ${name}`);
    } catch (err) {
      if (confirm(`Branch '${name}' is not fully merged. Force delete (-D)?`)) {
        try {
          await api.deleteBranch(activeRepoPath, name, true);
          await refreshCore();
          addToast("success", `Force deleted ${name}`);
        } catch (err2) {
          addToast("error", String(err2));
        }
      }
    }
  };

  const renderBranchNodes = (nodes: BranchTreeNode[], depth = 0): React.ReactNode => {
    return nodes.map((node) => {
      if (node.branch) {
        const br = node.branch;
        return (
          <div
            key={br.fullName}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData("text/darknova-branch", br.name);
            }}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes("text/darknova-branch")) {
                e.preventDefault();
              }
            }}
            onDrop={(e) => {
              const source = e.dataTransfer.getData("text/darknova-branch");
              if (source && source !== br.name) {
                e.preventDefault();
                setDragDropChoice({ source, target: br.name, x: e.clientX, y: e.clientY });
              }
            }}
            onDoubleClick={() => handleCheckout(br.name)}
            onClick={() => setBranchFilter(branchFilter === br.name ? "" : br.name)}
            style={{
              paddingLeft: `${12 + depth * 12}px`,
              color: br.isHead ? "var(--fg)" : "var(--soft)",
            }}
            className={`group flex items-center justify-between gap-1 pr-2 py-1 text-xs cursor-pointer dn-hover min-w-0 ${
              branchFilter === br.name ? "dn-selected" : ""
            }`}
            title={`Double-click to checkout ${br.name} (or drag onto another branch)`}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <Laptop size={12} className="shrink-0 opacity-75" />
              <span className={`truncate ${br.isHead ? "font-semibold" : ""}`}>{node.name}</span>
              {br.isHead && (
                <span className="dn-dot" style={{ backgroundColor: "var(--fg)" }} title="Checked out (HEAD)" />
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {(br.ahead > 0 || br.behind > 0) && (
                <span className="mono text-[10.5px] px-1 whitespace-nowrap border" style={{ borderColor: "var(--line-strong)", color: "var(--soft)" }}>
                  {br.ahead > 0 ? `↑${br.ahead}` : ""}
                  {br.behind > 0 ? `↓${br.behind}` : ""}
                </span>
              )}
              {!br.isHead && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteBranch(br.name);
                  }}
                  className="dn-icon-btn w-5 h-5 opacity-0 group-hover:opacity-70 hover:!opacity-100"
                  title="Delete branch"
                >
                  <Trash2 size={11} />
                </button>
              )}
            </div>
          </div>
        );
      }

      const isCollapsed = !!collapsedFolders[node.fullPath];
      return (
        <div key={node.fullPath}>
          <div
            onClick={() =>
              setCollapsedFolders((s) => ({ ...s, [node.fullPath]: !s[node.fullPath] }))
            }
            style={{ paddingLeft: `${10 + depth * 12}px`, color: "var(--soft)" }}
            className="flex items-center gap-1.5 py-1 text-xs cursor-pointer dn-hover min-w-0"
          >
            {isCollapsed ? <ChevronRight size={12} className="shrink-0" /> : <ChevronDown size={12} className="shrink-0" />}
            <Folder size={12} className="shrink-0" />
            <span className="truncate">{node.name}</span>
          </div>
          {!isCollapsed && renderBranchNodes(node.children, depth + 1)}
        </div>
      );
    });
  };

  const SectionHeader: React.FC<{
    id: string;
    icon: React.ReactNode;
    title: string;
    count?: number | string;
    onAdd?: () => void;
  }> = ({ id, icon, title, count, onAdd }) => (
    <div
      onClick={() => toggleSection(id)}
      className="dn-label flex items-center justify-between gap-1 pl-2.5 pr-1.5 h-8 border-t cursor-pointer dn-hover min-w-0 first-of-type:border-t-0"
      style={{ borderColor: "var(--line)", color: openSections[id] ? "var(--soft)" : "var(--muted)" }}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        {openSections[id] ? <ChevronDown size={12} className="shrink-0" /> : <ChevronRight size={12} className="shrink-0" />}
        <span className="shrink-0 flex">{icon}</span>
        <span className="truncate">{title}</span>
        {count !== undefined && (
          <span
            className="mono text-[10.5px] tracking-normal shrink-0"
            style={{ color: "var(--muted)" }}
          >
            {count}
          </span>
        )}
      </div>
      {onAdd && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onAdd();
          }}
          className="dn-icon-btn w-5 h-5 shrink-0"
          title={`Add ${title}`}
        >
          <Plus size={12} />
        </button>
      )}
    </div>
  );

  return (
    <aside
      style={{
        width,
        backgroundColor: "var(--panel)",
        borderColor: "var(--line)",
      }}
      className="h-full border-r flex flex-col overflow-y-auto overflow-x-hidden shrink-0 relative min-w-0"
    >
      {branchFilter && (
        <div
          className="px-2.5 py-1.5 text-[11px] flex items-center justify-between gap-1 min-w-0 border-b"
          style={{ borderColor: "var(--line)", color: "var(--fg)" }}
        >
          <span className="truncate min-w-0" title={branchFilter}>
            <span className="dn-label mr-1.5">Filter</span>
            <span className="mono">{branchFilter}</span>
          </span>
          <button onClick={() => setBranchFilter("")} className="dn-label cursor-pointer shrink-0 hover:!text-[var(--fg)]">
            Clear
          </button>
        </div>
      )}

      {/* LOCAL BRANCHES */}
      <SectionHeader
        id="local"
        icon={<Laptop size={12} />}
        title="Local"
        count={localBranches.length}
        onAdd={() => onOpenModal({ type: "branch" })}
      />
      {openSections.local && <div className="pb-1">{renderBranchNodes(localTree)}</div>}

      {/* REMOTES */}
      <SectionHeader
        id="remote"
        icon={<Cloud size={12} />}
        title="Remote"
        count={remoteBranches.length}
        onAdd={() => onOpenModal({ type: "remote" })}
      />
      {openSections.remote && (
        <div className="pb-1">
          {remotes.map((rem) => {
            const remBranches = remoteBranches.filter((b) => b.remoteName === rem.name);
            return (
              <div key={rem.name} className="mb-1">
                <div
                  className="px-3 py-1 text-[11px] font-medium flex items-center justify-between gap-1 min-w-0"
                  style={{ color: "var(--muted)" }}
                  title={rem.fetchUrl}
                >
                  <span className="truncate min-w-0">{rem.name}</span>
                  <span className="mono shrink-0">{remBranches.length}</span>
                </div>
                {remBranches.map((rb) => (
                  <div
                    key={rb.fullName}
                    onDoubleClick={() => handleCheckout(rb.name)}
                    className="flex items-center gap-1.5 pl-6 pr-2 py-1 text-xs cursor-pointer dn-hover min-w-0"
                    style={{ color: "var(--soft)" }}
                    title={`${rb.name} (double-click to checkout tracking branch)`}
                  >
                    <Cloud size={11} className="shrink-0" />
                    <span className="truncate">{rb.name.replace(`${rem.name}/`, "")}</span>
                  </div>
                ))}
              </div>
            );
          })}
          {remotes.length === 0 && (
            <div className="px-4 py-1 text-[11px]" style={{ color: "var(--muted)" }}>
              No remotes configured
            </div>
          )}
        </div>
      )}

      {/* PULL REQUESTS */}
      <SectionHeader
        id="prs"
        icon={<GitPullRequest size={12} />}
        title="Pull Requests"
        count={pullRequests.length}
      />
      {openSections.prs && (
        <div className="pb-1 px-1 flex flex-col">
          {pullRequests.map((pr) => (
            <div
              key={pr.id}
              className="p-1.5 text-xs dn-hover border-b min-w-0"
              style={{ borderColor: "var(--line)" }}
              title={`#${pr.number} ${pr.title}`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-medium truncate">
                  <span className="mono" style={{ color: "var(--muted)" }}>#{pr.number}</span> {pr.title}
                </span>
                <button
                  onClick={() => api.openExternalUrl(pr.url)}
                  className="dn-icon-btn w-5 h-5 shrink-0"
                  title="Open in browser"
                >
                  <ExternalLink size={11} />
                </button>
              </div>
              <div className="flex items-center justify-between gap-1 mt-1 text-[10px] min-w-0" style={{ color: "var(--muted)" }}>
                <span className="mono truncate min-w-0">{pr.sourceBranch}</span>
                <button
                  onClick={async () => {
                    if (!activeRepoPath) return;
                    try {
                      await api.checkoutPullRequest(activeRepoPath, pr.number, pr.sourceBranch);
                      await refreshCore();
                      addToast("success", `Checked out PR #${pr.number}`);
                    } catch (e) {
                      addToast("error", String(e));
                    }
                  }}
                  className="dn-label cursor-pointer shrink-0"
                  style={{ color: "var(--fg)" }}
                >
                  Checkout
                </button>
              </div>
            </div>
          ))}
          {pullRequests.length === 0 && (
            <div className="px-2 py-1 text-[11px]" style={{ color: "var(--muted)" }}>
              No open PRs (configure token in Settings)
            </div>
          )}
        </div>
      )}

      {/* ISSUES */}
      <SectionHeader
        id="issues"
        icon={<CircleDot size={12} />}
        title="Issues"
        count={issues.length}
      />
      {openSections.issues && (
        <div className="pb-1 px-1 flex flex-col">
          {issues.map((iss) => (
            <div
              key={iss.id}
              onClick={() => api.openExternalUrl(iss.url)}
              className="p-1.5 text-xs dn-hover cursor-pointer flex items-center justify-between gap-1 min-w-0"
              title={`#${iss.number} ${iss.title}`}
            >
              <span className="truncate">
                <span className="mono" style={{ color: "var(--muted)" }}>#{iss.number}</span> {iss.title}
              </span>
              <ExternalLink size={11} className="shrink-0 opacity-50" />
            </div>
          ))}
          {issues.length === 0 && (
            <div className="px-2 py-1 text-[11px]" style={{ color: "var(--muted)" }}>
              No open issues
            </div>
          )}
        </div>
      )}

      {/* WORKTREES */}
      <SectionHeader
        id="worktrees"
        icon={<FolderTree size={12} />}
        title="Worktrees"
        count={worktrees.length}
        onAdd={() => onOpenModal({ type: "worktree" })}
      />
      {openSections.worktrees && (
        <div className="pb-1 px-2 flex flex-col gap-0.5">
          {worktrees.map((wt) => (
            <div
              key={wt.path}
              className="group flex items-center justify-between gap-1 px-2 py-1 text-xs dn-hover min-w-0"
              title={wt.path}
            >
              <button
                onClick={() => openRepoTab(wt.path)}
                className="flex items-center gap-1.5 min-w-0 text-left cursor-pointer"
              >
                <GitBranch size={11} className="shrink-0" style={{ color: wt.isMain ? "var(--fg)" : "var(--soft)" }} />
                <span className="truncate">{wt.branch || wt.headSha.slice(0, 7)}</span>
              </button>
              {!wt.isMain && (
                <button
                  onClick={async () => {
                    if (!activeRepoPath) return;
                    try {
                      await api.removeWorktree(activeRepoPath, wt.path, false);
                      await refreshCore();
                      addToast("success", "Worktree removed");
                    } catch (e) {
                      addToast("error", String(e));
                    }
                  }}
                  className="dn-icon-btn w-5 h-5 opacity-0 group-hover:opacity-75 hover:!opacity-100 shrink-0"
                  title="Remove worktree"
                >
                  <Trash2 size={11} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TAGS */}
      <SectionHeader
        id="tags"
        icon={<Tag size={12} />}
        title="Tags"
        count={tags.length}
        onAdd={() => onOpenModal({ type: "tag" })}
      />
      {openSections.tags && (
        <div className="pb-1">
          {tags.map((t) => (
            <div
              key={t.name}
              onDoubleClick={() => handleCheckout(t.name)}
              className="group flex items-center justify-between gap-1 px-4 py-1 text-xs dn-hover cursor-pointer min-w-0"
              title={t.name}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <Tag size={11} className="shrink-0" style={{ color: "var(--soft)" }} />
                <span className="mono truncate">{t.name}</span>
              </div>
              <button
                onClick={async (e) => {
                  e.stopPropagation();
                  if (!activeRepoPath) return;
                  await api.deleteTag(activeRepoPath, t.name);
                  await refreshCore();
                  addToast("success", `Deleted tag ${t.name}`);
                }}
                className="dn-icon-btn w-5 h-5 opacity-0 group-hover:opacity-70 hover:!opacity-100 shrink-0"
                title="Delete tag"
              >
                <Trash2 size={11} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* STASHES */}
      <SectionHeader
        id="stashes"
        icon={<Archive size={12} />}
        title="Stashes"
        count={stashes.length}
        onAdd={() => onOpenModal({ type: "stash" })}
      />
      {openSections.stashes && (
        <div className="pb-1">
          {stashes.map((st) => (
            <div
              key={st.name}
              className="group flex items-center justify-between gap-1 px-3 py-1 text-xs dn-hover min-w-0"
              title={st.message}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <Archive size={11} style={{ color: "var(--soft)" }} className="shrink-0" />
                <span className="truncate">{st.message}</span>
              </div>
              <div className="hidden group-hover:flex items-center gap-1 shrink-0">
                <button
                  onClick={async () => {
                    if (!activeRepoPath) return;
                    try {
                      await api.applyStash(activeRepoPath, st.index);
                      await refreshCore();
                      addToast("success", `Applied ${st.name}`);
                    } catch (e) {
                      addToast("error", String(e));
                    }
                  }}
                  className="dn-btn min-h-0 h-5 px-1.5 text-[10px]"
                >
                  Apply
                </button>
                <button
                  onClick={async () => {
                    if (!activeRepoPath) return;
                    await api.dropStash(activeRepoPath, st.index);
                    await refreshCore();
                  }}
                  className="dn-btn dn-btn-danger min-h-0 h-5 px-1.5 text-[10px]"
                >
                  Drop
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* SUBMODULES */}
      <SectionHeader
        id="submodules"
        icon={<Box size={12} />}
        title="Submodules"
        count={submodules.length}
        onAdd={() => onOpenModal({ type: "submodule" })}
      />
      {openSections.submodules && (
        <div className="pb-1 px-2">
          {submodules.length > 0 && (
            <button
              onClick={async () => {
                if (!activeRepoPath) return;
                await api.updateSubmodules(activeRepoPath);
                await refreshCore();
                addToast("success", "Submodules updated");
              }}
              className="dn-btn w-full min-w-0 px-2 h-7 mb-1"
              title="git submodule update --init --recursive"
            >
              <RefreshCw size={11} className="shrink-0" />
              <span className="truncate">Update --init --recursive</span>
            </button>
          )}
          {submodules.map((sm) => (
            <div
              key={sm.path}
              onClick={() => openRepoTab(`${activeRepoPath}/${sm.path}`)}
              className="flex items-center justify-between gap-1 px-2 py-1 text-xs dn-hover cursor-pointer min-w-0"
              title={sm.path}
            >
              <span className="mono truncate min-w-0">{sm.path}</span>
              <span className="mono text-[10.5px] shrink-0" style={{ color: "var(--muted)" }}>
                {sm.status}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* GITFLOW */}
      <SectionHeader
        id="gitflow"
        icon={<Workflow size={12} />}
        title="GitFlow"
        count={gitflow?.initialized ? "ON" : "OFF"}
      />
      {openSections.gitflow && (
        <div className="px-3 pb-2 flex flex-col gap-1.5 text-xs">
          {!gitflow?.initialized ? (
            <button
              onClick={() => onOpenModal({ type: "gitflow-init" })}
              className="dn-btn dn-btn-primary h-7 w-full"
            >
              Initialize GitFlow
            </button>
          ) : (
            <>
              <div className="text-[11px] break-words" style={{ color: "var(--muted)" }}>
                Main: <span className="mono">{gitflow.masterBranch}</span> · Dev:{" "}
                <span className="mono">{gitflow.developBranch}</span>
              </div>
              <button
                onClick={() => onOpenModal({ type: "gitflow-start" })}
                className="dn-btn h-7 w-full min-w-0"
              >
                <span className="truncate">Start feature / release / hotfix</span>
              </button>
              {localBranches
                .filter(
                  (b) =>
                    b.name.startsWith(gitflow.featurePrefix) ||
                    b.name.startsWith(gitflow.releasePrefix) ||
                    b.name.startsWith(gitflow.hotfixPrefix)
                )
                .map((fb) => {
                  const kind = fb.name.startsWith(gitflow.featurePrefix)
                    ? "feature"
                    : fb.name.startsWith(gitflow.releasePrefix)
                    ? "release"
                    : "hotfix";
                  return (
                    <div key={fb.name} className="flex items-center justify-between gap-1 text-[11px] min-w-0" title={fb.name}>
                      <span className="mono truncate min-w-0">{fb.name}</span>
                      <button
                        onClick={async () => {
                          if (!activeRepoPath) return;
                          try {
                            await api.gitflowFinish(activeRepoPath, kind, fb.name);
                            await refreshCore();
                            addToast("success", `Finished ${fb.name}`);
                          } catch (e) {
                            addToast("error", String(e));
                          }
                        }}
                        className="dn-btn min-h-0 h-5 px-1.5 text-[10px] shrink-0"
                      >
                        Finish
                      </button>
                    </div>
                  );
                })}
            </>
          )}
        </div>
      )}

      {/* GIT LFS */}
      <SectionHeader
        id="lfs"
        icon={<Database size={12} />}
        title="Git LFS"
        count={lfsStatus?.trackedPatterns.length || 0}
      />
      {openSections.lfs && (
        <div className="px-3 pb-3 flex flex-col gap-1.5 text-xs">
          {!lfsStatus?.installed ? (
            <div className="text-[11px]" style={{ color: "var(--muted)" }}>
              git-lfs binary not detected on PATH
            </div>
          ) : (
            <>
              <div className="flex gap-1 min-w-0">
                <input
                  value={lfsPattern}
                  onChange={(e) => setLfsPattern(e.target.value)}
                  placeholder="*.psd, *.bin"
                  className="dn-input flex-1 min-w-0 text-[11px] py-1"
                />
                <button
                  onClick={async () => {
                    if (!activeRepoPath || !lfsPattern.trim()) return;
                    await api.lfsTrack(activeRepoPath, lfsPattern.trim());
                    setLfsPattern("");
                    await refreshCore();
                    addToast("success", "LFS pattern tracked");
                  }}
                  className="dn-btn dn-btn-primary px-2 shrink-0"
                >
                  Track
                </button>
              </div>
              {lfsStatus.trackedPatterns.map((pat) => (
                <div key={pat} className="flex items-center justify-between gap-1 text-[11px] min-w-0" title={pat}>
                  <span className="mono truncate min-w-0">{pat}</span>
                  <button
                    onClick={async () => {
                      if (!activeRepoPath) return;
                      await api.lfsUntrack(activeRepoPath, pat);
                      await refreshCore();
                    }}
                    style={{ color: "var(--danger)" }}
                    className="dn-label cursor-pointer shrink-0"
                  >
                    Untrack
                  </button>
                </div>
              ))}
              <div className="flex gap-1 mt-1">
                <button
                  onClick={() => activeRepoPath && api.lfsPull(activeRepoPath).then(() => addToast("success", "LFS pull done"))}
                  className="dn-btn flex-1 min-w-0 h-7"
                >
                  Pull
                </button>
                <button
                  onClick={() => activeRepoPath && api.lfsPush(activeRepoPath).then(() => addToast("success", "LFS push done"))}
                  className="dn-btn flex-1 min-w-0 h-7"
                >
                  Push
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Drag & Drop Branch onto Branch Action Menu */}
      {dragDropChoice && (
        <div
          className="fixed inset-0 z-50"
          onClick={() => setDragDropChoice(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              left: Math.max(8, Math.min(dragDropChoice.x, window.innerWidth - 236)),
              top: Math.max(8, Math.min(dragDropChoice.y, window.innerHeight - 168)),
            }}
            className="dn-animate-in dn-surface fixed w-60 py-1 flex flex-col text-xs"
          >
            <div className="px-3 py-1.5 text-[11px] mono break-all" style={{ color: "var(--muted)" }}>
              {dragDropChoice.source} → {dragDropChoice.target}
            </div>
            <button
              onClick={async () => {
                if (!activeRepoPath) return;
                const { source, target } = dragDropChoice;
                setDragDropChoice(null);
                await api.checkoutTarget(activeRepoPath, target);
                const res = await api.mergeBranch(activeRepoPath, source, "default");
                await refreshCore();
                addToast("info", res || `Merged ${source} into ${target}`);
              }}
              className="text-left px-3 py-1.5 dn-hover cursor-pointer"
            >
              Merge <b>{dragDropChoice.source}</b> into <b>{dragDropChoice.target}</b>
            </button>
            <button
              onClick={async () => {
                if (!activeRepoPath) return;
                const { source, target } = dragDropChoice;
                setDragDropChoice(null);
                await api.checkoutTarget(activeRepoPath, source);
                const res = await api.rebaseBranch(activeRepoPath, target);
                await refreshCore();
                addToast("info", res || `Rebased ${source} onto ${target}`);
              }}
              className="text-left px-3 py-1.5 dn-hover cursor-pointer"
            >
              Rebase <b>{dragDropChoice.source}</b> onto <b>{dragDropChoice.target}</b>
            </button>
            <button
              onClick={async () => {
                if (!activeRepoPath) return;
                const { source, target } = dragDropChoice;
                setDragDropChoice(null);
                await api.checkoutTarget(activeRepoPath, source);
                await openInteractiveRebase(target);
              }}
              className="text-left px-3 py-1.5 dn-hover cursor-pointer"
            >
              Interactive Rebase {dragDropChoice.source} onto {dragDropChoice.target}
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};
