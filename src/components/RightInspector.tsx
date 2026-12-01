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
      modified: { char: "M", color: "var(--warning)" },
      added: { char: "A", color: "var(--success)" },
      deleted: { char: "D", color: "var(--danger)" },
      renamed: { char: "R", color: "var(--info)" },
      untracked: { char: "?", color: "var(--success)" },
      conflicted: { char: "!", color: "var(--danger)" },
    };
    const info = map[label] || { char: "M", color: "var(--muted)" };
    return (
      <span
        className="mono w-4 h-4 flex items-center justify-center text-[10px] font-bold shrink-0 border"
        style={{ borderColor: info.color, color: info.color }}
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
          backgroundColor: "var(--panel)",
          borderColor: "var(--line)",
        }}
        className="h-full border-l flex flex-col shrink-0 overflow-hidden"
      >
        <div
          className="px-3 h-9 border-b flex items-center justify-between gap-2 shrink-0"
          style={{ borderColor: "var(--line)" }}
        >
          <span className="dn-label truncate">Commit</span>
          <button onClick={() => selectWip()} className="dn-btn px-2 h-6 min-h-0 shrink-0">
            Back to WIP
          </button>
        </div>

        <div
          className="p-3 border-b flex flex-col gap-2 max-h-[42%] overflow-y-auto shrink-0"
          style={{ borderColor: "var(--line)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="mono text-xs px-1.5 border" style={{ borderColor: "var(--line-strong)" }}>
              {selectedCommit.shortSha}
            </span>
            <button
              onClick={() => {
                navigator.clipboard.writeText(selectedCommit.sha);
                addToast("info", "Copied full SHA");
              }}
              className="dn-icon-btn gap-1 px-1.5 h-6 text-[11px] shrink-0"
            >
              <Copy size={11} /> Copy SHA
            </button>
          </div>
          <div className="dn-heading text-[15px] selectable break-words">{selectedCommit.subject}</div>
          {selectedCommit.body && (
            <pre
              className="text-xs whitespace-pre-wrap selectable font-sans break-words"
              style={{ color: "var(--soft)" }}
            >
              {selectedCommit.body}
            </pre>
          )}
          <div className="text-xs grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 items-baseline" style={{ color: "var(--muted)" }}>
            <span className="dn-label">Author</span>
            <div className="break-words min-w-0">
              <span style={{ color: "var(--fg)" }}>{selectedCommit.authorName}</span>{" "}
              <span className="mono text-[11px]">&lt;{selectedCommit.authorEmail}&gt;</span>
            </div>
            <span className="dn-label">Date</span>
            <div className="mono text-[11px]">
              {new Date(selectedCommit.authorTimestamp * 1000).toLocaleString()}
            </div>
          </div>
          <div className="text-xs flex flex-col gap-0.5" style={{ color: "var(--muted)" }}>
            {selectedCommit.gpgStatus === "G" && (
              <div className="flex items-center gap-1 min-w-0 break-words" style={{ color: "var(--success)" }}>
                <ShieldCheck size={12} className="shrink-0" /> Verified signature ({selectedCommit.gpgSigner || "GPG/SSH"})
              </div>
            )}
          </div>
        </div>

        <div
          className="dn-label px-3 h-8 flex items-center gap-2 border-b shrink-0"
          style={{ borderColor: "var(--line)" }}
        >
          Changed files
          <span className="mono tracking-normal">{selectedCommitFiles.length}</span>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto py-1 flex flex-col">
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
              className="group flex items-center justify-between px-3 py-1.5 text-xs cursor-pointer dn-hover"
              title={f.path}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="mono text-[10px] font-bold w-3 shrink-0" style={{ color: "var(--soft)" }}>
                  {f.status}
                </span>
                <span className="mono text-[11.5px] truncate">{f.path}</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[10px] mono" style={{ color: "var(--success)" }}>
                  +{f.additions}
                </span>
                <span className="text-[10px] mono" style={{ color: "var(--danger)" }}>
                  -{f.deletions}
                </span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    openBlame(f.path, selectedCommit.sha);
                  }}
                  className="dn-icon-btn w-5 h-5 opacity-0 group-hover:opacity-75 hover:!opacity-100"
                  title="View Blame"
                >
                  <FileCode2 size={12} />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    openFileHistory(f.path);
                  }}
                  className="dn-icon-btn w-5 h-5 opacity-0 group-hover:opacity-75 hover:!opacity-100"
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
        backgroundColor: "var(--panel)",
        borderColor: "var(--line)",
      }}
      className="h-full border-l flex flex-col shrink-0 overflow-hidden"
    >
      {/* Active Operation / Conflict Banner */}
      {status && status.operation.kind !== "none" && (
        <div
          className="p-2.5 border-b flex flex-col gap-2"
          style={{
            borderColor: "var(--line)",
            boxShadow: "inset 2px 0 0 var(--warning)",
          }}
        >
          <div
            className="flex items-center gap-1.5 text-xs font-semibold min-w-0"
            style={{ color: "var(--warning)" }}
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
              className="dn-btn dn-btn-primary flex-1 h-7"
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
              className="dn-btn dn-btn-danger flex-1 h-7"
            >
              <X size={12} /> Abort
            </button>
          </div>
        </div>
      )}

      {/* Conflicted Files */}
      {conflictedAll.length > 0 && (
        <div className="border-b" style={{ borderColor: "var(--line)" }}>
          <div
            className="dn-label px-3 h-8 flex items-center gap-2 min-w-0"
            style={{ color: "var(--danger)" }}
          >
            <span className="truncate">Conflicted files</span>
            <span className="mono tracking-normal">{conflictedAll.length}</span>
          </div>
          <div className="max-h-36 overflow-y-auto pb-1 flex flex-col">
            {conflictedAll.map((f) => (
              <div
                key={f.path}
                onClick={() => openConflictEditor(f.path)}
                className="group flex items-center justify-between gap-1 px-3 py-1 text-xs cursor-pointer dn-hover min-w-0"
                title={f.path}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {statusBadge("conflicted")}
                  <span className="mono text-[11.5px] truncate font-medium">{f.path}</span>
                </div>
                <span
                  className="flex items-center gap-1 px-1.5 h-5 text-[10px] font-semibold uppercase tracking-[0.14em] shrink-0 border"
                  style={{ borderColor: "var(--danger)", color: "var(--danger)", fontFamily: "var(--font-display)" }}
                >
                  <Wrench size={10} /> Resolve
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Unstaged Files */}
      <div className="flex-1 min-h-[84px] flex flex-col border-b" style={{ borderColor: "var(--line)" }}>
        <div className="pl-3 pr-1.5 h-8 flex items-center justify-between gap-2 border-b shrink-0" style={{ borderColor: "var(--line)" }}>
          <span className="dn-label truncate flex items-center gap-2">
            Unstaged
            <span className="mono tracking-normal">{unstagedAll.length}</span>
          </span>
          {unstagedAll.length > 0 && (
            <button
              onClick={async () => {
                if (!activeRepoPath) return;
                await api.stageFiles(activeRepoPath, []);
                await refreshCore();
              }}
              className="dn-btn px-2 h-6 min-h-0 shrink-0"
            >
              Stage all
            </button>
          )}
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto py-1 flex flex-col">
          {unstagedAll.map((f) => (
            <div
              key={`${f.statusLabel}-${f.path}`}
              onClick={() =>
                openDiff({
                  filePath: f.path,
                  mode: f.statusLabel === "untracked" ? "untracked" : "unstaged",
                })
              }
              className="group flex items-center justify-between px-3 py-1 text-xs cursor-pointer dn-hover"
              title={f.path}
            >
              <div className="flex items-center gap-2 min-w-0">
                {statusBadge(f.statusLabel)}
                <span className="mono text-[11.5px] truncate">{f.path}</span>
              </div>
              <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                <button
                  onClick={async (e) => {
                    e.stopPropagation();
                    if (!activeRepoPath) return;
                    if (confirm(`Discard changes to ${f.path}?`)) {
                      await api.discardFiles(activeRepoPath, [f.path]);
                      await refreshCore();
                    }
                  }}
                  className="dn-icon-btn w-5 h-5"
                  title="Discard file changes"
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
                  className="dn-icon-btn w-5 h-5"
                  title="Stage file"
                >
                  <Plus size={13} />
                </button>
              </div>
            </div>
          ))}
          {unstagedAll.length === 0 && (
            <div className="text-xs px-3 py-3" style={{ color: "var(--muted)" }}>
              No unstaged files
            </div>
          )}
        </div>
      </div>

      {/* Staged Files */}
      <div className="flex-1 min-h-[84px] flex flex-col border-b" style={{ borderColor: "var(--line)" }}>
        <div className="pl-3 pr-1.5 h-8 flex items-center justify-between gap-2 border-b shrink-0" style={{ borderColor: "var(--line)" }}>
          <span className="dn-label truncate flex items-center gap-2">
            Staged
            <span className="mono tracking-normal">{stagedAll.length}</span>
          </span>
          {stagedAll.length > 0 && (
            <button
              onClick={async () => {
                if (!activeRepoPath) return;
                await api.unstageFiles(activeRepoPath, []);
                await refreshCore();
              }}
              className="dn-btn px-2 h-6 min-h-0 shrink-0"
            >
              Unstage all
            </button>
          )}
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto py-1 flex flex-col">
          {stagedAll.map((f) => (
            <div
              key={`staged-${f.path}`}
              onClick={() => openDiff({ filePath: f.path, mode: "staged" })}
              className="group flex items-center justify-between px-3 py-1 text-xs cursor-pointer dn-hover"
              title={f.path}
            >
              <div className="flex items-center gap-2 min-w-0">
                {statusBadge(f.statusLabel)}
                <span className="mono text-[11.5px] truncate">{f.path}</span>
              </div>
              <button
                onClick={async (e) => {
                  e.stopPropagation();
                  if (!activeRepoPath) return;
                  await api.unstageFiles(activeRepoPath, [f.path]);
                  await refreshCore();
                }}
                className="dn-icon-btn w-5 h-5 opacity-0 group-hover:opacity-100 shrink-0"
                title="Unstage file"
              >
                <Minus size={13} />
              </button>
            </div>
          ))}
          {stagedAll.length === 0 && (
            <div className="text-xs px-3 py-3" style={{ color: "var(--muted)" }}>
              No staged files
            </div>
          )}
        </div>
      </div>

      {/* Commit Composer */}
      <div className="@container p-3 flex flex-col gap-2 shrink-0 min-w-0" style={{ backgroundColor: "var(--panel)" }}>
        <div className="flex items-center justify-between gap-2 min-w-0">
          <span className="dn-label truncate min-w-0">Commit message</span>
          <button
            onClick={handleAiGenerate}
            disabled={aiLoading || !activeRepoPath}
            aria-label="AI Generate commit message"
            className="dn-btn px-2 h-6 min-h-0 shrink-0"
            title="Generate commit message with configured AI (Ollama / OpenAI / Anthropic / Gemini)"
          >
            <Sparkles size={11} className={`shrink-0 ${aiLoading ? "animate-spin" : ""}`} />
            <span className="hidden @[13rem]:inline">{aiLoading ? "Generating..." : "AI generate"}</span>
          </button>
        </div>

        <div className="relative">
          <input
            type="text"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            onKeyDown={handleComposerKeyDown}
            placeholder="Summary (required)"
            className="dn-input w-full pr-10 text-xs"
          />
          <span
            className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] mono"
            style={{
              color:
                summary.length > 72
                  ? "var(--danger)"
                  : summary.length > 50
                  ? "var(--warning)"
                  : "var(--muted)",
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
          className="dn-input w-full text-xs resize-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs" style={{ color: "var(--soft)" }}>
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
          className="dn-btn dn-btn-primary w-full min-w-0 px-2 h-8"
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
