import React, { useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  FileCode2,
  History,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import { api } from "../api/tauri";
import { useAppStore } from "../store/useAppStore";
import { useRepoStore } from "../store/useRepoStore";

interface RightInspectorProps {
  width: number;
}

export const RightInspector: React.FC<RightInspectorProps> = ({ width }) => {
  const { config, activeRepoPath, addToast } = useAppStore();
  const {
    status,
    selectedView,
    selectedCommit,
    selectedCommitFiles,
    refreshCore,
    openDiff,
    openConflictEditor,
    openBlame,
    openFileHistory,
    selectWip,
  } = useRepoStore();

  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [amend, setAmend] = useState(false);
  const [signCommits, setSignCommits] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);

  const activeProfile =
    config.profiles.find((p) => p.id === config.activeProfileId) || config.profiles[0];

  const unstagedAll = [
    ...(status?.unstaged || []),
    ...(status?.untracked || []),
  ];
  const stagedAll = status?.staged || [];
  const conflictedAll = status?.conflicted || [];

  const handleAiGenerate = async () => {
    if (!activeRepoPath) return;
    setAiLoading(true);
    try {
      const res = await api.generateCommitMessage(activeRepoPath);
      setSummary(res.title);
      setDescription(res.body);
      addToast("success", "AI generated commit message");
    } catch (err) {
      addToast("error", String(err));
    } finally {
      setAiLoading(false);
    }
  };

  const handleCommit = async () => {
    if (!activeRepoPath) return;
    if (!summary.trim()) {
      addToast("error", "Please enter a commit summary");
      return;
    }
    setCommitting(true);
    try {
      await api.commitChanges(
        activeRepoPath,
        summary.trim(),
        description.trim(),
        amend,
        signCommits || !!activeProfile?.signCommits
      );
      setSummary("");
      setDescription("");
      setAmend(false);
      await refreshCore();
      addToast("success", "Commit created");
    } catch (err) {
      addToast("error", `Commit failed: ${String(err)}`);
    } finally {
      setCommitting(false);
    }
  };

  const statusBadge = (label: string) => {
    const map: Record<string, { char: string; color: string }> = {
      modified: { char: "M", color: "var(--accent-amber)" },
      added: { char: "A", color: "var(--accent-green)" },
      deleted: { char: "D", color: "var(--accent-red)" },
      renamed: { char: "R", color: "var(--accent-blue)" },
      untracked: { char: "?", color: "var(--accent-green)" },
      conflicted: { char: "!", color: "var(--accent-red)" },
    };
    const info = map[label] || { char: "M", color: "var(--text-muted)" };
    return (
      <span
        className="w-4 h-4 rounded flex items-center justify-center text-[10px] font-bold shrink-0"
        style={{ backgroundColor: "var(--bg-elevated)", color: info.color }}
      >
        {info.char}
      </span>
    );
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      if (!committing && (stagedAll.length > 0 || amend) && summary.trim()) {
        handleCommit();
      }
    }
  };

  if (selectedView === "commit" && selectedCommit) {
    return (
      <aside
        style={{
          width,
          backgroundColor: "var(--bg-inspector)",
          borderColor: "var(--border-subtle)",
        }}
        className="h-full border-l flex flex-col shrink-0 overflow-hidden"
      >
        <div
          className="px-3 py-2 border-b flex items-center justify-between gap-2 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <span className="text-xs font-semibold uppercase tracking-wider truncate" style={{ color: "var(--text-secondary)" }}>
            Commit Inspector
          </span>
          <button
            onClick={() => selectWip()}
            className="text-xs px-2 py-0.5 rounded gk-hover cursor-pointer shrink-0"
            style={{ color: "var(--accent-teal)" }}
          >
            Back to WIP
          </button>
        </div>

        <div
          className="p-3 border-b flex flex-col gap-2 max-h-[42%] overflow-y-auto shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="mono text-xs px-1.5 py-0.5 rounded" style={{ backgroundColor: "var(--bg-elevated)" }}>
              {selectedCommit.shortSha}
            </span>
            <button
              onClick={() => {
                navigator.clipboard.writeText(selectedCommit.sha);
                addToast("info", "Copied full SHA");
              }}
              className="flex items-center gap-1 text-[11px] hover:underline cursor-pointer shrink-0"
              style={{ color: "var(--text-secondary)" }}
            >
              <Copy size={11} /> Copy SHA
            </button>
          </div>
          <div className="text-sm font-semibold selectable break-words">{selectedCommit.subject}</div>
          {selectedCommit.body && (
            <pre
              className="text-xs whitespace-pre-wrap selectable font-sans break-words"
              style={{ color: "var(--text-secondary)" }}
            >
              {selectedCommit.body}
            </pre>
          )}
          <div className="text-xs flex flex-col gap-0.5" style={{ color: "var(--text-muted)" }}>
            <div className="break-words">
              Author: <span style={{ color: "var(--text-primary)" }}>{selectedCommit.authorName}</span>{" "}
              &lt;{selectedCommit.authorEmail}&gt;
            </div>
            <div>Date: {new Date(selectedCommit.authorTimestamp * 1000).toLocaleString()}</div>
            {selectedCommit.gpgStatus === "G" && (
              <div className="flex items-center gap-1 min-w-0 break-words" style={{ color: "var(--accent-green)" }}>
                <ShieldCheck size={12} className="shrink-0" /> Verified signature ({selectedCommit.gpgSigner || "GPG/SSH"})
              </div>
            )}
          </div>
        </div>

        <div
          className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider border-b shrink-0"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
        >
          Changed Files ({selectedCommitFiles.length})
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-1.5 flex flex-col gap-0.5">
          {selectedCommitFiles.map((f) => (
            <div
              key={f.path}
              onClick={() =>
                openDiff({
                  filePath: f.path,
                  mode: selectedCommit.isStash ? "stash" : "commit",
                  sha: selectedCommit.sha,
                })
              }
              className="group flex items-center justify-between px-2 py-1.5 rounded text-xs cursor-pointer gk-hover"
              title={f.path}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="mono text-[10px] font-bold w-3 shrink-0" style={{ color: "var(--accent-teal)" }}>
                  {f.status}
                </span>
                <span className="truncate">{f.path}</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[10px] mono" style={{ color: "var(--accent-green)" }}>
                  +{f.additions}
                </span>
                <span className="text-[10px] mono" style={{ color: "var(--accent-red)" }}>
                  -{f.deletions}
                </span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    openBlame(f.path, selectedCommit.sha);
                  }}
                  className="opacity-0 group-hover:opacity-75 hover:!opacity-100 p-0.5 cursor-pointer"
                  title="View Blame"
                >
                  <FileCode2 size={12} />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    openFileHistory(f.path);
                  }}
                  className="opacity-0 group-hover:opacity-75 hover:!opacity-100 p-0.5 cursor-pointer"
                  title="File History"
                >
                  <History size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </aside>
    );
  }

  return (
    <aside
      style={{
        width,
        backgroundColor: "var(--bg-inspector)",
        borderColor: "var(--border-subtle)",
      }}
      className="h-full border-l flex flex-col shrink-0 overflow-hidden"
    >
      {/* Active Operation / Conflict Banner */}
      {status && status.operation.kind !== "none" && (
        <div
          className="p-2.5 border-b flex flex-col gap-2"
          style={{
            backgroundColor: "var(--accent-amber-soft)",
            borderColor: "var(--accent-amber)",
          }}
        >
          <div
            className="flex items-center gap-1.5 text-xs font-semibold min-w-0"
            style={{ color: "var(--accent-amber)" }}
            title={status.operation.ontoOrHead ? `${status.operation.kind} in progress (${status.operation.ontoOrHead})` : undefined}
          >
            <AlertTriangle size={14} className="shrink-0" />
            <span className="capitalize whitespace-nowrap">{status.operation.kind} in progress</span>
            {status.operation.ontoOrHead && (
              <span className="mono truncate min-w-0">({status.operation.ontoOrHead})</span>
            )}
          </div>
          <div className="flex gap-1.5 min-w-0">
            <button
              disabled={conflictedAll.length > 0}
              onClick={async () => {
                if (!activeRepoPath) return;
                try {
                  await api.continueRepoOperation(activeRepoPath, status.operation.kind);
                  await refreshCore();
                  addToast("success", `Continued ${status.operation.kind}`);
                } catch (e) {
                  addToast("error", String(e));
                }
              }}
              className="gk-btn flex-1 py-1 text-xs"
              style={{ backgroundColor: "var(--accent-green)", color: "#fff" }}
            >
              <Check size={12} /> Continue
            </button>
            <button
              onClick={async () => {
                if (!activeRepoPath) return;
                try {
                  await api.abortRepoOperation(activeRepoPath, status.operation.kind);
                  await refreshCore();
                  addToast("info", `Aborted ${status.operation.kind}`);
                } catch (e) {
                  addToast("error", String(e));
                }
              }}
              className="gk-btn flex-1 py-1 text-xs"
              style={{ backgroundColor: "var(--accent-red)", color: "#fff" }}
            >
              <X size={12} /> Abort
            </button>
          </div>
        </div>
      )}

      {/* Conflicted Files */}
      {conflictedAll.length > 0 && (
        <div className="border-b" style={{ borderColor: "var(--border-subtle)" }}>
          <div
            className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider flex items-center justify-between min-w-0"
            style={{ color: "var(--accent-red)" }}
          >
            <span className="truncate">Conflicted Files ({conflictedAll.length})</span>
          </div>
          <div className="max-h-36 overflow-y-auto px-1.5 pb-1.5 flex flex-col gap-0.5">
            {conflictedAll.map((f) => (
              <div
                key={f.path}
                onClick={() => openConflictEditor(f.path)}
                className="flex items-center justify-between gap-1 px-2 py-1 rounded text-xs cursor-pointer hover:bg-white/5 min-w-0"
                style={{ backgroundColor: "var(--accent-red-soft)" }}
                title={f.path}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {statusBadge("conflicted")}
                  <span className="truncate font-medium">{f.path}</span>
                </div>
                <span
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0"
                  style={{ backgroundColor: "var(--accent-amber)", color: "#000" }}
                >
                  <Wrench size={10} /> Resolve
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Unstaged Files */}
      <div className="flex-1 min-h-[84px] flex flex-col border-b" style={{ borderColor: "var(--border-subtle)" }}>
        <div className="px-3 py-1.5 flex items-center justify-between gap-2 border-b shrink-0" style={{ borderColor: "var(--border-subtle)" }}>
          <span className="text-[11px] font-semibold uppercase tracking-wider truncate" style={{ color: "var(--text-secondary)" }}>
            Unstaged Files ({unstagedAll.length})
          </span>
          {unstagedAll.length > 0 && (
            <button
              onClick={async () => {
                if (!activeRepoPath) return;
                await api.stageFiles(activeRepoPath, []);
                await refreshCore();
              }}
              className="text-[11px] font-medium hover:underline cursor-pointer shrink-0"
              style={{ color: "var(--accent-green)" }}
            >
              Stage all changes
            </button>
          )}
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-1.5 flex flex-col gap-0.5">
          {unstagedAll.map((f) => (
            <div
              key={`${f.statusLabel}-${f.path}`}
              onClick={() =>
                openDiff({
                  filePath: f.path,
                  mode: f.statusLabel === "untracked" ? "untracked" : "unstaged",
                })
              }
              className="group flex items-center justify-between px-2 py-1 rounded text-xs cursor-pointer gk-hover"
              title={f.path}
            >
              <div className="flex items-center gap-2 min-w-0">
                {statusBadge(f.statusLabel)}
                <span className="truncate">{f.path}</span>
              </div>
              <div className="hidden group-hover:flex items-center gap-1 shrink-0">
                <button
                  onClick={async (e) => {
                    e.stopPropagation();
                    if (!activeRepoPath) return;
                    if (confirm(`Discard changes to ${f.path}?`)) {
                      await api.discardFiles(activeRepoPath, [f.path]);
                      await refreshCore();
                    }
                  }}
                  className="p-0.5 rounded hover:bg-white/10 cursor-pointer"
                  title="Discard file changes"
                  style={{ color: "var(--accent-red)" }}
                >
                  <RotateCcw size={12} />
                </button>
                <button
                  onClick={async (e) => {
                    e.stopPropagation();
                    if (!activeRepoPath) return;
                    await api.stageFiles(activeRepoPath, [f.path]);
                    await refreshCore();
                  }}
                  className="p-0.5 rounded hover:bg-white/10 cursor-pointer"
                  title="Stage file"
                  style={{ color: "var(--accent-green)" }}
                >
                  <Plus size={13} />
                </button>
              </div>
            </div>
          ))}
          {unstagedAll.length === 0 && (
            <div className="text-xs text-center py-4" style={{ color: "var(--text-muted)" }}>
              No unstaged files
            </div>
          )}
        </div>
      </div>

      {/* Staged Files */}
      <div className="flex-1 min-h-[84px] flex flex-col border-b" style={{ borderColor: "var(--border-subtle)" }}>
        <div className="px-3 py-1.5 flex items-center justify-between gap-2 border-b shrink-0" style={{ borderColor: "var(--border-subtle)" }}>
          <span className="text-[11px] font-semibold uppercase tracking-wider truncate" style={{ color: "var(--text-secondary)" }}>
            Staged Files ({stagedAll.length})
          </span>
          {stagedAll.length > 0 && (
            <button
              onClick={async () => {
                if (!activeRepoPath) return;
                await api.unstageFiles(activeRepoPath, []);
                await refreshCore();
              }}
              className="text-[11px] font-medium hover:underline cursor-pointer shrink-0"
              style={{ color: "var(--accent-amber)" }}
            >
              Unstage all
            </button>
          )}
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-1.5 flex flex-col gap-0.5">
          {stagedAll.map((f) => (
            <div
              key={`staged-${f.path}`}
              onClick={() => openDiff({ filePath: f.path, mode: "staged" })}
              className="group flex items-center justify-between px-2 py-1 rounded text-xs cursor-pointer gk-hover"
              title={f.path}
            >
              <div className="flex items-center gap-2 min-w-0">
                {statusBadge(f.statusLabel)}
                <span className="truncate">{f.path}</span>
              </div>
              <button
                onClick={async (e) => {
                  e.stopPropagation();
                  if (!activeRepoPath) return;
                  await api.unstageFiles(activeRepoPath, [f.path]);
                  await refreshCore();
                }}
                className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-white/10 cursor-pointer shrink-0"
                title="Unstage file"
                style={{ color: "var(--accent-amber)" }}
              >
                <Minus size={13} />
              </button>
            </div>
          ))}
          {stagedAll.length === 0 && (
            <div className="text-xs text-center py-4" style={{ color: "var(--text-muted)" }}>
              No staged files
            </div>
          )}
        </div>
      </div>

      {/* Commit Composer */}
      <div className="@container p-3 flex flex-col gap-2 shrink-0 min-w-0" style={{ backgroundColor: "var(--bg-chrome)" }}>
        <div className="flex items-center justify-between gap-2 min-w-0">
          <span className="text-[11px] font-semibold uppercase tracking-wider truncate min-w-0" style={{ color: "var(--text-secondary)" }}>
            Commit Message
          </span>
          <button
            onClick={handleAiGenerate}
            disabled={aiLoading || !activeRepoPath}
            aria-label="AI Generate commit message"
            className="gk-btn px-2 py-0.5 text-[11px] shrink-0 whitespace-nowrap"
            style={{
              backgroundColor: "var(--accent-purple-soft)",
              color: "var(--accent-purple)",
              borderColor: "var(--accent-purple)",
            }}
            title="Generate commit message with configured AI (Ollama / OpenAI / Anthropic / Gemini)"
          >
            <Sparkles size={11} className={`shrink-0 ${aiLoading ? "animate-spin" : ""}`} />
            <span className="hidden @[13rem]:inline">{aiLoading ? "Generating..." : "AI Generate"}</span>
          </button>
        </div>

        <div className="relative">
          <input
            type="text"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            onKeyDown={handleComposerKeyDown}
            placeholder="Summary (required)"
            className="gk-input w-full pr-10 text-xs"
          />
          <span
            className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] mono"
            style={{
              color:
                summary.length > 72
                  ? "var(--accent-red)"
                  : summary.length > 50
                  ? "var(--accent-amber)"
                  : "var(--text-muted)",
            }}
          >
            {summary.length}
          </span>
        </div>

        <textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          onKeyDown={handleComposerKeyDown}
          placeholder="Description (optional · Ctrl+Enter to commit)"
          className="gk-input w-full text-xs resize-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs" style={{ color: "var(--text-secondary)" }}>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={amend}
              onChange={(e) => setAmend(e.target.checked)}
            />
            <span>Amend</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={signCommits || !!activeProfile?.signCommits}
              onChange={(e) => setSignCommits(e.target.checked)}
            />
            <span>GPG Sign</span>
          </label>
        </div>

        <button
          disabled={committing || (!stagedAll.length && !amend) || !summary.trim()}
          onClick={handleCommit}
          className="gk-btn w-full min-w-0 px-2 py-2 font-semibold text-xs"
          style={{
            backgroundColor: "var(--accent-green)",
            color: "#ffffff",
          }}
          title={amend ? `Amend commit on ${status?.headBranch || "HEAD"}` : undefined}
        >
          <span className="truncate">
            {committing
              ? "Committing..."
              : amend
              ? `Amend commit on ${status?.headBranch || "HEAD"}`
              : `Commit changes to ${stagedAll.length} file(s)`}
          </span>
        </button>
      </div>
    </aside>
  );
};
