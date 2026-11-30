import React, { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, GripVertical, Play, X } from "lucide-react";
import { api } from "../api/tauri";
import { useAppStore } from "../store/useAppStore";
import { useRepoStore } from "../store/useRepoStore";
import type { RebaseCommitItem, RebaseStep } from "../types/git";

type RebaseAction = RebaseStep["action"];

interface EditableStep {
  item: RebaseCommitItem;
  action: RebaseAction;
  message: string;
}

const ACTION_COLORS: Record<RebaseAction, { bg: string; fg: string }> = {
  pick: { bg: "var(--accent-teal-soft)", fg: "var(--accent-teal)" },
  reword: { bg: "var(--accent-blue-soft)", fg: "var(--accent-blue)" },
  edit: { bg: "var(--accent-amber-soft)", fg: "var(--accent-amber)" },
  squash: { bg: "var(--accent-purple-soft)", fg: "var(--accent-purple)" },
  fixup: { bg: "var(--accent-green-soft)", fg: "var(--accent-green)" },
  drop: { bg: "var(--accent-red-soft)", fg: "var(--accent-red)" },
};

export const InteractiveRebaseView: React.FC = () => {
  const activeRepoPath = useAppStore((s) => s.activeRepoPath);
  const addToast = useAppStore((s) => s.addToast);
  const { rebaseOntoSha, rebaseCommits, closeCenterOverlay, refreshCore } = useRepoStore();

  const [steps, setSteps] = useState<EditableStep[]>([]);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    setSteps(
      rebaseCommits.map((item) => ({
        item,
        action: "pick",
        message: item.body ? `${item.subject}\n\n${item.body}` : item.subject,
      }))
    );
  }, [rebaseCommits]);

  if (!rebaseOntoSha) return null;

  const move = (from: number, to: number) => {
    if (to < 0 || to >= steps.length || from === to) return;
    setSteps((prev) => {
      const next = [...prev];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  };

  const setAction = (idx: number, action: RebaseAction) => {
    setSteps((prev) =>
      prev.map((s, i) => (i === idx ? { ...s, action } : s))
    );
  };

  const handleStart = async () => {
    if (!activeRepoPath) return;
    setRunning(true);
    try {
      const payload: RebaseStep[] = steps.map((s) => ({
        action: s.action,
        sha: s.item.sha,
        message:
          s.action === "reword" || s.action === "squash" ? s.message : undefined,
      }));
      const res = await api.startInteractiveRebase(activeRepoPath, rebaseOntoSha, payload);
      await refreshCore();
      closeCenterOverlay();
      addToast(res.status === "completed" ? "success" : "info", res.message);
    } catch (err) {
      addToast("error", `Interactive rebase failed: ${String(err)}`);
    } finally {
      setRunning(false);
    }
  };

  const actions: RebaseAction[] = ["pick", "reword", "edit", "squash", "fixup", "drop"];

  return (
    <div
      className="flex-1 h-full flex flex-col overflow-hidden min-w-0"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      <div
        className="min-h-11 py-1.5 px-4 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{ backgroundColor: "var(--bg-chrome)", borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="px-2 py-0.5 rounded text-[11px] font-bold uppercase shrink-0"
            style={{ backgroundColor: "var(--accent-teal)", color: "var(--text-inverse)" }}
          >
            Interactive Rebase
          </span>
          <span className="text-xs truncate" style={{ color: "var(--text-secondary)" }}>
            Rebasing {steps.length} commit(s) onto{" "}
            <span className="mono">{rebaseOntoSha.slice(0, 7)}</span> (top executes first)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={closeCenterOverlay}
            className="gk-btn px-3 py-1 text-xs"
            style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
          >
            <X size={13} /> Cancel
          </button>
          <button
            disabled={running || steps.length === 0}
            onClick={handleStart}
            className="gk-btn px-3.5 py-1 text-xs font-semibold"
            style={{ backgroundColor: "var(--accent-green)", color: "#fff" }}
          >
            <Play size={13} /> {running ? "Rebasing..." : "Start Rebase"}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-2 max-w-4xl w-full mx-auto">
        {steps.length === 0 ? (
          <div className="text-sm text-center py-12" style={{ color: "var(--text-muted)" }}>
            No commits between {rebaseOntoSha.slice(0, 7)} and HEAD.
          </div>
        ) : (
          steps.map((step, idx) => {
            const col = ACTION_COLORS[step.action];
            const showMessageEditor =
              step.action === "reword" || step.action === "squash";
            return (
              <div
                key={step.item.sha}
                draggable
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIdx !== null) {
                    move(dragIdx, idx);
                    setDragIdx(null);
                  }
                }}
                className="rounded-md border p-2.5 flex flex-col gap-2"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor:
                    step.action === "drop" ? "var(--accent-red)" : "var(--border-default)",
                  opacity: step.action === "drop" ? 0.6 : 1,
                }}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <GripVertical
                    size={15}
                    className="cursor-grab shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  />

                  <div className="flex flex-wrap items-center gap-1 shrink-0">
                    {actions.map((act) => {
                      const active = step.action === act;
                      const c = ACTION_COLORS[act];
                      return (
                        <button
                          key={act}
                          onClick={() => setAction(idx, act)}
                          className="px-2 py-0.5 rounded text-[11px] font-semibold uppercase cursor-pointer border"
                          style={{
                            backgroundColor: active ? c.bg : "transparent",
                            color: active ? c.fg : "var(--text-muted)",
                            borderColor: active ? c.fg : "var(--border-subtle)",
                          }}
                        >
                          {act}
                        </button>
                      );
                    })}
                  </div>

                  <span
                    className="mono text-xs px-1.5 py-0.5 rounded shrink-0"
                    style={{ backgroundColor: col.bg, color: col.fg }}
                  >
                    {step.item.shortSha}
                  </span>

                  <span
                    className={`text-xs font-medium flex-1 truncate ${
                      step.action === "drop" ? "line-through" : ""
                    }`}
                  >
                    {step.item.subject}
                  </span>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      disabled={idx === 0}
                      onClick={() => move(idx, idx - 1)}
                      className="gk-btn p-1"
                      style={{ backgroundColor: "var(--bg-chrome)" }}
                      title="Move earlier"
                    >
                      <ArrowUp size={12} />
                    </button>
                    <button
                      disabled={idx === steps.length - 1}
                      onClick={() => move(idx, idx + 1)}
                      className="gk-btn p-1"
                      style={{ backgroundColor: "var(--bg-chrome)" }}
                      title="Move later"
                    >
                      <ArrowDown size={12} />
                    </button>
                  </div>
                </div>

                {showMessageEditor && (
                  <textarea
                    rows={2}
                    value={step.message}
                    onChange={(e) =>
                      setSteps((prev) =>
                        prev.map((s, i) =>
                          i === idx ? { ...s, message: e.target.value } : s
                        )
                      )
                    }
                    className="gk-input w-full text-xs mono"
                    placeholder="Enter new commit message..."
                  />
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
