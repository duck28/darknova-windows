import React, { useEffect, useState } from "react";
import {
  FolderGit2,
  GitBranch,
  Layers,
  Plus,
  Rocket,
  Settings,
  User,
  X,
} from "lucide-react";
import { useAppStore } from "../store/useAppStore";
import { useRepoStore } from "../store/useRepoStore";
import { normalizeTheme } from "../utils/theme";
import { DarknovaLogo } from "./DarknovaLogo";
import { ProfileAvatar } from "./ProfileAvatar";

export const TabBar: React.FC = () => {
  const {
    config,
    mainView,
    activeRepoPath,
    closeRepoTab,
    setMainView,
    setActiveRepo,
    setSettingsOpen,
    saveConfig,
    addToast,
  } = useAppStore();
  const status = useRepoStore((s) => s.status);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setProfileMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [profileMenuOpen]);

  const activeProfile =
    config.profiles.find((p) => p.id === config.activeProfileId) || config.profiles[0];

  const handleSelectProfile = async (profileId: string) => {
    const prof = config.profiles.find((p) => p.id === profileId);
    const next = {
      ...config,
      activeProfileId: profileId,
      theme: prof?.defaultTheme ? normalizeTheme(prof.defaultTheme) : config.theme,
    };
    await saveConfig(next);
    setProfileMenuOpen(false);
    addToast("info", `Switched to profile "${prof?.name}"`);
  };

  const dirtyCount = status
    ? status.staged.length + status.unstaged.length + status.untracked.length + status.conflicted.length
    : 0;

  const viewTab = (
    view: "launchpad" | "workspaces",
    label: string,
    icon: React.ReactNode,
    title: string
  ) => {
    const active = mainView === view;
    return (
      <button
        type="button"
        onClick={() => setMainView(view)}
        className={`dn-tab px-2 shrink-0 ${active ? "active" : ""}`}
        title={title}
      >
        {icon}
        <span className="hidden md:inline">{label}</span>
      </button>
    );
  };

  return (
    <div
      className="flex items-stretch h-9 pl-1.5 pr-1.5 gap-1 border-b select-none relative z-30 min-w-0"
      style={{
        backgroundColor: "var(--bg)",
        borderColor: "var(--line)",
      }}
    >
      {/* Brand */}
      <button
        type="button"
        className="dn-icon-btn gap-2 px-1.5 mr-1 shrink-0"
        style={{ color: "var(--fg)" }}
        onClick={() => setMainView("new-tab")}
        title="Darknova Home / New Tab"
      >
        <DarknovaLogo size={16} />
        <span
          className="hidden lg:inline text-[11px] font-bold uppercase tracking-[0.18em]"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Darknova
        </span>
      </button>

      {/* Special Views: Launchpad & Workspaces */}
      {viewTab(
        "launchpad",
        "Launchpad",
        <Rocket size={13} />,
        "Launchpad — Pull Requests, Issues & WIP across repositories"
      )}
      {viewTab(
        "workspaces",
        "Workspaces",
        <Layers size={13} />,
        "Workspaces — Multi-repository groups & bulk operations"
      )}

      <div className="w-px my-2.5 mx-1 shrink-0" style={{ backgroundColor: "var(--line)" }} />

      {/* Repo Tabs */}
      <div className="flex items-stretch flex-1 min-w-0 overflow-x-auto no-scrollbar">
        {config.openTabs.map((tabPath) => {
          const isActive = mainView === "repo" && activeRepoPath === tabPath;
          const folderName = tabPath.split(/[\\/]/).filter(Boolean).pop() || tabPath;
          const showBranch = isActive && status?.headBranch;

          return (
            <div
              key={tabPath}
              onClick={() => {
                if (activeRepoPath === tabPath && mainView === "repo") return;
                setActiveRepo(tabPath).catch((e) =>
                  addToast("error", `Failed opening tab: ${String(e)}`)
                );
              }}
              className="group flex items-center gap-1.5 pl-2.5 pr-1 text-xs cursor-pointer shrink-0 max-w-[220px] border-r dn-hover"
              style={{
                backgroundColor: isActive ? "var(--panel)" : "transparent",
                color: isActive ? "var(--fg)" : "var(--muted)",
                borderColor: "var(--line)",
                boxShadow: isActive ? "inset 0 -2px 0 var(--fg)" : undefined,
              }}
              title={tabPath}
            >
              <FolderGit2 size={13} className="shrink-0" />
              <span className="truncate font-medium">{folderName}</span>
              {showBranch && (
                <span
                  className="flex items-center gap-1 px-1 text-[10.5px] mono shrink-0 border"
                  style={{ borderColor: "var(--line-strong)", color: "var(--soft)" }}
                >
                  <GitBranch size={9} />
                  <span className="max-w-[68px] truncate">{status.headBranch}</span>
                </span>
              )}
              {isActive && dirtyCount > 0 && (
                <span
                  className="dn-dot"
                  style={{ backgroundColor: "var(--warning)" }}
                  title={`${dirtyCount} uncommitted changes`}
                />
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  closeRepoTab(tabPath);
                }}
                className="dn-icon-btn w-5 h-5 opacity-50 hover:opacity-100 shrink-0"
                title="Close Tab"
              >
                <X size={11} />
              </button>
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => setMainView("new-tab")}
          className="dn-icon-btn w-8 shrink-0"
          style={{ color: mainView === "new-tab" ? "var(--fg)" : undefined }}
          title="Open / Clone / Init Repository (New Tab)"
        >
          <Plus size={15} />
        </button>
      </div>

      {/* Right Controls: Profile Selector & Settings */}
      <div className="flex items-center gap-1 shrink-0 relative">
        <button
          type="button"
          onClick={() => setProfileMenuOpen((v) => !v)}
          className="flex items-center gap-2 pl-1 pr-2 h-7 text-xs cursor-pointer border dn-hover"
          style={{
            backgroundColor: "transparent",
            color: "var(--fg)",
            borderColor: profileMenuOpen ? "var(--fg)" : "var(--line-strong)",
          }}
          title="Switch Git Profile (Author / SSH / GPG)"
        >
          <ProfileAvatar profile={activeProfile} size={18} />
          <span className="max-w-[90px] truncate hidden sm:inline">
            {activeProfile?.name || "Profile"}
          </span>
        </button>

        {profileMenuOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setProfileMenuOpen(false)} />
            <div className="dn-animate-in dn-surface absolute right-8 top-8 w-60 py-1 z-50">
              <div className="dn-label px-3 pt-2 pb-1.5">Git profiles</div>
              {config.profiles.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectProfile(p.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-1.5 text-xs text-left cursor-pointer dn-hover ${
                    p.id === activeProfile?.id ? "dn-selected" : ""
                  }`}
                >
                  <ProfileAvatar profile={p} size={20} />
                  <div className="flex-1 min-w-0">
                    <div className="truncate font-medium">{p.name}</div>
                    {p.gitEmail && (
                      <div className="truncate text-[10.5px] mono" style={{ color: "var(--muted)" }}>
                        {p.gitEmail}
                      </div>
                    )}
                  </div>
                </button>
              ))}
              <div className="my-1 border-t" style={{ borderColor: "var(--line)" }} />
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  setSettingsOpen(true, "profiles");
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-left cursor-pointer dn-hover"
              >
                <User size={12} />
                <span>Manage profiles...</span>
              </button>
            </div>
          </>
        )}

        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="dn-icon-btn w-7 h-7"
          title="Preferences & Integrations"
        >
          <Settings size={15} />
        </button>
      </div>
    </div>
  );
};
