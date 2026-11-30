import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  Cloud,
  Copy,
  FileDiff,
  GitBranch,
  GitCommit,
  Laptop,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Tag,
} from "lucide-react";
import { api } from "../api/tauri";
import { useAppStore } from "../store/useAppStore";
import { useRepoStore } from "../store/useRepoStore";
import type { CommitInfo, RefLabel } from "../types/git";
import { computeCommitGraphLayout, formatRelativeTime } from "../utils/graphLayout";
import type { ActiveActionModal } from "./ActionDialogs";

const ROW_HEIGHT = 28;
const LANE_WIDTH = 16;
const GRAPH_PAD_LEFT = 14;

interface CommitGraphProps {
  onOpenModal: (modal: ActiveActionModal) => void;
}

export const CommitGraph: React.FC<CommitGraphProps> = ({ onOpenModal }) => {
  const { activeRepoPath, addToast, setPatchModalOpen } = useAppStore();
  const {
    commits,
    status,
    selectedView,
    selectedCommit,
    selectWip,
    selectCommit,
    refreshCore,
    openInteractiveRebase,
  } = useRepoStore();

  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportSize, setViewportSize] = useState({ width: 760, height: 700 });
  const [contextMenu, setContextMenu] = useState<{
    commit: CommitInfo;
    x: number;
    y: number;
  } | null>(null);
  const [dropPrompt, setDropPrompt] = useState<{
    sourceBranch: string;
    targetCommit: CommitInfo;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const sync = () => {
      setViewportSize({
        width: el.clientWidth || 760,
        height: el.clientHeight || 700,
      });
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!contextMenu && !dropPrompt) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setContextMenu(null);
        setDropPrompt(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [contextMenu, dropPrompt]);

  const dirtyCount = status
    ? status.staged.length + status.unstaged.length + status.untracked.length + status.conflicted.length
    : 0;
  const hasWip = dirtyCount > 0 || (status?.operation.kind ?? "none") !== "none";

  const layout = useMemo(
    () =>
      computeCommitGraphLayout(commits, {
        hasWip,
        headSha: status?.headSha,
      }),
    [commits, hasWip, status?.headSha]
  );

  const graphColWidth = Math.max(46, layout.maxLanes * LANE_WIDTH + 22);
  const totalHeight = layout.rows.length * ROW_HEIGHT;

  const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - 8);
  const endIdx = Math.min(
    layout.rows.length,
    Math.ceil((scrollTop + viewportSize.height) / ROW_HEIGHT) + 8
  );

  const visibleRows = layout.rows.slice(startIdx, endIdx);

  // Container-aware responsive columns
  const containerWidth = viewportSize.width;
  const showAuthor = containerWidth >= 660;
  const showDate = containerWidth >= 490;
  const showSha = containerWidth >= 370;
  const pillContainerMaxWidth = Math.min(280, Math.max(84, Math.floor(containerWidth * 0.34)));

  // Collect edges that intersect the visible viewport
  const visibleEdges = useMemo(() => {
    const edges: {
      key: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      color: string;
      isDashed?: boolean;
    }[] = [];

    for (const row of layout.rows) {
      for (let eIdx = 0; eIdx < row.edgesFromHere.length; eIdx++) {
        const edge = row.edgesFromHere[eIdx];
        if (edge.toRow < startIdx - 5 || edge.fromRow > endIdx + 5) continue;
        edges.push({
          key: `${edge.fromRow}-${edge.fromLane}-${edge.toRow}-${edge.toLane}-${eIdx}`,
          x1: GRAPH_PAD_LEFT + edge.fromLane * LANE_WIDTH,
          y1: edge.fromRow * ROW_HEIGHT + ROW_HEIGHT / 2,
          x2: GRAPH_PAD_LEFT + edge.toLane * LANE_WIDTH,
          y2: edge.toRow * ROW_HEIGHT + ROW_HEIGHT / 2,
          color: edge.color,
          isDashed: edge.isDashed,
        });
      }
    }
    return edges;
  }, [layout.rows, startIdx, endIdx]);

  const groupRefPills = (refs: RefLabel[]) => {
    const locals = refs.filter((r) => r.kind === "local");
    const remotes = refs.filter((r) => r.kind === "remote");
    const tags = refs.filter((r) => r.kind === "tag");
    const stashes = refs.filter((r) => r.kind === "stash");
    const heads = refs.filter((r) => r.kind === "head");

    const pills: {
      key: string;
      label: string;
      kind: "synced" | "local" | "remote" | "tag" | "stash" | "head";
      isHead: boolean;
      branchTarget?: string;
    }[] = [];

    const matchedRemotes = new Set<string>();
    for (const loc of locals) {
      const matchingRemote = remotes.find((rm) => rm.name.endsWith(`/${loc.name}`));
      if (matchingRemote) {
        matchedRemotes.add(matchingRemote.fullName);
        pills.push({
          key: loc.fullName,
          label: loc.name,
          kind: "synced",
          isHead: loc.isHead,
          branchTarget: loc.name,
        });
      } else {
        pills.push({
          key: loc.fullName,
          label: loc.name,
          kind: "local",
          isHead: loc.isHead,
          branchTarget: loc.name,
        });
      }
    }
    for (const rem of remotes) {
      if (!matchedRemotes.has(rem.fullName)) {
        pills.push({
          key: rem.fullName,
          label: rem.name,
          kind: "remote",
          isHead: false,
          branchTarget: rem.name,
        });
      }
    }
    if (heads.length > 0 && locals.length === 0) {
      pills.push({ key: "HEAD", label: "HEAD (detached)", kind: "head", isHead: true });
    }
    for (const t of tags) {
      pills.push({ key: t.fullName, label: t.name, kind: "tag", isHead: false });
    }
    for (const s of stashes) {
      pills.push({ key: s.fullName, label: s.name, kind: "stash", isHead: false });
    }
    return pills;
  };

  const runCommitAction = async (label: string, fn: () => Promise<unknown>) => {
    if (!activeRepoPath) return;
    setContextMenu(null);
    try {
      const res = await fn();
      await refreshCore();
      addToast("success", typeof res === "string" && res.trim() ? res.split("\n")[0] : label);
    } catch (err) {
      addToast("error", `${label} failed: ${String(err)}`);
    }
  };

  const handleGraphKeyDown = (e: React.KeyboardEvent) => {
    if (layout.rows.length === 0) return;
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const curIdx =
      selectedView === "wip"
        ? layout.rows.findIndex((r) => r.isWip)
        : layout.rows.findIndex((r) => r.commit?.sha === selectedCommit?.sha);
    const delta = e.key === "ArrowDown" ? 1 : -1;
    const nextIdx =
      curIdx === -1
        ? 0
        : Math.max(0, Math.min(layout.rows.length - 1, curIdx + delta));
    const targetRow = layout.rows[nextIdx];
    if (!targetRow) return;
    if (targetRow.isWip) selectWip();
    else if (targetRow.commit) selectCommit(targetRow.commit);

    const el = containerRef.current;
    if (el) {
      const rowTop = targetRow.rowIndex * ROW_HEIGHT;
      const headerOffset = 28;
      if (rowTop < el.scrollTop) el.scrollTop = rowTop;
      else if (rowTop + ROW_HEIGHT > el.scrollTop + el.clientHeight - headerOffset) {
        el.scrollTop = rowTop + ROW_HEIGHT - (el.clientHeight - headerOffset);
      }
    }
  };

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleGraphKeyDown}
      onScroll={(e) => {
        const el = e.currentTarget;
        setScrollTop(el.scrollTop);
      }}
      className="flex-1 h-full overflow-y-auto overflow-x-hidden relative outline-none"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {/* Column Header */}
      <div
        className="sticky top-0 z-10 flex items-center h-7 px-3 text-[11px] font-semibold uppercase tracking-wider border-b"
        style={{
          backgroundColor: "var(--bg-chrome)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
      >
        <div style={{ width: graphColWidth }} className="shrink-0">
          Graph
        </div>
        <div className="flex-1 min-w-0 truncate pr-2">Branch / Commit</div>
        {showAuthor && <div className="w-36 shrink-0">Author</div>}
        {showDate && <div className="w-20 text-right shrink-0">Date</div>}
        {showSha && <div className="w-16 text-right shrink-0">SHA</div>}
      </div>

      {layout.rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-64 gap-2" style={{ color: "var(--text-muted)" }}>
          <GitCommit size={28} />
          <div className="text-sm">No commits yet in this repository</div>
        </div>
      ) : (
        <div style={{ height: totalHeight, position: "relative" }}>
          {/* SVG Graph Edges Layer */}
          <svg
            width={graphColWidth}
            height={totalHeight}
            className="absolute left-0 top-0 pointer-events-none"
          >
            {visibleEdges.map((edge) => {
              const midY = (edge.y1 + edge.y2) / 2;
              const d =
                edge.x1 === edge.x2
                  ? `M ${edge.x1} ${edge.y1} L ${edge.x2} ${edge.y2}`
                  : `M ${edge.x1} ${edge.y1} C ${edge.x1} ${midY}, ${edge.x2} ${midY}, ${edge.x2} ${edge.y2}`;
              return (
                <path
                  key={edge.key}
                  d={d}
                  fill="none"
                  stroke={edge.color}
                  strokeWidth={2}
                  strokeDasharray={edge.isDashed ? "4 3" : undefined}
                  strokeLinecap="round"
                />
              );
            })}
          </svg>

          {/* Virtualized Rows */}
          {visibleRows.map((row) => {
            const top = row.rowIndex * ROW_HEIGHT;
            const cx = GRAPH_PAD_LEFT + row.lane * LANE_WIDTH;
            const cy = ROW_HEIGHT / 2;

            if (row.isWip) {
              const isSelected = selectedView === "wip";
              return (
                <div
                  key="wip-row"
                  onClick={() => selectWip()}
                  style={{
                    top,
                    height: ROW_HEIGHT,
                    backgroundColor: isSelected ? "var(--accent-teal-soft)" : "transparent",
                  }}
                  className="absolute left-0 right-0 flex items-center px-3 cursor-pointer gk-hover border-b border-transparent"
                >
                  <svg
                    width={graphColWidth}
                    height={ROW_HEIGHT}
                    className="shrink-0 -ml-3 mr-1 pointer-events-none"
                  >
                    <circle
                      cx={cx}
                      cy={cy}
                      r={5}
                      fill="var(--bg-canvas)"
                      stroke={row.color}
                      strokeWidth={2}
                      strokeDasharray="2.5 2"
                    />
                  </svg>
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <span
                      className="px-1.5 py-0.2 rounded text-[11px] font-semibold mono shrink-0"
                      style={{
                        backgroundColor: "var(--accent-amber-soft)",
                        color: "var(--accent-amber)",
                      }}
                    >
                      // WIP
                    </span>
                    <span className="text-xs italic truncate" style={{ color: "var(--text-secondary)" }}>
                      {status?.conflicted.length
                        ? `${status.conflicted.length} conflicted file(s) — click to resolve`
                        : `${dirtyCount} uncommitted change(s) on ${status?.headBranch || "HEAD"}`}
                    </span>
                  </div>
                </div>
              );
            }

            const c = row.commit!;
            const isSelected = selectedView === "commit" && selectedCommit?.sha === c.sha;
            const isHeadCommit = c.sha === status?.headSha;
            const isMerge = c.parents.length > 1;
            const pills = groupRefPills(c.refs);

            return (
              <div
                key={c.sha}
                onClick={() => selectCommit(c)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  selectCommit(c);
                  setContextMenu({ commit: c, x: e.clientX, y: e.clientY });
                }}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes("text/openkraken-branch")) {
                    e.preventDefault();
                  }
                }}
                onDrop={(e) => {
                  const sourceBranch = e.dataTransfer.getData("text/openkraken-branch");
                  if (sourceBranch) {
                    e.preventDefault();
                    setDropPrompt({ sourceBranch, targetCommit: c, x: e.clientX, y: e.clientY });
                  }
                }}
                style={{
                  top,
                  height: ROW_HEIGHT,
                  backgroundColor: isSelected ? "var(--bg-active)" : "transparent",
                }}
                className="absolute left-0 right-0 flex items-center px-3 cursor-pointer gk-hover"
              >
                {/* Node dot in graph column */}
                <svg
                  width={graphColWidth}
                  height={ROW_HEIGHT}
                  className="shrink-0 -ml-3 mr-1 pointer-events-none"
                >
                  {c.isStash ? (
                    <rect
                      x={cx - 4.5}
                      y={cy - 4.5}
                      width={9}
                      height={9}
                      rx={2}
                      fill="var(--bg-canvas)"
                      stroke={row.color}
                      strokeWidth={2}
                    />
                  ) : isHeadCommit ? (
                    <>
                      <circle cx={cx} cy={cy} r={6} fill="var(--bg-canvas)" stroke={row.color} strokeWidth={2.5} />
                      <circle cx={cx} cy={cy} r={2.2} fill={row.color} />
                    </>
                  ) : isMerge ? (
                    <circle cx={cx} cy={cy} r={5} fill="var(--bg-canvas)" stroke={row.color} strokeWidth={2} />
                  ) : (
                    <circle cx={cx} cy={cy} r={4.2} fill={row.color} />
                  )}
                </svg>

                {/* Inline Ref Pills */}
                {pills.length > 0 && (
                  <div
                    className="flex items-center gap-1 mr-2 shrink-0 overflow-hidden"
                    style={{ maxWidth: pillContainerMaxWidth }}
                  >
                    {pills.map((pill) => {
                      const pillColor =
                        pill.kind === "tag"
                          ? "var(--accent-amber)"
                          : pill.kind === "stash"
                          ? "var(--accent-purple)"
                          : pill.kind === "remote"
                          ? "var(--accent-blue)"
                          : row.color;
                      return (
                        <span
                          key={pill.key}
                          draggable={pill.kind === "local" || pill.kind === "synced"}
                          onDragStart={(e) => {
                            if (pill.branchTarget) {
                              e.dataTransfer.setData("text/openkraken-branch", pill.branchTarget);
                            }
                          }}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            if (pill.branchTarget && activeRepoPath) {
                              api
                                .checkoutTarget(activeRepoPath, pill.branchTarget)
                                .then(() => refreshCore())
                                .then(() => addToast("success", `Checked out ${pill.branchTarget}`))
                                .catch((err) => addToast("error", String(err)));
                            }
                          }}
                          style={{
                            borderColor: pillColor,
                            backgroundColor: pill.isHead ? pillColor : "var(--bg-elevated)",
                            color: pill.isHead ? "#0b1116" : "var(--text-primary)",
                          }}
                          className="inline-flex items-center gap-1 px-1.5 py-0 rounded text-[11px] font-medium border shrink-0 max-w-[130px]"
                          title={pill.label}
                        >
                          {pill.kind === "synced" && (
                            <>
                              <Laptop size={10} />
                              <Cloud size={10} />
                            </>
                          )}
                          {pill.kind === "local" && <Laptop size={10} />}
                          {pill.kind === "remote" && <Cloud size={10} />}
                          {pill.kind === "tag" && <Tag size={10} />}
                          {pill.kind === "stash" && <Archive size={10} />}
                          <span className="truncate">{pill.label}</span>
                        </span>
                      );
                    })}
                  </div>
                )}

                {/* Subject + GPG Badge */}
                <div className="flex items-center gap-1.5 flex-1 min-w-0 pr-3">
                  {c.gpgStatus === "G" && (
                    <span title={`Signed commit (${c.gpgSigner || "Verified"})`}>
                      <ShieldCheck
                        size={13}
                        className="shrink-0"
                        style={{ color: "var(--accent-green)" }}
                      />
                    </span>
                  )}
                  <span className={`truncate text-xs ${isHeadCommit ? "font-semibold" : ""}`}>
                    {c.subject}
                  </span>
                </div>

                {/* Author */}
                {showAuthor && (
                  <div
                    className="w-36 flex items-center gap-1.5 shrink-0 pr-2 text-xs truncate"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <span
                      className="w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold shrink-0"
                      style={{ backgroundColor: "var(--bg-elevated)", color: row.color }}
                    >
                      {c.authorName.charAt(0).toUpperCase()}
                    </span>
                    <span className="truncate">{c.authorName}</span>
                  </div>
                )}

                {/* Relative Date */}
                {showDate && (
                  <div
                    className="w-20 text-right shrink-0 text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {formatRelativeTime(c.authorTimestamp)}
                  </div>
                )}

                {/* Short SHA */}
                {showSha && (
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      navigator.clipboard.writeText(c.sha);
                      addToast("info", `Copied SHA ${c.shortSha}`);
                    }}
                    className="w-16 text-right shrink-0 mono text-[11px] hover:underline"
                    style={{ color: "var(--text-muted)" }}
                    title="Click to copy full SHA"
                  >
                    {c.shortSha}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Right-click Commit Context Menu */}
      {contextMenu && (
        <div className="fixed inset-0 z-50" onClick={() => setContextMenu(null)}>
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              left: Math.max(8, Math.min(contextMenu.x, window.innerWidth - 248)),
              top: Math.max(8, Math.min(contextMenu.y, window.innerHeight - 368)),
              backgroundColor: "var(--bg-modal)",
              borderColor: "var(--border-default)",
              boxShadow: "var(--shadow-popover)",
            }}
            className="ok-animate-in fixed w-60 rounded-md border p-1.5 flex flex-col gap-0.5 text-xs"
          >
            <div className="px-2 py-1 text-[11px] mono truncate" style={{ color: "var(--text-muted)" }}>
              {contextMenu.commit.shortSha} — {contextMenu.commit.subject}
            </div>
            <button
              onClick={() =>
                runCommitAction("Checkout Commit", () =>
                  api.checkoutTarget(activeRepoPath!, contextMenu.commit.sha)
                )
              }
              className="flex items-center gap-2 px-2.5 py-1.5 rounded gk-hover text-left cursor-pointer"
            >
              <GitCommit size={13} /> Checkout this commit
            </button>
            <button
              onClick={() => {
                const sha = contextMenu.commit.sha;
                setContextMenu(null);
                onOpenModal({ type: "branch", startPoint: sha });
              }}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded gk-hover text-left cursor-pointer"
            >
              <GitBranch size={13} /> Create branch here...
            </button>
            <button
              onClick={() => {
                const sha = contextMenu.commit.sha;
                setContextMenu(null);
                onOpenModal({ type: "tag", targetSha: sha });
              }}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded gk-hover text-left cursor-pointer"
            >
              <Tag size={13} /> Create tag here...
            </button>
            <div className="my-1 border-t" style={{ borderColor: "var(--border-subtle)" }} />
            <button
              onClick={() =>
                runCommitAction("Cherry-pick", () =>
                  api.cherryPickCommit(activeRepoPath!, contextMenu.commit.sha)
                )
              }
              className="flex items-center gap-2 px-2.5 py-1.5 rounded gk-hover text-left cursor-pointer"
            >
              <Sparkles size={13} /> Cherry-pick commit
            </button>
            <button
              onClick={() =>
                runCommitAction("Revert Commit", () =>
                  api.revertCommit(activeRepoPath!, contextMenu.commit.sha)
                )
              }
              className="flex items-center gap-2 px-2.5 py-1.5 rounded gk-hover text-left cursor-pointer"
            >
              <RotateCcw size={13} /> Revert commit
            </button>
            <button
              onClick={() => {
                const sha = contextMenu.commit.sha;
                setContextMenu(null);
                openInteractiveRebase(sha).catch((err) => addToast("error", String(err)));
              }}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded gk-hover text-left cursor-pointer"
              style={{ color: "var(--accent-teal)" }}
            >
              <GitBranch size={13} /> Interactive Rebase from here
            </button>
            <div className="my-1 border-t" style={{ borderColor: "var(--border-subtle)" }} />
            <button
              onClick={() =>
                runCommitAction("Soft Reset", () =>
                  api.resetToCommit(activeRepoPath!, contextMenu.commit.sha, "soft")
                )
              }
              className="flex items-center gap-2 px-2.5 py-1.5 rounded gk-hover text-left cursor-pointer"
            >
              Reset current branch → Soft
            </button>
            <button
              onClick={() =>
                runCommitAction("Mixed Reset", () =>
                  api.resetToCommit(activeRepoPath!, contextMenu.commit.sha, "mixed")
                )
              }
              className="flex items-center gap-2 px-2.5 py-1.5 rounded gk-hover text-left cursor-pointer"
            >
              Reset current branch → Mixed
            </button>
            <button
              onClick={() => {
                if (confirm("Hard reset will discard all uncommitted changes! Continue?")) {
                  runCommitAction("Hard Reset", () =>
                    api.resetToCommit(activeRepoPath!, contextMenu.commit.sha, "hard")
                  );
                }
              }}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded gk-hover text-left cursor-pointer"
              style={{ color: "var(--accent-red)" }}
            >
              Reset current branch → Hard
            </button>
            <div className="my-1 border-t" style={{ borderColor: "var(--border-subtle)" }} />
            <button
              onClick={() => {
                setContextMenu(null);
                setPatchModalOpen(true, "create");
              }}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded gk-hover text-left cursor-pointer"
            >
              <FileDiff size={13} /> Create Patch...
            </button>
            <button
              onClick={() => {
                navigator.clipboard.writeText(contextMenu.commit.sha);
                addToast("info", `Copied ${contextMenu.commit.shortSha}`);
                setContextMenu(null);
              }}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded gk-hover text-left cursor-pointer"
            >
              <Copy size={13} /> Copy Commit SHA
            </button>
          </div>
        </div>
      )}

      {/* Drag branch onto commit prompt */}
      {dropPrompt && (
        <div className="fixed inset-0 z-50" onClick={() => setDropPrompt(null)}>
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              left: Math.max(8, Math.min(dropPrompt.x, window.innerWidth - 236)),
              top: Math.max(8, Math.min(dropPrompt.y, window.innerHeight - 136)),
              backgroundColor: "var(--bg-modal)",
              borderColor: "var(--border-default)",
              boxShadow: "var(--shadow-popover)",
            }}
            className="ok-animate-in fixed w-56 rounded-md border p-1.5 flex flex-col gap-0.5 text-xs"
          >
            <div className="px-2 py-1 text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
              {dropPrompt.sourceBranch} → {dropPrompt.targetCommit.shortSha}
            </div>
            <button
              onClick={async () => {
                const { sourceBranch, targetCommit } = dropPrompt;
                setDropPrompt(null);
                await api.checkoutTarget(activeRepoPath!, sourceBranch);
                await api.rebaseBranch(activeRepoPath!, targetCommit.sha);
                await refreshCore();
                addToast("success", `Rebased ${sourceBranch} onto ${targetCommit.shortSha}`);
              }}
              className="text-left px-2.5 py-1.5 rounded gk-hover cursor-pointer"
            >
              Rebase {dropPrompt.sourceBranch} onto {dropPrompt.targetCommit.shortSha}
            </button>
            <button
              onClick={async () => {
                const { sourceBranch, targetCommit } = dropPrompt;
                setDropPrompt(null);
                await api.checkoutTarget(activeRepoPath!, sourceBranch);
                await openInteractiveRebase(targetCommit.sha);
              }}
              className="text-left px-2.5 py-1.5 rounded gk-hover cursor-pointer"
              style={{ color: "var(--accent-teal)" }}
            >
              Interactive Rebase {dropPrompt.sourceBranch}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
