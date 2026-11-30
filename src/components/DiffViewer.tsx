import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Columns2,
  FileCode2,
  History,
  Minus,
  Plus,
  RotateCcw,
  Rows2,
  X,
} from "lucide-react";
import { api } from "../api/tauri";
import { useAppStore } from "../store/useAppStore";
import { useRepoStore } from "../store/useRepoStore";
import { formatRelativeTime } from "../utils/graphLayout";

export const DiffViewer: React.FC = () => {
  const { config, activeRepoPath, addToast } = useAppStore();
  const {
    centerMode,
    diffTarget,
    currentDiff,
    blameLines,
    fileHistoryCommits,
    closeCenterOverlay,
    openDiff,
    openBlame,
    openFileHistory,
    refreshCore,
  } = useRepoStore();

  const rootRef = useRef<HTMLDivElement>(null);
  const [paneWidth, setPaneWidth] = useState(760);
  const [splitMode, setSplitMode] = useState(config.diffMode === "split");
  const [selectedLinesByHunk, setSelectedLinesByHunk] = useState<Record<number, number[]>>({});

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const sync = () => setPaneWidth(el.clientWidth || 760);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (!diffTarget) return null;

  const canStageLines = diffTarget.mode === "unstaged" || diffTarget.mode === "staged";
  const isUnstaged = diffTarget.mode === "unstaged";
  const compactHeader = paneWidth < 560;
  const effectiveSplit = splitMode && paneWidth >= 620;

  const toggleLineSelection = (hunkIndex: number, lineIdx: number) => {
    setSelectedLinesByHunk((prev) => {
      const curr = prev[hunkIndex] || [];
      const next = curr.includes(lineIdx)
        ? curr.filter((i) => i !== lineIdx)
        : [...curr, lineIdx];
      return { ...prev, [hunkIndex]: next };
    });
  };

  const runHunkAction = async (
    hunkIndex: number,
    action: "stage" | "unstage" | "discard",
    lineIndices?: number[]
  ) => {
    if (!activeRepoPath) return;
    try {
      await api.applyHunkAction(
        activeRepoPath,
        diffTarget.filePath,
        hunkIndex,
        action,
        lineIndices
      );
      setSelectedLinesByHunk((p) => ({ ...p, [hunkIndex]: [] }));
      await refreshCore();
      addToast("success", `${action} applied`);
    } catch (err) {
      addToast("error", String(err));
    }
  };

  return (
    <div
      ref={rootRef}
      className="flex-1 h-full flex flex-col overflow-hidden min-w-0"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {/* Top Diff Header */}
      <div
        className="min-h-10 py-1.5 px-3 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{
          backgroundColor: "var(--bg-chrome)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="mono text-xs font-semibold truncate" title={diffTarget.filePath}>
            {diffTarget.filePath}
          </span>
          <span
            className="px-1.5 py-0.5 rounded text-[10px] uppercase font-semibold shrink-0"
            style={{ backgroundColor: "var(--bg-elevated)", color: "var(--accent-teal)" }}
          >
            {centerMode === "blame"
              ? "Blame"
              : centerMode === "history"
              ? "History"
              : diffTarget.mode}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => openDiff(diffTarget)}
            className="gk-btn px-2 py-1 text-xs"
            style={{
              backgroundColor: centerMode === "diff" ? "var(--accent-teal-soft)" : "var(--bg-elevated)",
              color: centerMode === "diff" ? "var(--accent-teal)" : "var(--text-primary)",
              borderColor: "var(--border-default)",
            }}
          >
            Diff
          </button>
          <button
            onClick={() => openBlame(diffTarget.filePath, diffTarget.sha)}
            className="gk-btn px-2 py-1 text-xs"
            style={{
              backgroundColor: centerMode === "blame" ? "var(--accent-teal-soft)" : "var(--bg-elevated)",
              color: centerMode === "blame" ? "var(--accent-teal)" : "var(--text-primary)",
              borderColor: "var(--border-default)",
            }}
            title="Blame"
          >
            <FileCode2 size={12} />
            {!compactHeader && <span>Blame</span>}
          </button>
          <button
            onClick={() => openFileHistory(diffTarget.filePath)}
            className="gk-btn px-2 py-1 text-xs"
            style={{
              backgroundColor: centerMode === "history" ? "var(--accent-teal-soft)" : "var(--bg-elevated)",
              color: centerMode === "history" ? "var(--accent-teal)" : "var(--text-primary)",
              borderColor: "var(--border-default)",
            }}
            title="File History"
          >
            <History size={12} />
            {!compactHeader && <span>History</span>}
          </button>

          {centerMode === "diff" && paneWidth >= 620 && (
            <button
              onClick={() => setSplitMode((v) => !v)}
              className="gk-btn px-2 py-1 text-xs"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-default)",
              }}
              title="Toggle Unified / Split Diff"
            >
              {splitMode ? <Rows2 size={13} /> : <Columns2 size={13} />}
              {!compactHeader && <span>{splitMode ? "Unified" : "Split"}</span>}
            </button>
          )}

          <button
            onClick={closeCenterOverlay}
            className="gk-btn px-2 py-1 text-xs"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-default)",
            }}
            title="Close and return to Commit Graph"
          >
            <X size={13} />
            {!compactHeader && <span>Graph</span>}
          </button>
        </div>
      </div>

      {/* Blame Mode */}
      {centerMode === "blame" && (
        <div className="flex-1 overflow-auto mono text-xs">
          {blameLines.map((line) => (
            <div
              key={line.lineNumber}
              className="flex border-b gk-hover min-w-max"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div
                className="w-36 lg:w-52 shrink-0 px-2 py-0.5 border-r flex items-center justify-between gap-2 truncate"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-sidebar)",
                  color: "var(--text-muted)",
                }}
                title={`${line.shortSha} · ${line.author} · ${line.summary}`}
              >
                <span className="truncate">{line.author}</span>
                <span className="shrink-0" style={{ color: "var(--accent-teal)" }}>{line.shortSha}</span>
              </div>
              <div
                className="w-10 shrink-0 px-1.5 py-0.5 text-right select-none"
                style={{ color: "var(--text-muted)" }}
              >
                {line.lineNumber}
              </div>
              <pre className="flex-1 px-2 py-0.5 m-0 whitespace-pre">
                {line.content}
              </pre>
            </div>
          ))}
        </div>
      )}

      {/* File History Mode */}
      {centerMode === "history" && (
        <div className="flex-1 overflow-auto p-3 flex flex-col gap-1.5">
          {fileHistoryCommits.map((c) => (
            <div
              key={c.sha}
              onClick={() =>
                openDiff({ filePath: diffTarget.filePath, mode: "commit", sha: c.sha })
              }
              className="p-2.5 rounded border cursor-pointer hover:bg-white/5 flex items-center justify-between gap-3"
              style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-elevated)" }}
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">{c.subject}</div>
                <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  {c.authorName} · {formatRelativeTime(c.authorTimestamp)}
                </div>
              </div>
              <span className="mono text-xs shrink-0" style={{ color: "var(--accent-teal)" }}>
                {c.shortSha}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Unified / Split Diff Mode */}
      {centerMode === "diff" && currentDiff && (
        <div className="flex-1 overflow-auto p-3 flex flex-col gap-4">
          {currentDiff.isBinary ? (
            <div className="text-sm text-center py-12" style={{ color: "var(--text-muted)" }}>
              Binary file changed — visual text diff unavailable.
            </div>
          ) : currentDiff.hunks.length === 0 ? (
            <div className="text-sm text-center py-12" style={{ color: "var(--text-muted)" }}>
              No textual changes in this view.
            </div>
          ) : (
            currentDiff.hunks.map((hunk) => {
              const selected = selectedLinesByHunk[hunk.index] || [];
              return (
                <div
                  key={hunk.index}
                  className="rounded border overflow-hidden"
                  style={{ borderColor: "var(--border-default)" }}
                >
                  {/* Hunk Toolbar */}
                  <div
                    className="px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs border-b"
                    style={{
                      backgroundColor: "var(--diff-hunk-bg)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <span className="mono text-[11px] truncate" style={{ color: "var(--accent-blue)" }}>
                      {hunk.header}
                    </span>
                    {canStageLines && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {selected.length > 0 && (
                          <button
                            onClick={() =>
                              runHunkAction(
                                hunk.index,
                                isUnstaged ? "stage" : "unstage",
                                selected
                              )
                            }
                            className="gk-btn px-2 py-0.5 text-[11px]"
                            style={{
                              backgroundColor: isUnstaged
                                ? "var(--accent-green)"
                                : "var(--accent-amber)",
                              color: "#fff",
                            }}
                          >
                            <Check size={11} />
                            {isUnstaged
                              ? `Stage ${selected.length} Line(s)`
                              : `Unstage ${selected.length} Line(s)`}
                          </button>
                        )}
                        {isUnstaged && (
                          <button
                            onClick={() => {
                              if (confirm("Discard this hunk?")) {
                                runHunkAction(hunk.index, "discard");
                              }
                            }}
                            className="gk-btn px-2 py-0.5 text-[11px]"
                            style={{
                              backgroundColor: "var(--accent-red-soft)",
                              color: "var(--accent-red)",
                            }}
                          >
                            <RotateCcw size={11} /> Discard Hunk
                          </button>
                        )}
                        <button
                          onClick={() =>
                            runHunkAction(hunk.index, isUnstaged ? "stage" : "unstage")
                          }
                          className="gk-btn px-2 py-0.5 text-[11px]"
                          style={{
                            backgroundColor: isUnstaged
                              ? "var(--accent-green-soft)"
                              : "var(--accent-amber-soft)",
                            color: isUnstaged ? "var(--accent-green)" : "var(--accent-amber)",
                          }}
                        >
                          {isUnstaged ? <Plus size={11} /> : <Minus size={11} />}
                          {isUnstaged ? "Stage Hunk" : "Unstage Hunk"}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Lines */}
                  {!effectiveSplit ? (
                    <div className="mono text-xs overflow-x-auto">
                      {hunk.lines.map((line, lIdx) => {
                        const isMod = line.kind === "add" || line.kind === "del";
                        const isSel = selected.includes(lIdx);
                        const bg =
                          line.kind === "add"
                            ? "var(--diff-add-bg)"
                            : line.kind === "del"
                            ? "var(--diff-del-bg)"
                            : "transparent";
                        const color =
                          line.kind === "add"
                            ? "var(--diff-add-text)"
                            : line.kind === "del"
                            ? "var(--diff-del-text)"
                            : "var(--text-primary)";
                        return (
                          <div
                            key={lIdx}
                            onClick={() => {
                              if (canStageLines && isMod) toggleLineSelection(hunk.index, lIdx);
                            }}
                            style={{
                              backgroundColor: isSel ? "var(--accent-teal-soft)" : bg,
                              color,
                            }}
                            className={`flex leading-5 ${
                              canStageLines && isMod ? "cursor-pointer hover:brightness-110" : ""
                            }`}
                          >
                            {canStageLines && (
                              <span className="w-6 shrink-0 flex items-center justify-center select-none">
                                {isMod && (
                                  <input
                                    type="checkbox"
                                    checked={isSel}
                                    onChange={() => {}}
                                    className="pointer-events-none"
                                  />
                                )}
                              </span>
                            )}
                            <span
                              className="w-11 shrink-0 px-1.5 text-right select-none opacity-60"
                            >
                              {line.oldLine ?? ""}
                            </span>
                            <span
                              className="w-11 shrink-0 px-1.5 text-right select-none opacity-60 border-r"
                              style={{ borderColor: "var(--border-subtle)" }}
                            >
                              {line.newLine ?? ""}
                            </span>
                            <span className="w-5 text-center select-none shrink-0 font-bold">
                              {line.kind === "add" ? "+" : line.kind === "del" ? "-" : " "}
                            </span>
                            <pre className="flex-1 m-0 pr-3 whitespace-pre">{line.content}</pre>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    /* Split Side-by-Side View */
                    <div className="grid grid-cols-2 mono text-xs divide-x" style={{ borderColor: "var(--border-subtle)" }}>
                      <div className="min-w-0 overflow-x-auto">
                        {hunk.lines
                          .filter((l) => l.kind !== "add")
                          .map((line, idx) => (
                            <div
                              key={`l-${idx}`}
                              style={{
                                backgroundColor:
                                  line.kind === "del" ? "var(--diff-del-bg)" : "transparent",
                                color:
                                  line.kind === "del"
                                    ? "var(--diff-del-text)"
                                    : "var(--text-primary)",
                              }}
                              className="flex leading-5 min-w-max"
                            >
                              <span className="w-10 shrink-0 px-1.5 text-right opacity-55 select-none">
                                {line.oldLine ?? ""}
                              </span>
                              <span className="w-4 text-center select-none shrink-0">
                                {line.kind === "del" ? "-" : " "}
                              </span>
                              <pre className="flex-1 m-0 pr-2 whitespace-pre">
                                {line.content}
                              </pre>
                            </div>
                          ))}
                      </div>
                      <div className="min-w-0 overflow-x-auto">
                        {hunk.lines
                          .filter((l) => l.kind !== "del")
                          .map((line, idx) => (
                            <div
                              key={`r-${idx}`}
                              style={{
                                backgroundColor:
                                  line.kind === "add" ? "var(--diff-add-bg)" : "transparent",
                                color:
                                  line.kind === "add"
                                    ? "var(--diff-add-text)"
                                    : "var(--text-primary)",
                              }}
                              className="flex leading-5 min-w-max"
                            >
                              <span className="w-10 shrink-0 px-1.5 text-right opacity-55 select-none">
                                {line.newLine ?? ""}
                              </span>
                              <span className="w-4 text-center select-none shrink-0">
                                {line.kind === "add" ? "+" : " "}
                              </span>
                              <pre className="flex-1 m-0 pr-2 whitespace-pre">
                                {line.content}
                              </pre>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
