import React, { useEffect, useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, X } from "lucide-react";
import { api } from "../api/tauri";
import { useAppStore } from "../store/useAppStore";
import { useRepoStore } from "../store/useRepoStore";

interface BlockChoice {
  order: ("ours" | "theirs")[];
}

export const MergeConflictEditor: React.FC = () => {
  const activeRepoPath = useAppStore((s) => s.activeRepoPath);
  const addToast = useAppStore((s) => s.addToast);
  const { conflictData, closeCenterOverlay, refreshCore } = useRepoStore();

  const [choices, setChoices] = useState<Record<number, BlockChoice>>({});
  const [manualOverride, setManualOverride] = useState<string | null>(null);
  const [activeBlockIdx, setActiveBlockIdx] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!conflictData) return;
    const init: Record<number, BlockChoice> = {};
    conflictData.blocks.forEach((b) => {
      init[b.index] = { order: ["ours"] };
    });
    setChoices(init);
    setManualOverride(null);
    setActiveBlockIdx(0);
  }, [conflictData]);

  const computedOutput = useMemo(() => {
    if (!conflictData) return "";
    const lines = conflictData.workingContent.split(/\r?\n/);
    const out: string[] = [];
    let cursor = 0;

    for (const block of conflictData.blocks) {
      while (cursor < block.startLine && cursor < lines.length) {
        out.push(lines[cursor]);
        cursor++;
      }
      const ch = choices[block.index]?.order || [];
      if (ch.length === 0) {
        // Keep markers if neither chosen yet
        for (let k = block.startLine; k <= block.endLine && k < lines.length; k++) {
          out.push(lines[k]);
        }
      } else {
        for (const side of ch) {
          if (side === "ours") {
            out.push(...block.oursLines);
          } else {
            out.push(...block.theirsLines);
          }
        }
      }
      cursor = block.endLine + 1;
    }

    while (cursor < lines.length) {
      out.push(lines[cursor]);
      cursor++;
    }
    return out.join("\n");
  }, [conflictData, choices]);

  if (!conflictData) return null;

  const finalOutput = manualOverride !== null ? manualOverride : computedOutput;
  const resolvedCount = conflictData.blocks.filter(
    (b) => (choices[b.index]?.order.length || 0) > 0
  ).length;
  const hasMarkers =
    finalOutput.includes("<<<<<<< ") ||
    finalOutput.includes("=======") ||
    finalOutput.includes(">>>>>>> ");

  const toggleSide = (blockIdx: number, side: "ours" | "theirs") => {
    setManualOverride(null);
    setChoices((prev) => {
      const curr = prev[blockIdx]?.order || [];
      const nextOrder = curr.includes(side)
        ? curr.filter((s) => s !== side)
        : [...curr, side];
      return { ...prev, [blockIdx]: { order: nextOrder } };
    });
  };

  const applyAll = (mode: "ours" | "theirs" | "both") => {
    setManualOverride(null);
    const next: Record<number, BlockChoice> = {};
    conflictData.blocks.forEach((b) => {
      next[b.index] = {
        order: mode === "both" ? ["ours", "theirs"] : [mode],
      };
    });
    setChoices(next);
  };

  const handleSave = async () => {
    if (!activeRepoPath) return;
    if (hasMarkers) {
      if (!confirm("Conflict markers still appear in output. Save anyway?")) return;
    }
    setSaving(true);
    try {
      await api.resolveConflictFile(activeRepoPath, conflictData.path, finalOutput);
      await refreshCore();
      closeCenterOverlay();
      addToast("success", `Resolved & staged ${conflictData.path}`);
    } catch (err) {
      addToast("error", String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="flex-1 h-full flex flex-col overflow-hidden min-w-0"
      style={{ backgroundColor: "var(--bg)" }}
    >
      {/* Top Action Bar */}
      <div
        className="min-h-11 py-1.5 px-3 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{ backgroundColor: "var(--bg)", borderColor: "var(--line)" }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="dn-label px-1.5 h-5 flex items-center shrink-0 border"
            style={{ borderColor: "var(--danger)", color: "var(--danger)" }}
          >
            3-way merge
          </span>
          <span className="mono text-xs font-semibold truncate" title={conflictData.path}>{conflictData.path}</span>
          <span className="mono text-[11px] shrink-0" style={{ color: "var(--muted)" }}>
            {resolvedCount}/{conflictData.blocks.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {conflictData.blocks.length > 1 && (
            <div className="flex items-center gap-0.5 mr-1">
              <button
                onClick={() => setActiveBlockIdx((i) => Math.max(0, i - 1))}
                className="dn-btn p-1"
              >
                <ChevronLeft size={13} />
              </button>
              <span className="mono text-[11px] px-1">
                {activeBlockIdx + 1}/{conflictData.blocks.length}
              </span>
              <button
                onClick={() =>
                  setActiveBlockIdx((i) => Math.min(conflictData.blocks.length - 1, i + 1))
                }
                className="dn-btn p-1"
              >
                <ChevronRight size={13} />
              </button>
            </div>
          )}

          <button
            onClick={() => applyAll("ours")}
            className="dn-btn px-2"
          >
            All current
          </button>
          <button
            onClick={() => applyAll("theirs")}
            className="dn-btn px-2"
          >
            All incoming
          </button>
          <button
            onClick={() => applyAll("both")}
            className="dn-btn px-2"
          >
            Both
          </button>

          <button
            disabled={saving}
            onClick={handleSave}
            className="dn-btn dn-btn-primary px-3"
          >
            <Check size={13} /> {saving ? "Saving..." : "Save & mark resolved"}
          </button>

          <button
            onClick={closeCenterOverlay}
            className="dn-btn p-1"
            title="Cancel"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Top Split: Current (Ours) vs Incoming (Theirs) */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 lg:divide-x divide-y lg:divide-y-0 divide-[var(--line)] overflow-hidden">
        {/* Left: Ours */}
        <div className="flex flex-col min-w-0 min-h-0 overflow-hidden">
          <div
            className="px-3 h-8 border-b flex items-center gap-2 min-w-0"
            style={{ backgroundColor: "var(--panel)", borderColor: "var(--line)" }}
          >
            <span className="dn-label shrink-0">Current</span>
            <span className="mono text-[11px] truncate" style={{ color: "var(--soft)" }}>
              {conflictData.oursLabel}
            </span>
          </div>
          <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-3">
            {conflictData.blocks.map((block) => {
              const checked = (choices[block.index]?.order || []).includes("ours");
              return (
                <div
                  key={`ours-${block.index}`}
                  className="border overflow-hidden"
                  style={{
                    borderColor: checked ? "var(--fg)" : "var(--line-strong)",
                    backgroundColor: checked ? "var(--selection)" : "transparent",
                  }}
                >
                  <label
                    className="flex items-center justify-between px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer border-b"
                    style={{ borderColor: "var(--line)" }}
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSide(block.index, "ours")}
                      />
                      <span className="mono" style={{ color: "var(--muted)" }}>
                        {String(block.index + 1).padStart(2, "0")}
                      </span>
                      Take current
                    </span>
                  </label>
                  <pre className="p-2 m-0 mono text-xs whitespace-pre overflow-x-auto">
                    {block.oursLines.join("\n") || "(empty)"}
                  </pre>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Theirs */}
        <div className="flex flex-col min-w-0 min-h-0 overflow-hidden">
          <div
            className="px-3 h-8 border-b flex items-center gap-2 min-w-0"
            style={{ backgroundColor: "var(--panel)", borderColor: "var(--line)" }}
          >
            <span className="dn-label shrink-0">Incoming</span>
            <span className="mono text-[11px] truncate" style={{ color: "var(--soft)" }}>
              {conflictData.theirsLabel}
            </span>
          </div>
          <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-3">
            {conflictData.blocks.map((block) => {
              const checked = (choices[block.index]?.order || []).includes("theirs");
              return (
                <div
                  key={`theirs-${block.index}`}
                  className="border overflow-hidden"
                  style={{
                    borderColor: checked ? "var(--fg)" : "var(--line-strong)",
                    backgroundColor: checked ? "var(--selection)" : "transparent",
                  }}
                >
                  <label
                    className="flex items-center justify-between px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer border-b"
                    style={{ borderColor: "var(--line)" }}
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSide(block.index, "theirs")}
                      />
                      <span className="mono" style={{ color: "var(--muted)" }}>
                        {String(block.index + 1).padStart(2, "0")}
                      </span>
                      Take incoming
                    </span>
                  </label>
                  <pre className="p-2 m-0 mono text-xs whitespace-pre overflow-x-auto">
                    {block.theirsLines.join("\n") || "(empty)"}
                  </pre>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom: Live Editable Output */}
      <div className="h-[38%] min-h-[130px] border-t flex flex-col shrink-0" style={{ borderColor: "var(--line-strong)" }}>
        <div
          className="px-3 h-8 border-b flex items-center justify-between"
          style={{ backgroundColor: "var(--panel)", borderColor: "var(--line)" }}
        >
          <span className="dn-label">Output · editable</span>
          {manualOverride !== null && (
            <button onClick={() => setManualOverride(null)} className="dn-btn px-2 h-6 min-h-0">
              Reset to selections
            </button>
          )}
        </div>
        <textarea
          value={finalOutput}
          onChange={(e) => setManualOverride(e.target.value)}
          spellCheck={false}
          className="flex-1 w-full p-3 mono text-xs outline-none resize-none selectable"
          style={{ backgroundColor: "var(--bg)", color: "var(--fg)" }}
        />
      </div>
    </div>
  );
};
