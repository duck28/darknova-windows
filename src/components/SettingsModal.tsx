import React, { useState } from "react";
import {
  Check,
  Cpu,
  GitBranch,
  ImagePlus,
  KeyRound,
  Palette,
  Plus,
  Sparkles,
  Trash2,
  User,
  X,
} from "lucide-react";
import { api } from "../api/tauri";
import { useAppStore } from "../store/useAppStore";
import type { AiConfig, ForgeAccount, ProfileConfig, ThemeName } from "../types/git";
import { PROFILE_COLORS, ProfileAvatar, SEA_CREATURES } from "./ProfileAvatar";

const AI_PRESETS: Record<
  AiConfig["provider"],
  { baseUrl: string; model: string; label: string }
> = {
  ollama: {
    baseUrl: "http://localhost:11434",
    model: "llama3.2",
    label: "Ollama (Local, Free)",
  },
  openai: {
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
    label: "OpenAI",
  },
  anthropic: {
    baseUrl: "https://api.anthropic.com",
    model: "claude-3-5-haiku-latest",
    label: "Anthropic Claude",
  },
  gemini: {
    baseUrl: "https://generativelanguage.googleapis.com",
    model: "gemini-2.5-flash",
    label: "Google Gemini",
  },
  custom: {
    baseUrl: "http://localhost:8000/v1",
    model: "local-model",
    label: "Custom OpenAI-Compatible",
  },
};

export const SettingsModal: React.FC = () => {
  const {
    config,
    settingsOpen,
    settingsTab,
    setSettingsOpen,
    saveConfig,
    activeRepoPath,
    addToast,
  } = useAppStore();

  const [tab, setTab] = useState(settingsTab);
  const [aiDraft, setAiDraft] = useState<AiConfig>(config.aiConfig);
  const [aiTesting, setAiTesting] = useState(false);

  // Forge add form
  const [fProvider, setFProvider] = useState<ForgeAccount["provider"]>("github");
  const [fLabel, setFLabel] = useState("");
  const [fHost, setFHost] = useState("github.com");
  const [fToken, setFToken] = useState("");

  React.useEffect(() => {
    setTab(settingsTab);
    setAiDraft(config.aiConfig);
  }, [settingsOpen, settingsTab]);

  React.useEffect(() => {
    if (!settingsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSettingsOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [settingsOpen, setSettingsOpen]);

  if (!settingsOpen) return null;

  const activeProfile =
    config.profiles.find((p) => p.id === config.activeProfileId) || config.profiles[0];

  const updateProfile = async (updated: ProfileConfig) => {
    const profiles = config.profiles.map((p) => (p.id === updated.id ? updated : p));
    await saveConfig({ ...config, profiles });
  };

  const addProfile = async () => {
    const idx = config.profiles.length;
    const p: ProfileConfig = {
      id: `prof-${Date.now()}`,
      name: `Profile ${idx + 1}`,
      avatarColor: PROFILE_COLORS[idx % PROFILE_COLORS.length],
      avatarType: "creature",
      avatarCreature: SEA_CREATURES[idx % SEA_CREATURES.length].id,
      avatarPhoto: "",
      gitName: "",
      gitEmail: "",
      sshKeyPath: "",
      gpgKeyId: "",
      signCommits: false,
      defaultTheme: config.theme,
    };
    await saveConfig({
      ...config,
      profiles: [...config.profiles, p],
      activeProfileId: p.id,
    });
  };

  const addForgeAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fToken.trim()) return;
    const acc: ForgeAccount = {
      id: `forge-${Date.now()}`,
      provider: fProvider,
      label: fLabel.trim() || `${fProvider} (${fHost})`,
      host: fHost.trim() || (fProvider === "github" ? "github.com" : fProvider === "gitlab" ? "gitlab.com" : ""),
      token: fToken.trim(),
      username: "",
    };
    await saveConfig({
      ...config,
      forgeAccounts: [...config.forgeAccounts, acc],
    });
    setFLabel("");
    setFToken("");
    addToast("success", `Added ${acc.label}`);
  };

  const handleImportGhToken = async () => {
    try {
      const tok = await api.detectGhCliToken();
      setFProvider("github");
      setFHost("github.com");
      setFLabel("GitHub (gh CLI)");
      setFToken(tok);
      addToast("success", "Imported token from gh CLI — click Add Account to save");
    } catch (err) {
      addToast("error", `gh CLI failed: ${String(err)}`);
    }
  };

  const themes: { id: ThemeName; title: string; swatch: string }[] = [
    { id: "dark", title: "GitKraken Dark", swatch: "#1b1f27" },
    { id: "midnight", title: "Midnight Neon", swatch: "#111626" },
    { id: "light", title: "GitKraken Light", swatch: "#f3f5f8" },
    { id: "high-contrast", title: "High Contrast", swatch: "#000000" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3"
      onClick={() => setSettingsOpen(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ok-animate-in w-[820px] max-w-[94vw] h-[600px] max-h-[90vh] rounded-lg border flex flex-col overflow-hidden"
        style={{
          backgroundColor: "var(--bg-modal)",
          borderColor: "var(--border-default)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
          style={{ backgroundColor: "var(--bg-chrome)", borderColor: "var(--border-subtle)" }}
        >
          <h2 className="text-sm font-semibold truncate">OpenKraken Preferences & Integrations</h2>
          <button onClick={() => setSettingsOpen(false)} className="p-1 rounded gk-hover cursor-pointer shrink-0">
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 flex flex-col sm:flex-row overflow-hidden min-h-0">
          {/* Tabs: horizontal bar on narrow viewports, sidebar on wider */}
          <div
            className="border-b sm:border-b-0 sm:border-r sm:w-44 p-2 flex flex-row sm:flex-col gap-1 shrink-0 overflow-x-auto no-scrollbar"
            style={{ backgroundColor: "var(--bg-sidebar)", borderColor: "var(--border-subtle)" }}
          >
            {[
              { id: "profiles" as const, icon: <User size={14} />, label: "Profiles" },
              { id: "forges" as const, icon: <KeyRound size={14} />, label: "Git Forges" },
              { id: "ai" as const, icon: <Sparkles size={14} />, label: "AI Commits" },
              { id: "appearance" as const, icon: <Palette size={14} />, label: "Appearance" },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className="flex items-center gap-2 px-3 py-2 rounded text-xs font-medium text-left cursor-pointer shrink-0 gk-hover"
                style={{
                  backgroundColor: tab === item.id ? "var(--accent-teal-soft)" : "transparent",
                  color: tab === item.id ? "var(--accent-teal)" : "var(--text-primary)",
                }}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          {/* Right Content */}
          <div className="flex-1 min-w-0 min-h-0 p-4 sm:p-5 overflow-y-auto">
            {tab === "profiles" && activeProfile && (
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold">Git Profiles</h3>
                    <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                      Isolate Git identity, SSH keys, GPG signing & theme per profile (work / personal / OSS).
                    </p>
                  </div>
                  <button
                    onClick={addProfile}
                    className="gk-btn px-2.5 py-1.5 text-xs"
                    style={{ backgroundColor: "var(--accent-teal)", color: "var(--text-inverse)" }}
                  >
                    <Plus size={13} /> New Profile
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {config.profiles.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => saveConfig({ ...config, activeProfileId: p.id })}
                      className="gk-btn px-3 py-1.5 text-xs"
                      style={{
                        backgroundColor:
                          p.id === activeProfile.id ? "var(--accent-teal-soft)" : "var(--bg-elevated)",
                        borderColor:
                          p.id === activeProfile.id ? "var(--accent-teal)" : "var(--border-default)",
                      }}
                    >
                      <ProfileAvatar profile={p} size={16} />
                      {p.name}
                    </button>
                  ))}
                </div>

                {/* Avatar & Color Picker */}
                <div
                  className="p-3 rounded-md border flex flex-col gap-3"
                  style={{ backgroundColor: "var(--bg-sidebar)", borderColor: "var(--border-subtle)" }}
                >
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-3">
                      <ProfileAvatar profile={activeProfile} size={44} />
                      <div>
                        <div className="text-xs font-semibold">Profile Avatar</div>
                        <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                          Choose a minimalist sea creature, upload a custom photo, or use initials.
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      {(
                        [
                          { id: "creature" as const, label: "Sea Creatures" },
                          { id: "photo" as const, label: "Custom Photo" },
                          { id: "initials" as const, label: "Initials" },
                        ] as const
                      ).map((mode) => {
                        const isSel = (activeProfile.avatarType || "creature") === mode.id;
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() =>
                              updateProfile({ ...activeProfile, avatarType: mode.id })
                            }
                            className="gk-btn px-2.5 py-1 text-[11px]"
                            style={{
                              backgroundColor: isSel
                                ? "var(--accent-teal-soft)"
                                : "var(--bg-elevated)",
                              borderColor: isSel
                                ? "var(--accent-teal)"
                                : "var(--border-default)",
                              color: isSel ? "var(--accent-teal)" : "var(--text-primary)",
                            }}
                          >
                            {mode.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Accent Color Swatches */}
                  <div className="flex items-center gap-2">
                    <span className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                      Badge Color:
                    </span>
                    <div className="flex items-center gap-1.5">
                      {PROFILE_COLORS.map((col) => {
                        const selected = activeProfile.avatarColor === col;
                        return (
                          <button
                            key={col}
                            type="button"
                            onClick={() => updateProfile({ ...activeProfile, avatarColor: col })}
                            className="w-5 h-5 rounded-full cursor-pointer border-2 transition-transform hover:scale-110"
                            style={{
                              backgroundColor: col,
                              borderColor: selected ? "#ffffff" : "transparent",
                            }}
                            title={col}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Sea Creature Grid */}
                  {(activeProfile.avatarType || "creature") === "creature" && (
                    <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                      {SEA_CREATURES.map((creature) => {
                        const isSel =
                          (activeProfile.avatarCreature || "kraken") === creature.id;
                        return (
                          <button
                            key={creature.id}
                            type="button"
                            onClick={() =>
                              updateProfile({
                                ...activeProfile,
                                avatarType: "creature",
                                avatarCreature: creature.id,
                              })
                            }
                            className="p-1.5 rounded border flex flex-col items-center gap-1 cursor-pointer hover:bg-white/5"
                            style={{
                              backgroundColor: isSel
                                ? "var(--accent-teal-soft)"
                                : "var(--bg-elevated)",
                              borderColor: isSel
                                ? "var(--accent-teal)"
                                : "var(--border-default)",
                            }}
                            title={creature.label}
                          >
                            <span
                              className="w-7 h-7 rounded-full flex items-center justify-center"
                              style={{ backgroundColor: activeProfile.avatarColor }}
                            >
                              {creature.renderSvg(22)}
                            </span>
                            <span className="text-[10px] truncate w-full text-center">
                              {creature.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Photo Upload Controls */}
                  {activeProfile.avatarType === "photo" && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const file = await api.pickImageFile("Choose Profile Avatar Image");
                          if (!file) return;
                          try {
                            const dataUrl = await api.importProfileAvatarPhoto(file);
                            await updateProfile({
                              ...activeProfile,
                              avatarType: "photo",
                              avatarPhoto: dataUrl,
                            });
                            addToast("success", "Uploaded profile photo");
                          } catch (err) {
                            addToast("error", String(err));
                          }
                        }}
                        className="gk-btn px-3 py-1.5 text-xs"
                        style={{
                          backgroundColor: "var(--accent-teal)",
                          color: "var(--text-inverse)",
                        }}
                      >
                        <ImagePlus size={13} /> Upload Photo...
                      </button>
                      {activeProfile.avatarPhoto && (
                        <button
                          type="button"
                          onClick={() =>
                            updateProfile({
                              ...activeProfile,
                              avatarPhoto: "",
                              avatarType: "creature",
                            })
                          }
                          className="gk-btn px-2.5 py-1.5 text-xs"
                          style={{
                            backgroundColor: "var(--bg-elevated)",
                            borderColor: "var(--border-default)",
                            color: "var(--accent-red)",
                          }}
                        >
                          Remove Photo
                        </button>
                      )}
                      <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                        Supports PNG, JPG, WebP, GIF, SVG (up to 5 MB)
                      </span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <label className="flex flex-col gap-1 text-xs">
                    <span style={{ color: "var(--text-secondary)" }}>Profile Label</span>
                    <input
                      value={activeProfile.name}
                      onChange={(e) => updateProfile({ ...activeProfile, name: e.target.value })}
                      className="gk-input"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs">
                    <span style={{ color: "var(--text-secondary)" }}>Default Theme</span>
                    <select
                      value={activeProfile.defaultTheme}
                      onChange={(e) =>
                        updateProfile({ ...activeProfile, defaultTheme: e.target.value })
                      }
                      className="gk-input"
                    >
                      {themes.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-xs">
                    <span style={{ color: "var(--text-secondary)" }}>Git Author Name (user.name)</span>
                    <input
                      value={activeProfile.gitName}
                      onChange={(e) => updateProfile({ ...activeProfile, gitName: e.target.value })}
                      placeholder="Jane Doe"
                      className="gk-input"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs">
                    <span style={{ color: "var(--text-secondary)" }}>Git Author Email (user.email)</span>
                    <input
                      value={activeProfile.gitEmail}
                      onChange={(e) =>
                        updateProfile({ ...activeProfile, gitEmail: e.target.value })
                      }
                      placeholder="jane@company.com"
                      className="gk-input"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs sm:col-span-2">
                    <span style={{ color: "var(--text-secondary)" }}>SSH Private Key Path (optional)</span>
                    <div className="flex gap-2">
                      <input
                        value={activeProfile.sshKeyPath}
                        onChange={(e) =>
                          updateProfile({ ...activeProfile, sshKeyPath: e.target.value })
                        }
                        placeholder="~/.ssh/id_ed25519_work"
                        className="gk-input flex-1 mono"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const p = await api.pickFile("Select SSH Private Key");
                          if (p) updateProfile({ ...activeProfile, sshKeyPath: p });
                        }}
                        className="gk-btn px-3"
                        style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
                      >
                        Browse
                      </button>
                    </div>
                  </label>
                  <label className="flex flex-col gap-1 text-xs">
                    <span style={{ color: "var(--text-secondary)" }}>GPG / SSH Signing Key ID</span>
                    <input
                      value={activeProfile.gpgKeyId}
                      onChange={(e) =>
                        updateProfile({ ...activeProfile, gpgKeyId: e.target.value })
                      }
                      placeholder="Optional key ID"
                      className="gk-input mono"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-xs pt-4 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={activeProfile.signCommits}
                      onChange={(e) =>
                        updateProfile({ ...activeProfile, signCommits: e.target.checked })
                      }
                    />
                    <span>Sign commits by default (-S)</span>
                  </label>
                </div>

                <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: "var(--border-subtle)" }}>
                  {activeRepoPath ? (
                    <button
                      onClick={async () => {
                        await api.applyProfileToRepo(activeRepoPath, activeProfile);
                        addToast("success", "Applied profile git config to active repository");
                      }}
                      className="gk-btn px-3 py-1.5 text-xs"
                      style={{ backgroundColor: "var(--accent-teal-soft)", color: "var(--accent-teal)" }}
                    >
                      <GitBranch size={13} /> Write to Active Repo .git/config
                    </button>
                  ) : (
                    <div />
                  )}

                  {config.profiles.length > 1 && (
                    <button
                      onClick={async () => {
                        const rest = config.profiles.filter((p) => p.id !== activeProfile.id);
                        await saveConfig({
                          ...config,
                          profiles: rest,
                          activeProfileId: rest[0]?.id || null,
                        });
                      }}
                      className="gk-btn px-3 py-1.5 text-xs"
                      style={{ color: "var(--accent-red)" }}
                    >
                      <Trash2 size={13} /> Delete Profile
                    </button>
                  )}
                </div>
              </div>
            )}

            {tab === "forges" && (
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold">Git Forge Accounts</h3>
                    <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                      Connect GitHub, GitLab, or self-hosted Gitea / Forgejo for Launchpad PRs, Issues & Gist Patch Sharing.
                    </p>
                  </div>
                  <button
                    onClick={handleImportGhToken}
                    className="gk-btn px-2.5 py-1.5 text-xs"
                    style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
                  >
                    Import from gh CLI
                  </button>
                </div>

                <form
                  onSubmit={addForgeAccount}
                  className="p-3 rounded border grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                  style={{ backgroundColor: "var(--bg-sidebar)", borderColor: "var(--border-subtle)" }}
                >
                  <select
                    value={fProvider}
                    onChange={(e) => {
                      const p = e.target.value as ForgeAccount["provider"];
                      setFProvider(p);
                      setFHost(p === "github" ? "github.com" : p === "gitlab" ? "gitlab.com" : "gitea.example.com");
                    }}
                    className="gk-input text-xs"
                  >
                    <option value="github">GitHub / Enterprise</option>
                    <option value="gitlab">GitLab / Self-Hosted</option>
                    <option value="gitea">Gitea / Forgejo</option>
                  </select>
                  <input
                    value={fHost}
                    onChange={(e) => setFHost(e.target.value)}
                    placeholder="Host (e.g. github.com)"
                    className="gk-input text-xs"
                  />
                  <input
                    value={fLabel}
                    onChange={(e) => setFLabel(e.target.value)}
                    placeholder="Account label (e.g. Work GitHub)"
                    className="gk-input text-xs"
                  />
                  <input
                    type="password"
                    required
                    value={fToken}
                    onChange={(e) => setFToken(e.target.value)}
                    placeholder="Personal Access Token"
                    className="gk-input text-xs"
                  />
                  <button
                    type="submit"
                    className="gk-btn sm:col-span-2 py-1.5 text-xs"
                    style={{ backgroundColor: "var(--accent-teal)", color: "var(--text-inverse)" }}
                  >
                    <Plus size={13} /> Add Forge Account
                  </button>
                </form>

                <div className="flex flex-col gap-2">
                  {config.forgeAccounts.map((acc) => (
                    <div
                      key={acc.id}
                      className="p-2.5 rounded border flex items-center justify-between text-xs"
                      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
                    >
                      <div>
                        <div className="font-semibold">
                          {acc.label}{" "}
                          <span className="uppercase text-[10px] px-1.5 py-0.5 rounded ml-1" style={{ backgroundColor: "var(--bg-chrome)", color: "var(--accent-teal)" }}>
                            {acc.provider}
                          </span>
                        </div>
                        <div className="text-[11px] mono" style={{ color: "var(--text-muted)" }}>
                          {acc.host} · ••••••••{acc.token.slice(-4)}
                        </div>
                      </div>
                      <button
                        onClick={() =>
                          saveConfig({
                            ...config,
                            forgeAccounts: config.forgeAccounts.filter((a) => a.id !== acc.id),
                          })
                        }
                        className="p-1 cursor-pointer"
                        style={{ color: "var(--accent-red)" }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                  {config.forgeAccounts.length === 0 && (
                    <div className="text-xs text-center py-4" style={{ color: "var(--text-muted)" }}>
                      No forge accounts saved yet.
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === "ai" && (
              <div className="flex flex-col gap-3">
                <div>
                  <h3 className="text-sm font-semibold">AI Commit Message Generation (BYO Key / Local Ollama)</h3>
                  <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                    Works 100% locally with Ollama or with your own OpenAI, Anthropic, or Gemini API key.
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(AI_PRESETS) as AiConfig["provider"][]).map((prov) => (
                    <button
                      key={prov}
                      onClick={() =>
                        setAiDraft({
                          ...aiDraft,
                          provider: prov,
                          baseUrl: AI_PRESETS[prov].baseUrl,
                          model: AI_PRESETS[prov].model,
                        })
                      }
                      className="gk-btn px-2.5 py-1.5 text-xs"
                      style={{
                        backgroundColor:
                          aiDraft.provider === prov
                            ? "var(--accent-purple-soft)"
                            : "var(--bg-elevated)",
                        borderColor:
                          aiDraft.provider === prov
                            ? "var(--accent-purple)"
                            : "var(--border-default)",
                        color:
                          aiDraft.provider === prov
                            ? "var(--accent-purple)"
                            : "var(--text-primary)",
                      }}
                    >
                      <Cpu size={12} /> {AI_PRESETS[prov].label}
                    </button>
                  ))}
                </div>

                <label className="flex flex-col gap-1 text-xs">
                  <span style={{ color: "var(--text-secondary)" }}>Base URL</span>
                  <input
                    value={aiDraft.baseUrl}
                    onChange={(e) => setAiDraft({ ...aiDraft, baseUrl: e.target.value })}
                    className="gk-input mono"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1 text-xs">
                    <span style={{ color: "var(--text-secondary)" }}>Model Name</span>
                    <input
                      value={aiDraft.model}
                      onChange={(e) => setAiDraft({ ...aiDraft, model: e.target.value })}
                      className="gk-input mono"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs">
                    <span style={{ color: "var(--text-secondary)" }}>
                      API Key {aiDraft.provider === "ollama" ? "(not needed)" : ""}
                    </span>
                    <input
                      type="password"
                      value={aiDraft.apiKey}
                      onChange={(e) => setAiDraft({ ...aiDraft, apiKey: e.target.value })}
                      placeholder={aiDraft.provider === "ollama" ? "Optional" : "sk-..."}
                      className="gk-input"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1 text-xs">
                  <span style={{ color: "var(--text-secondary)" }}>System Prompt</span>
                  <textarea
                    rows={3}
                    value={aiDraft.systemPrompt}
                    onChange={(e) => setAiDraft({ ...aiDraft, systemPrompt: e.target.value })}
                    className="gk-input resize-none"
                  />
                </label>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    disabled={aiTesting}
                    onClick={async () => {
                      setAiTesting(true);
                      try {
                        const msg = await api.testAiConnection(aiDraft);
                        addToast("success", msg);
                      } catch (e) {
                        addToast("error", String(e));
                      } finally {
                        setAiTesting(false);
                      }
                    }}
                    className="gk-btn px-3 py-1.5 text-xs"
                    style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
                  >
                    {aiTesting ? "Testing..." : "Test Connection"}
                  </button>
                  <button
                    onClick={async () => {
                      await saveConfig({ ...config, aiConfig: aiDraft });
                      addToast("success", "Saved AI configuration");
                    }}
                    className="gk-btn px-3.5 py-1.5 text-xs"
                    style={{ backgroundColor: "var(--accent-teal)", color: "var(--text-inverse)" }}
                  >
                    <Check size={13} /> Save AI Settings
                  </button>
                </div>
              </div>
            )}

            {tab === "appearance" && (
              <div className="flex flex-col gap-4">
                <div>
                  <h3 className="text-sm font-semibold">Theme & Editor Preferences</h3>
                  <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                    Choose a theme matching GitKraken Dark, Midnight, Light, or High Contrast.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {themes.map((t) => {
                    const active = config.theme === t.id;
                    return (
                      <button
                        key={t.id}
                        onClick={() => saveConfig({ ...config, theme: t.id })}
                        className="p-3 rounded-md border flex items-center gap-3 text-left cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: active ? "var(--accent-teal)" : "var(--border-default)",
                        }}
                      >
                        <span
                          className="w-8 h-8 rounded border shrink-0"
                          style={{ backgroundColor: t.swatch, borderColor: "var(--border-strong)" }}
                        />
                        <div className="flex-1">
                          <div className="text-xs font-semibold">{t.title}</div>
                          <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                            {active ? "Active theme" : "Click to apply"}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <label className="flex flex-col gap-1 text-xs max-w-xs">
                  <span style={{ color: "var(--text-secondary)" }}>Default Diff Mode</span>
                  <select
                    value={config.diffMode}
                    onChange={(e) =>
                      saveConfig({ ...config, diffMode: e.target.value as "unified" | "split" })
                    }
                    className="gk-input"
                  >
                    <option value="unified">Unified Diff</option>
                    <option value="split">Split Side-by-Side Diff</option>
                  </select>
                </label>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
