import React, { useEffect, useState } from "react";
import { Check, Copy, Download, FileUp, Link, Share2, X } from "lucide-react";
import { api } from "../api/tauri";
import { useAppStore } from "../store/useAppStore";
import { useRepoStore } from "../store/useRepoStore";

export const PatchModal: React.FC = () => {
  const {
    config,
    activeRepoPath,
    patchModalOpen,
    patchModalInitialMode,
    setPatchModalOpen,
    addToast,
  } = useAppStore();
  const { selectedCommit, refreshCore } = useRepoStore();

  const [tab, setTab] = useState<"create" | "apply">(patchModalInitialMode);
  const [source, setSource] = useState<"unstaged" | "staged" | "all" | "commit">("all");
  const [patchText, setPatchText] = useState("");
  const [summary, setSummary] = useState("");
  const [gistDesc, setGistDesc] = useState("OpenKraken shared patch");
  const [gistPublic, setGistPublic] = useState(false);
  const [sharedUrl, setSharedUrl] = useState<string | null>(null);

  const [applyText, setApplyText] = useState("");
  const [fetchUrl, setFetchUrl] = useState("");
  const [threeWay, setThreeWay] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setTab(patchModalInitialMode);
    setSharedUrl(null);
  }, [patchModalOpen, patchModalInitialMode]);

  useEffect(() => {
    if (!patchModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPatchModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [patchModalOpen, setPatchModalOpen]);

  useEffect(() => {
    if (!patchModalOpen || !activeRepoPath || tab !== "create") return;
    const sha = source === "commit" ? selectedCommit?.sha : undefined;
    if (source === "commit" && !sha) return;
    api
      .createPatch(activeRepoPath, source, sha)
      .then((res) => {
        setPatchText(res.content);
        setSummary(res.summary);
      })
      .catch((e) => {
        setPatchText("");
        setSummary(String(e));
      });
  }, [patchModalOpen, activeRepoPath, tab, source, selectedCommit?.sha]);

  if (!patchModalOpen || !activeRepoPath) return null;

  const githubToken =
    config.forgeAccounts.find((a) => a.provider === "github")?.token || "";

  const handleSaveFile = async () => {
    const dest = await api.saveFileDialog("Save Patch File", "changes.patch");
    if (!dest) return;
    await api.saveTextFile(dest, patchText);
    addToast("success", `Saved patch to ${dest}`);
  };

  const handleShareGist = async () => {
    if (!githubToken) {
      addToast("error", "Add a GitHub account token in Settings → Integrations first");
      return;
    }
    setBusy(true);
    try {
      const res = await api.sharePatchGist(
        githubToken,
        gistDesc,
        "openkraken.patch",
        patchText,
        gistPublic
      );
      setSharedUrl(res.url);
      navigator.clipboard.writeText(res.url);
      addToast("success", "Shared patch via GitHub Gist (URL copied!)");
    } catch (e) {
      addToast("error", String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async () => {
    const file = await api.pickFile("Open .patch / .diff File");
    if (!file) return;
    const content = await api.readTextFile(file);
    setApplyText(content);
  };

  const handleFetchUrl = async () => {
    if (!fetchUrl.trim()) return;
    setBusy(true);
    try {
      const content = await api.fetchPatchFromUrl(fetchUrl.trim(), githubToken || undefined);
      setApplyText(content);
      addToast("success", "Loaded patch from URL");
    } catch (e) {
      addToast("error", String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleApplyPatch = async () => {
    setBusy(true);
    try {
      const msg = await api.applyPatch(activeRepoPath, applyText, threeWay);
      await refreshCore();
      addToast("success", msg);
      setPatchModalOpen(false);
    } catch (e) {
      addToast("error", String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3"
      onClick={() => setPatchModalOpen(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ok-animate-in w-[740px] max-w-[94vw] h-[580px] max-h-[90vh] rounded-lg border flex flex-col overflow-hidden"
        style={{
          backgroundColor: "var(--bg-modal)",
          borderColor: "var(--border-default)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        <div
          className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2"
          style={{ backgroundColor: "var(--bg-chrome)", borderColor: "var(--border-subtle)" }}
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h3 className="text-sm font-semibold">Patch Sharing & Application</h3>
            <div className="flex gap-1 sm:ml-2">
              <button
                onClick={() => setTab("create")}
                className="gk-btn px-2.5 py-1 text-xs"
                style={{
                  backgroundColor: tab === "create" ? "var(--accent-teal)" : "var(--bg-elevated)",
                  color: tab === "create" ? "var(--text-inverse)" : "var(--text-primary)",
                }}
              >
                Create & Share Patch
              </button>
              <button
                onClick={() => setTab("apply")}
                className="gk-btn px-2.5 py-1 text-xs"
                style={{
                  backgroundColor: tab === "apply" ? "var(--accent-teal)" : "var(--bg-elevated)",
                  color: tab === "apply" ? "var(--text-inverse)" : "var(--text-primary)",
                }}
              >
                Apply Patch
              </button>
            </div>
          </div>
          <button onClick={() => setPatchModalOpen(false)} className="p-1 rounded hover:bg-white/10 cursor-pointer">
            <X size={16} />
          </button>
        </div>

        {tab === "create" ? (
          <div className="flex-1 p-4 flex flex-col gap-3 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {(["all", "staged", "unstaged", "commit"] as const).map((s) => (
                  <button
                    key={s}
                    disabled={s === "commit" && !selectedCommit}
                    onClick={() => setSource(s)}
                    className="gk-btn px-2.5 py-1 text-xs capitalize"
                    style={{
                      backgroundColor: source === s ? "var(--accent-teal-soft)" : "var(--bg-elevated)",
                      borderColor: source === s ? "var(--accent-teal)" : "var(--border-default)",
                      color: source === s ? "var(--accent-teal)" : "var(--text-primary)",
                    }}
                  >
                    {s === "all" ? "All WIP" : s === "commit" ? "Selected Commit" : s}
                  </button>
                ))}
              </div>
              <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                {summary}
              </span>
            </div>

            <textarea
              readOnly
              value={patchText || "(No diff available for selected source)"}
              className="flex-1 gk-input mono text-xs resize-none selectable"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <input
                  value={gistDesc}
                  onChange={(e) => setGistDesc(e.target.value)}
                  placeholder="Gist description..."
                  className="gk-input text-xs w-48"
                />
                <label className="flex items-center gap-1 text-xs cursor-pointer">
                  <input type="checkbox" checked={gistPublic} onChange={(e) => setGistPublic(e.target.checked)} />
                  <span>Public</span>
                </label>
                <button
                  disabled={busy || !patchText.trim()}
                  onClick={handleShareGist}
                  className="gk-btn px-2.5 py-1.5 text-xs"
                  style={{ backgroundColor: "var(--accent-purple)", color: "#fff" }}
                >
                  <Share2 size={12} /> Share as Gist
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  disabled={!patchText.trim()}
                  onClick={() => {
                    navigator.clipboard.writeText(patchText);
                    addToast("info", "Patch copied to clipboard");
                  }}
                  className="gk-btn px-2.5 py-1.5 text-xs"
                  style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
                >
                  <Copy size={12} /> Copy
                </button>
                <button
                  disabled={!patchText.trim()}
                  onClick={handleSaveFile}
                  className="gk-btn px-3 py-1.5 text-xs"
                  style={{ backgroundColor: "var(--accent-teal)", color: "var(--text-inverse)" }}
                >
                  <Download size={12} /> Save .patch
                </button>
              </div>
            </div>

            {sharedUrl && (
              <div
                className="px-3 py-1.5 rounded text-xs flex items-center justify-between"
                style={{ backgroundColor: "var(--accent-green-soft)", color: "var(--accent-green)" }}
              >
                <span className="truncate">Gist URL: {sharedUrl}</span>
                <button
                  onClick={() => api.openExternalUrl(sharedUrl)}
                  className="underline ml-2 cursor-pointer shrink-0"
                >
                  Open
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 p-4 flex flex-col gap-3 overflow-hidden min-h-0">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleImportFile}
                className="gk-btn px-3 py-1.5 text-xs shrink-0"
                style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
              >
                <FileUp size={13} /> Load .patch File
              </button>
              <div className="flex-1 min-w-[200px] flex gap-1.5">
                <input
                  value={fetchUrl}
                  onChange={(e) => setFetchUrl(e.target.value)}
                  placeholder="Or paste GitHub Gist / raw patch URL..."
                  className="gk-input flex-1 text-xs"
                />
                <button
                  disabled={busy || !fetchUrl.trim()}
                  onClick={handleFetchUrl}
                  className="gk-btn px-3 py-1.5 text-xs"
                  style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
                >
                  <Link size={12} /> Fetch
                </button>
              </div>
            </div>

            <textarea
              value={applyText}
              onChange={(e) => setApplyText(e.target.value)}
              placeholder="Paste unified diff / git format-patch content here..."
              className="flex-1 gk-input mono text-xs resize-none selectable"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input type="checkbox" checked={threeWay} onChange={(e) => setThreeWay(e.target.checked)} />
                <span>Use 3-way fallback merge (--3way) if context differs</span>
              </label>

              <button
                disabled={busy || !applyText.trim()}
                onClick={handleApplyPatch}
                className="gk-btn px-4 py-1.5 text-xs font-semibold"
                style={{ backgroundColor: "var(--accent-green)", color: "#fff" }}
              >
                <Check size={13} /> Apply Patch to Working Tree
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
