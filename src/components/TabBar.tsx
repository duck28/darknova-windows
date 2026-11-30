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
import { OpenKrakenLogo } from "./OpenKrakenLogo";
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
      theme: (prof?.defaultTheme as typeof config.theme) || config.theme,
    };
    await saveConfig(next);
    setProfileMenuOpen(false);
    addToast("info", `Switched to profile "${prof?.name}"`);
  };

  const dirtyCount = status
    ? status.staged.length + status.unstaged.length + status.untracked.length + status.conflicted.length
    : 0;

  return (
    <div
      className="flex items-center h-9 px-2 gap-1 border-b select-none relative z-30 min-w-0"
      style={{
        backgroundColor: "var(--bg-chrome)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* OpenKraken Brand Emblem */}
      <button
        type="button"
        className="flex items-center gap-1.5 px-1.5 py-1 rounded mr-0.5 cursor-pointer gk-hover shrink-0"
        onClick={() => setMainView("new-tab")}
        title="OpenKraken Home / New Tab"
      >
        <OpenKrakenLogo size={22} />
        <span className="font-semibold text-xs tracking-tight hidden lg:inline">
          OpenKraken
        </span>
      </button>

      {/* Special Views: Launchpad & Workspaces */}
      <button
        type="button"
        onClick={() => setMainView("launchpad")}
        className="flex items-center gap-1.5 px-2 h-7 rounded text-xs font-medium transition-colors cursor-pointer shrink-0 gk-hover"
        style={{
          backgroundColor: mainView === "launchpad" ? "var(--bg-elevated)" : "transparent",
          color: mainView === "launchpad" ? "var(--accent-teal)" : "var(--text-secondary)",
          borderBottom:
            mainView === "launchpad" ? "2px solid var(--accent-teal)" : "2px solid transparent",
        }}
        title="Launchpad — Pull Requests, Issues & WIP across repositories"
      >
        <Rocket size={13} />
        <span className="hidden md:inline">Launchpad</span>
      </button>

      <button
        type="button"
        onClick={() => setMainView("workspaces")}
        className="flex items-center gap-1.5 px-2 h-7 rounded text-xs font-medium transition-colors cursor-pointer shrink-0 gk-hover"
        style={{
          backgroundColor: mainView === "workspaces" ? "var(--bg-elevated)" : "transparent",
          color: mainView === "workspaces" ? "var(--accent-teal)" : "var(--text-secondary)",
          borderBottom:
            mainView === "workspaces" ? "2px solid var(--accent-teal)" : "2px solid transparent",
        }}
        title="Workspaces — Multi-repository groups & bulk operations"
      >
        <Layers size={13} />
        <span className="hidden md:inline">Workspaces</span>
      </button>

      <div className="h-4 w-px mx-1 shrink-0" style={{ backgroundColor: "var(--border-default)" }} />

      {/* Repo Tabs */}
      <div className="flex items-center gap-1 flex-1 min-w-0 overflow-x-auto no-scrollbar">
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
              className="group flex items-center gap-1.5 px-2.5 h-7 rounded-t text-xs cursor-pointer shrink-0 max-w-[210px] gk-hover"
              style={{
                backgroundColor: isActive ? "var(--bg-toolbar)" : "transparent",
                color: isActive ? "var(--text-primary)" : "var(--text-secondary)",
                borderTop: isActive ? "2px solid var(--accent-teal)" : "2px solid transparent",
                borderLeft: isActive ? "1px solid var(--border-subtle)" : "1px solid transparent",
                borderRight: isActive ? "1px solid var(--border-subtle)" : "1px solid transparent",
              }}
              title={tabPath}
            >
              <FolderGit2
                size={13}
                className="shrink-0"
                style={{ color: isActive ? "var(--accent-teal)" : "var(--text-muted)" }}
              />
              <span className="truncate font-medium">{folderName}</span>
              {showBranch && (
                <span
                  className="flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[10px] shrink-0"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <GitBranch size={9} />
                  <span className="max-w-[68px] truncate">{status.headBranch}</span>
                </span>
              )}
              {isActive && dirtyCount > 0 && (
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: "var(--accent-amber)" }}
                  title={`${dirtyCount} uncommitted changes`}
                />
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  closeRepoTab(tabPath);
                }}
                className="opacity-50 hover:opacity-100 p-0.5 rounded gk-hover cursor-pointer shrink-0"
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
          className="flex items-center justify-center w-7 h-7 rounded gk-hover cursor-pointer shrink-0"
          style={{
            color: mainView === "new-tab" ? "var(--accent-teal)" : "var(--text-secondary)",
          }}
          title="Open / Clone / Init Repository (New Tab)"
        >
          <Plus size={15} />
        </button>
      </div>

      {/* Right Controls: Profile Selector & Settings */}
      <div className="flex items-center gap-1.5 shrink-0 relative">
        <button
          type="button"
          onClick={() => setProfileMenuOpen((v) => !v)}
          className="flex items-center gap-1.5 px-2 h-7 rounded text-xs cursor-pointer hover:opacity-90"
          style={{
            backgroundColor: "var(--bg-elevated)",
            color: "var(--text-primary)",
            border: "1px solid var(--border-subtle)",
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
            <div
              className="fixed inset-0 z-40"
              onClick={() => setProfileMenuOpen(false)}
            />
            <div
              className="ok-animate-in absolute right-8 top-8 w-56 rounded-md p-1.5 z-50 border"
              style={{
                backgroundColor: "var(--bg-modal)",
                borderColor: "var(--border-default)",
                boxShadow: "var(--shadow-popover)",
              }}
            >
              <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                Git Profiles
              </div>
              {config.profiles.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectProfile(p.id)}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-xs text-left cursor-pointer gk-hover"
                  style={{
                    backgroundColor:
                      p.id === activeProfile?.id ? "var(--accent-teal-soft)" : "transparent",
                  }}
                >
                  <ProfileAvatar profile={p} size={20} />
                  <div className="flex-1 min-w-0">
                    <div className="truncate font-medium">{p.name}</div>
                    {p.gitEmail && (
                      <div className="truncate text-[10px]" style={{ color: "var(--text-muted)" }}>
                        {p.gitEmail}
                      </div>
                    )}
                  </div>
                </button>
              ))}
              <div className="my-1 border-t" style={{ borderColor: "var(--border-subtle)" }} />
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  setSettingsOpen(true, "profiles");
                }}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-xs text-left cursor-pointer gk-hover"
                style={{ color: "var(--accent-teal)" }}
              >
                <User size={12} />
                <span>Manage Profiles...</span>
              </button>
            </div>
          </>
        )}

        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="flex items-center justify-center w-7 h-7 rounded cursor-pointer gk-hover"
          style={{ color: "var(--text-secondary)" }}
          title="Preferences & Integrations"
        >
          <Settings size={15} />
        </button>
      </div>
    </div>
  );
};
