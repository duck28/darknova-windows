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
      style={{ backgroundColor: "var(--bg)" }}
    >
      <div
        className="min-h-11 py-1.5 px-4 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{ backgroundColor: "var(--bg)", borderColor: "var(--line)" }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="dn-heading text-[15px] shrink-0">Interactive rebase</span>
          <span className="text-xs truncate" style={{ color: "var(--soft)" }}>
            Rebasing {steps.length} commit(s) onto{" "}
            <span className="mono">{rebaseOntoSha.slice(0, 7)}</span> (top executes first)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={closeCenterOverlay}
            className="dn-btn px-3"
          >
            <X size={13} /> Cancel
          </button>
          <button
            disabled={running || steps.length === 0}
            onClick={handleStart}
            className="dn-btn dn-btn-primary px-3.5"
          >
            <Play size={13} /> {running ? "Rebasing..." : "Start rebase"}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 flex flex-col max-w-4xl w-full mx-auto">
        {steps.length > 0 && (
          <div className="dn-label pb-2 border-b" style={{ borderColor: "var(--line)" }}>
            Steps · drag to reorder
          </div>
        )}
        {steps.length === 0 ? (
          <div className="text-center py-12 flex flex-col gap-2" style={{ color: "var(--muted)" }}>
            <div className="dn-display text-2xl">Nothing to rebase</div>
            <div className="text-xs">
              No commits between <span className="mono">{rebaseOntoSha.slice(0, 7)}</span> and HEAD.
            </div>
          </div>
        ) : (
          steps.map((step, idx) => {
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
                className="border-b py-2.5 flex flex-col gap-2 dn-hover"
                style={{
                  borderColor: "var(--line)",
                  opacity: step.action === "drop" ? 0.55 : 1,
                }}
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <GripVertical
                    size={15}
                    className="cursor-grab shrink-0"
                    style={{ color: "var(--muted)" }}
                  />
                  <span className="mono text-[12px] w-5 shrink-0" style={{ color: "var(--muted)" }}>
                    {String(idx + 1).padStart(2, "0")}
                  </span>

                  <div className="dn-seg h-6 shrink-0">
                    {actions.map((act) => (
                      <button
                        key={act}
                        onClick={() => setAction(idx, act)}
                        className={`dn-label px-2 ${step.action === act ? "active" : ""}`}
                        style={
                          step.action === act && act === "drop"
                            ? { backgroundColor: "var(--danger)", color: "var(--bg)" }
                            : undefined
                        }
                      >
                        {act}
                      </button>
                    ))}
                  </div>

                  <span className="mono text-xs shrink-0" style={{ color: "var(--soft)" }}>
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
                      className="dn-icon-btn w-6 h-6"
                      title="Move earlier"
                    >
                      <ArrowUp size={12} />
                    </button>
                    <button
                      disabled={idx === steps.length - 1}
                      onClick={() => move(idx, idx + 1)}
                      className="dn-icon-btn w-6 h-6"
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
                    className="dn-input w-full text-xs mono"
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
