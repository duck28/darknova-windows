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
  const [gistDesc, setGistDesc] = useState("Darknova shared patch");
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
        "darknova.patch",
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
        className="dn-animate-in dn-surface w-[740px] max-w-[94vw] h-[580px] max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div
          className="pl-4 pr-2 border-b flex flex-wrap items-stretch justify-between gap-x-4"
          style={{ borderColor: "var(--line)" }}
        >
          <div className="flex flex-wrap items-stretch gap-x-5 min-w-0">
            <h3 className="dn-heading text-lg m-0 self-center py-3">Patches</h3>
            <div className="flex items-stretch gap-4">
              <button
                onClick={() => setTab("create")}
                className={`dn-tab ${tab === "create" ? "active" : ""}`}
              >
                Create & share
              </button>
              <button
                onClick={() => setTab("apply")}
                className={`dn-tab ${tab === "apply" ? "active" : ""}`}
              >
                Apply
              </button>
            </div>
          </div>
          <button
            onClick={() => setPatchModalOpen(false)}
            className="dn-icon-btn w-8 h-8 self-center"
            title="Close"
          >
            <X size={16} />
          </button>
        </div>

        {tab === "create" ? (
          <div className="flex-1 p-4 flex flex-col gap-3 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="dn-seg h-7">
                {(["all", "staged", "unstaged", "commit"] as const).map((s) => (
                  <button
                    key={s}
                    disabled={s === "commit" && !selectedCommit}
                    onClick={() => setSource(s)}
                    className={`dn-label px-2.5 disabled:opacity-40 disabled:cursor-not-allowed ${
                      source === s ? "active" : ""
                    }`}
                  >
                    {s === "all" ? "All WIP" : s === "commit" ? "Selected commit" : s}
                  </button>
                ))}
              </div>
              <span className="mono text-[11px]" style={{ color: "var(--muted)" }}>
                {summary}
              </span>
            </div>

            <textarea
              readOnly
              value={patchText || "(No diff available for selected source)"}
              className="flex-1 dn-input mono text-xs resize-none selectable"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <input
                  value={gistDesc}
                  onChange={(e) => setGistDesc(e.target.value)}
                  placeholder="Gist description..."
                  className="dn-input text-xs w-48"
                />
                <label className="flex items-center gap-1 text-xs cursor-pointer">
                  <input type="checkbox" checked={gistPublic} onChange={(e) => setGistPublic(e.target.checked)} />
                  <span>Public</span>
                </label>
                <button
                  disabled={busy || !patchText.trim()}
                  onClick={handleShareGist}
                  className="dn-btn px-2.5"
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
                  className="dn-btn px-2.5"
                >
                  <Copy size={12} /> Copy
                </button>
                <button
                  disabled={!patchText.trim()}
                  onClick={handleSaveFile}
                  className="dn-btn dn-btn-primary px-3"
                >
                  <Download size={12} /> Save .patch
                </button>
              </div>
            </div>

            {sharedUrl && (
              <div
                className="pt-2 border-t text-xs flex items-center justify-between gap-2"
                style={{ borderColor: "var(--line)" }}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="dn-dot" style={{ backgroundColor: "var(--success)" }} />
                  <span className="dn-label shrink-0">Gist</span>
                  <span className="mono truncate">{sharedUrl}</span>
                </span>
                <button
                  onClick={() => api.openExternalUrl(sharedUrl)}
                  className="dn-btn px-2 h-6 min-h-0 shrink-0"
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
                className="dn-btn px-3 shrink-0"
              >
                <FileUp size={13} /> Load .patch file
              </button>
              <div className="flex-1 min-w-[200px] flex gap-1.5">
                <input
                  value={fetchUrl}
                  onChange={(e) => setFetchUrl(e.target.value)}
                  placeholder="Or paste GitHub Gist / raw patch URL..."
                  className="dn-input flex-1 text-xs"
                />
                <button
                  disabled={busy || !fetchUrl.trim()}
                  onClick={handleFetchUrl}
                  className="dn-btn px-3"
                >
                  <Link size={12} /> Fetch
                </button>
              </div>
            </div>

            <textarea
              value={applyText}
              onChange={(e) => setApplyText(e.target.value)}
              placeholder="Paste unified diff / git format-patch content here..."
              className="flex-1 dn-input mono text-xs resize-none selectable"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input type="checkbox" checked={threeWay} onChange={(e) => setThreeWay(e.target.checked)} />
                <span>Use 3-way fallback merge (--3way) if context differs</span>
              </label>

              <button
                disabled={busy || !applyText.trim()}
                onClick={handleApplyPatch}
                className="dn-btn dn-btn-primary px-4"
              >
                <Check size={13} /> Apply to working tree
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
