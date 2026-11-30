import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { api } from "../api/tauri";
import { useAppStore } from "../store/useAppStore";
import { useRepoStore } from "../store/useRepoStore";

export type ActiveActionModal =
  | null
  | { type: "branch"; startPoint?: string }
  | { type: "tag"; targetSha?: string }
  | { type: "stash" }
  | { type: "remote" }
  | { type: "worktree" }
  | { type: "submodule" }
  | { type: "gitflow-init" }
  | { type: "gitflow-start" };

interface Props {
  modal: ActiveActionModal;
  onClose: () => void;
}

export const ActionDialogs: React.FC<Props> = ({ modal, onClose }) => {
  const activeRepoPath = useAppStore((s) => s.activeRepoPath);
  const addToast = useAppStore((s) => s.addToast);
  const { refreshCore, status, branches, gitflow } = useRepoStore();

  const [name, setName] = useState("");
  const [secondary, setSecondary] = useState("");
  const [message, setMessage] = useState("");
  const [checked, setChecked] = useState(true);
  const [kind, setKind] = useState<"feature" | "release" | "hotfix">("feature");
  const [masterBr, setMasterBr] = useState(gitflow?.masterBranch || "main");
  const [developBr, setDevelopBr] = useState(gitflow?.developBranch || "develop");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setName("");
    setSecondary("");
    setMessage("");
    setChecked(true);
    setMasterBr(gitflow?.masterBranch || "main");
    setDevelopBr(gitflow?.developBranch || "develop");
  }, [modal?.type]);

  useEffect(() => {
    if (!modal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modal, onClose]);

  if (!modal || !activeRepoPath) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      switch (modal.type) {
        case "branch":
          await api.createBranch(
            activeRepoPath,
            name.trim(),
            modal.startPoint || secondary.trim() || undefined,
            checked
          );
          addToast("success", `Branch '${name.trim()}' created`);
          break;
        case "tag":
          await api.createTag(
            activeRepoPath,
            name.trim(),
            modal.targetSha || undefined,
            message.trim() || undefined
          );
          addToast("success", `Tag '${name.trim()}' created`);
          break;
        case "stash":
          await api.createStash(activeRepoPath, message.trim() || undefined, checked);
          addToast("success", "Changes stashed");
          break;
        case "remote":
          await api.addRemote(activeRepoPath, name.trim(), secondary.trim());
          addToast("success", `Remote '${name.trim()}' added`);
          break;
        case "worktree":
          await api.addWorktree(activeRepoPath, secondary.trim(), name.trim(), checked);
          addToast("success", `Worktree added at ${secondary.trim()}`);
          break;
        case "submodule":
          await api.addSubmodule(activeRepoPath, secondary.trim(), name.trim());
          addToast("success", `Submodule added at ${name.trim()}`);
          break;
        case "gitflow-init":
          await api.initGitflow(activeRepoPath, {
            initialized: true,
            masterBranch: masterBr.trim() || "main",
            developBranch: developBr.trim() || "develop",
            featurePrefix: "feature/",
            releasePrefix: "release/",
            hotfixPrefix: "hotfix/",
            versionTagPrefix: "v",
          });
          addToast("success", "GitFlow initialized");
          break;
        case "gitflow-start":
          await api.gitflowStart(activeRepoPath, kind, name.trim());
          addToast("success", `Started ${kind} '${name.trim()}'`);
          break;
      }
      await refreshCore();
      onClose();
    } catch (err) {
      addToast("error", String(err));
    } finally {
      setBusy(false);
    }
  };

  const titleMap: Record<NonNullable<ActiveActionModal>["type"], string> = {
    branch: "Create Branch",
    tag: "Create Tag",
    stash: "Stash Working Changes",
    remote: "Add Remote",
    worktree: "Add Git Worktree",
    submodule: "Add Submodule",
    "gitflow-init": "Initialize GitFlow",
    "gitflow-start": "Start GitFlow Branch",
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3"
      onClick={onClose}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
        className="ok-animate-in w-[420px] max-w-[94vw] max-h-[90vh] overflow-y-auto rounded-lg border p-4 flex flex-col gap-3"
        style={{
          backgroundColor: "var(--bg-modal)",
          borderColor: "var(--border-default)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">{titleMap[modal.type]}</h3>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-white/10 cursor-pointer">
            <X size={15} />
          </button>
        </div>

        {modal.type === "branch" && (
          <>
            <label className="flex flex-col gap-1 text-xs">
              <span style={{ color: "var(--text-secondary)" }}>Branch Name</span>
              <input
                autoFocus
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="feature/my-new-feature"
                className="gk-input"
              />
            </label>
            <div className="text-xs" style={{ color: "var(--text-muted)" }}>
              From: <span className="mono">{modal.startPoint || status?.headBranch || "HEAD"}</span>
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
              <span>Checkout branch immediately</span>
            </label>
          </>
        )}

        {modal.type === "tag" && (
          <>
            <label className="flex flex-col gap-1 text-xs">
              <span style={{ color: "var(--text-secondary)" }}>Tag Name</span>
              <input
                autoFocus
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="v1.0.0"
                className="gk-input"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span style={{ color: "var(--text-secondary)" }}>Annotation Message (optional)</span>
              <input
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Release notes..."
                className="gk-input"
              />
            </label>
          </>
        )}

        {modal.type === "stash" && (
          <>
            <label className="flex flex-col gap-1 text-xs">
              <span style={{ color: "var(--text-secondary)" }}>Stash Message (optional)</span>
              <input
                autoFocus
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="WIP: refactoring..."
                className="gk-input"
              />
            </label>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
              <span>Include untracked files (-u)</span>
            </label>
          </>
        )}

        {modal.type === "remote" && (
          <>
            <label className="flex flex-col gap-1 text-xs">
              <span style={{ color: "var(--text-secondary)" }}>Remote Name</span>
              <input
                autoFocus
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="upstream"
                className="gk-input"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span style={{ color: "var(--text-secondary)" }}>Remote URL</span>
              <input
                required
                value={secondary}
                onChange={(e) => setSecondary(e.target.value)}
                placeholder="https://github.com/org/repo.git"
                className="gk-input"
              />
            </label>
          </>
        )}

        {modal.type === "worktree" && (
          <>
            <label className="flex flex-col gap-1 text-xs">
              <span style={{ color: "var(--text-secondary)" }}>Worktree Directory Path</span>
              <div className="flex gap-1.5">
                <input
                  required
                  value={secondary}
                  onChange={(e) => setSecondary(e.target.value)}
                  placeholder="C:/path/to/worktree-folder"
                  className="gk-input flex-1"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const p = await api.pickFolder("Select Worktree Directory");
                    if (p) setSecondary(p);
                  }}
                  className="gk-btn px-2.5"
                  style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
                >
                  Browse
                </button>
              </div>
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span style={{ color: "var(--text-secondary)" }}>Branch Name</span>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                list="existing-branches-list"
                placeholder="hotfix/urgent"
                className="gk-input"
              />
              <datalist id="existing-branches-list">
                {branches.filter((b) => !b.isRemote).map((b) => (
                  <option key={b.name} value={b.name} />
                ))}
              </datalist>
            </label>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
              <span>Create new branch (-b)</span>
            </label>
          </>
        )}

        {modal.type === "submodule" && (
          <>
            <label className="flex flex-col gap-1 text-xs">
              <span style={{ color: "var(--text-secondary)" }}>Submodule Git URL</span>
              <input
                autoFocus
                required
                value={secondary}
                onChange={(e) => setSecondary(e.target.value)}
                placeholder="https://github.com/user/lib.git"
                className="gk-input"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span style={{ color: "var(--text-secondary)" }}>Relative Path</span>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="vendor/lib"
                className="gk-input"
              />
            </label>
          </>
        )}

        {modal.type === "gitflow-init" && (
          <>
            <label className="flex flex-col gap-1 text-xs">
              <span style={{ color: "var(--text-secondary)" }}>Production Branch (master/main)</span>
              <input
                value={masterBr}
                onChange={(e) => setMasterBr(e.target.value)}
                className="gk-input"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span style={{ color: "var(--text-secondary)" }}>Integration Branch (develop)</span>
              <input
                value={developBr}
                onChange={(e) => setDevelopBr(e.target.value)}
                className="gk-input"
              />
            </label>
          </>
        )}

        {modal.type === "gitflow-start" && (
          <>
            <div className="flex gap-1.5">
              {(["feature", "release", "hotfix"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKind(k)}
                  className="gk-btn flex-1 py-1.5 capitalize"
                  style={{
                    backgroundColor: kind === k ? "var(--accent-teal-soft)" : "var(--bg-elevated)",
                    borderColor: kind === k ? "var(--accent-teal)" : "var(--border-default)",
                    color: kind === k ? "var(--accent-teal)" : "var(--text-primary)",
                  }}
                >
                  {k}
                </button>
              ))}
            </div>
            <label className="flex flex-col gap-1 text-xs">
              <span style={{ color: "var(--text-secondary)" }}>Name</span>
              <input
                autoFocus
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={kind === "feature" ? "user-auth" : "1.2.0"}
                className="gk-input"
              />
            </label>
          </>
        )}

        <div className="flex justify-end gap-2 mt-1">
          <button
            type="button"
            onClick={onClose}
            className="gk-btn px-3 py-1.5"
            style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="gk-btn px-3.5 py-1.5"
            style={{ backgroundColor: "var(--accent-teal)", color: "var(--text-inverse)" }}
          >
            {busy ? "Working..." : "Confirm"}
          </button>
        </div>
      </form>
    </div>
  );
};
