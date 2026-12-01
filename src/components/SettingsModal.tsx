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

  const themes: { id: ThemeName; title: string; detail: string }[] = [
    { id: "system", title: "System", detail: "Follow the Windows light/dark setting" },
    { id: "dark", title: "Dark", detail: "Black canvas, white type (default)" },
    { id: "light", title: "Light", detail: "Near-white canvas, black type" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3"
      onClick={() => setSettingsOpen(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="dn-animate-in dn-surface w-[820px] max-w-[94vw] h-[600px] max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div
          className="pl-4 pr-2 h-12 border-b flex items-center justify-between gap-2 shrink-0"
          style={{ borderColor: "var(--line)" }}
        >
          <h2 className="dn-heading text-lg m-0 truncate">Preferences</h2>
          <button onClick={() => setSettingsOpen(false)} className="dn-icon-btn w-8 h-8 shrink-0" title="Close">
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 flex flex-col sm:flex-row overflow-hidden min-h-0">
          {/* Tabs: horizontal bar on narrow viewports, sidebar on wider */}
          <div
            className="border-b sm:border-b-0 sm:border-r sm:w-44 sm:py-2 flex flex-row sm:flex-col shrink-0 overflow-x-auto no-scrollbar"
            style={{ backgroundColor: "var(--bg)", borderColor: "var(--line)" }}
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
                className={`flex items-center gap-2 px-3 py-2 text-xs font-medium text-left cursor-pointer shrink-0 dn-hover ${
                  tab === item.id ? "dn-selected" : ""
                }`}
                style={{ color: tab === item.id ? "var(--fg)" : "var(--soft)" }}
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
                    <h3 className="dn-heading text-base m-0">Git profiles</h3>
                    <p className="text-xs mt-1 mb-0" style={{ color: "var(--soft)" }}>
                      Isolate Git identity, SSH keys, GPG signing & theme per profile (work / personal / OSS).
                    </p>
                  </div>
                  <button
                    onClick={addProfile}
                    className="dn-btn dn-btn-primary px-2.5"
                  >
                    <Plus size={13} /> New profile
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {config.profiles.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => saveConfig({ ...config, activeProfileId: p.id })}
                      className="flex items-center gap-2 pl-1 pr-2.5 h-7 text-xs border cursor-pointer dn-hover"
                      style={{
                        backgroundColor: p.id === activeProfile.id ? "var(--selection)" : "transparent",
                        borderColor: p.id === activeProfile.id ? "var(--fg)" : "var(--line-strong)",
                      }}
                    >
                      <ProfileAvatar profile={p} size={18} />
                      {p.name}
                    </button>
                  ))}
                </div>

                {/* Avatar & Color Picker */}
                <div
                  className="pt-3 border-t flex flex-col gap-3"
                  style={{ borderColor: "var(--line)" }}
                >
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-3">
                      <ProfileAvatar profile={activeProfile} size={44} />
                      <div>
                        <div className="dn-label">Avatar</div>
                        <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                          Choose a minimalist sea creature, upload a custom photo, or use initials.
                        </div>
                      </div>
                    </div>

                    <div className="dn-seg h-7">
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
                            className={`dn-label px-2.5 ${isSel ? "active" : ""}`}
                          >
                            {mode.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Accent Color Swatches */}
                  <div className="flex items-center gap-2">
                    <span className="dn-label">Colour</span>
                    <div className="flex items-center gap-1.5">
                      {PROFILE_COLORS.map((col) => {
                        const selected = activeProfile.avatarColor === col;
                        return (
                          <button
                            key={col}
                            type="button"
                            onClick={() => updateProfile({ ...activeProfile, avatarColor: col })}
                            className="w-5 h-5 cursor-pointer"
                            style={{
                              backgroundColor: col,
                              outline: selected ? "1px solid var(--fg)" : "none",
                              outlineOffset: 2,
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
                          (activeProfile.avatarCreature || "octopus") === creature.id;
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
                            className="p-1.5 border flex flex-col items-center gap-1 cursor-pointer dn-hover"
                            style={{
                              backgroundColor: isSel ? "var(--selection)" : "transparent",
                              borderColor: isSel ? "var(--fg)" : "var(--line)",
                            }}
                            title={creature.label}
                          >
                            <span
                              className="w-7 h-7 flex items-center justify-center"
                              style={{
                                backgroundColor: activeProfile.avatarColor,
                                color: activeProfile.avatarColor,
                              }}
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
                        className="dn-btn dn-btn-primary px-3"
                      >
                        <ImagePlus size={13} /> Upload photo...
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
                          className="dn-btn dn-btn-danger px-2.5"
                        >
                          Remove photo
                        </button>
                      )}
                      <span className="text-[11px]" style={{ color: "var(--muted)" }}>
                        Supports PNG, JPG, WebP, GIF, SVG (up to 5 MB)
                      </span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <label className="flex flex-col gap-1.5 text-xs">
                    <span className="dn-label">Profile Label</span>
                    <input
                      value={activeProfile.name}
                      onChange={(e) => updateProfile({ ...activeProfile, name: e.target.value })}
                      className="dn-input"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-xs">
                    <span className="dn-label">Default Theme</span>
                    <select
                      value={activeProfile.defaultTheme}
                      onChange={(e) =>
                        updateProfile({ ...activeProfile, defaultTheme: e.target.value })
                      }
                      className="dn-input"
                    >
                      {themes.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1.5 text-xs">
                    <span className="dn-label">Git Author Name (user.name)</span>
                    <input
                      value={activeProfile.gitName}
                      onChange={(e) => updateProfile({ ...activeProfile, gitName: e.target.value })}
                      placeholder="Jane Doe"
                      className="dn-input"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-xs">
                    <span className="dn-label">Git Author Email (user.email)</span>
                    <input
                      value={activeProfile.gitEmail}
                      onChange={(e) =>
                        updateProfile({ ...activeProfile, gitEmail: e.target.value })
                      }
                      placeholder="jane@company.com"
                      className="dn-input"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-xs sm:col-span-2">
                    <span className="dn-label">SSH Private Key Path (optional)</span>
                    <div className="flex gap-2">
                      <input
                        value={activeProfile.sshKeyPath}
                        onChange={(e) =>
                          updateProfile({ ...activeProfile, sshKeyPath: e.target.value })
                        }
                        placeholder="~/.ssh/id_ed25519_work"
                        className="dn-input flex-1 mono"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const p = await api.pickFile("Select SSH Private Key");
                          if (p) updateProfile({ ...activeProfile, sshKeyPath: p });
                        }}
                        className="dn-btn px-3"
                      >
                        Browse
                      </button>
                    </div>
                  </label>
                  <label className="flex flex-col gap-1.5 text-xs">
                    <span className="dn-label">GPG / SSH Signing Key ID</span>
                    <input
                      value={activeProfile.gpgKeyId}
                      onChange={(e) =>
                        updateProfile({ ...activeProfile, gpgKeyId: e.target.value })
                      }
                      placeholder="Optional key ID"
                      className="dn-input mono"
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

                <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: "var(--line)" }}>
                  {activeRepoPath ? (
                    <button
                      onClick={async () => {
                        await api.applyProfileToRepo(activeRepoPath, activeProfile);
                        addToast("success", "Applied profile git config to active repository");
                      }}
                      className="dn-btn px-3"
                    >
                      <GitBranch size={13} /> Write to active repo .git/config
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
                      className="dn-btn dn-btn-danger px-3"
                    >
                      <Trash2 size={13} /> Delete profile
                    </button>
                  )}
                </div>
              </div>
            )}

            {tab === "forges" && (
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="dn-heading text-base m-0">Git forge accounts</h3>
                    <p className="text-xs mt-1 mb-0" style={{ color: "var(--soft)" }}>
                      Connect GitHub, GitLab, or self-hosted Gitea / Forgejo for Launchpad PRs, Issues & Gist Patch Sharing.
                    </p>
                  </div>
                  <button
                    onClick={handleImportGhToken}
                    className="dn-btn px-2.5"
                  >
                    Import from gh CLI
                  </button>
                </div>

                <form
                  onSubmit={addForgeAccount}
                  className="pt-3 border-t grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                  style={{ borderColor: "var(--line)" }}
                >
                  <select
                    value={fProvider}
                    onChange={(e) => {
                      const p = e.target.value as ForgeAccount["provider"];
                      setFProvider(p);
                      setFHost(p === "github" ? "github.com" : p === "gitlab" ? "gitlab.com" : "gitea.example.com");
                    }}
                    className="dn-input text-xs"
                  >
                    <option value="github">GitHub / Enterprise</option>
                    <option value="gitlab">GitLab / Self-Hosted</option>
                    <option value="gitea">Gitea / Forgejo</option>
                  </select>
                  <input
                    value={fHost}
                    onChange={(e) => setFHost(e.target.value)}
                    placeholder="Host (e.g. github.com)"
                    className="dn-input text-xs"
                  />
                  <input
                    value={fLabel}
                    onChange={(e) => setFLabel(e.target.value)}
                    placeholder="Account label (e.g. Work GitHub)"
                    className="dn-input text-xs"
                  />
                  <input
                    type="password"
                    required
                    value={fToken}
                    onChange={(e) => setFToken(e.target.value)}
                    placeholder="Personal Access Token"
                    className="dn-input text-xs"
                  />
                  <button
                    type="submit"
                    className="dn-btn dn-btn-primary sm:col-span-2"
                  >
                    <Plus size={13} /> Add forge account
                  </button>
                </form>

                <div className="flex flex-col border-t" style={{ borderColor: "var(--line)" }}>
                  {config.forgeAccounts.map((acc) => (
                    <div
                      key={acc.id}
                      className="px-1 py-2.5 border-b flex items-center justify-between text-xs"
                      style={{ borderColor: "var(--line)" }}
                    >
                      <div>
                        <div className="font-semibold flex items-center gap-2">
                          {acc.label}
                          <span
                            className="dn-label px-1.5 border"
                            style={{ borderColor: "var(--line-strong)" }}
                          >
                            {acc.provider}
                          </span>
                        </div>
                        <div className="text-[11px] mono" style={{ color: "var(--muted)" }}>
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
                        className="dn-icon-btn w-7 h-7"
                        style={{ color: "var(--danger)" }}
                        title="Remove account"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                  {config.forgeAccounts.length === 0 && (
                    <div className="text-xs py-4" style={{ color: "var(--muted)" }}>
                      No forge accounts saved yet.
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === "ai" && (
              <div className="flex flex-col gap-3">
                <div>
                  <h3 className="dn-heading text-base m-0">AI commit messages</h3>
                  <p className="text-xs mt-1 mb-0" style={{ color: "var(--soft)" }}>
                    Works 100% locally with Ollama or with your own OpenAI, Anthropic, or Gemini API key.
                  </p>
                </div>

                <div className="dn-seg flex-wrap self-start">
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
                      className={`flex items-center gap-1.5 px-2.5 h-7 text-xs ${
                        aiDraft.provider === prov ? "active" : ""
                      }`}
                    >
                      <Cpu size={12} /> {AI_PRESETS[prov].label}
                    </button>
                  ))}
                </div>

                <label className="flex flex-col gap-1.5 text-xs">
                  <span className="dn-label">Base URL</span>
                  <input
                    value={aiDraft.baseUrl}
                    onChange={(e) => setAiDraft({ ...aiDraft, baseUrl: e.target.value })}
                    className="dn-input mono"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5 text-xs">
                    <span className="dn-label">Model Name</span>
                    <input
                      value={aiDraft.model}
                      onChange={(e) => setAiDraft({ ...aiDraft, model: e.target.value })}
                      className="dn-input mono"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-xs">
                    <span className="dn-label">
                      API Key {aiDraft.provider === "ollama" ? "(not needed)" : ""}
                    </span>
                    <input
                      type="password"
                      value={aiDraft.apiKey}
                      onChange={(e) => setAiDraft({ ...aiDraft, apiKey: e.target.value })}
                      placeholder={aiDraft.provider === "ollama" ? "Optional" : "sk-..."}
                      className="dn-input"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1.5 text-xs">
                  <span className="dn-label">System Prompt</span>
                  <textarea
                    rows={3}
                    value={aiDraft.systemPrompt}
                    onChange={(e) => setAiDraft({ ...aiDraft, systemPrompt: e.target.value })}
                    className="dn-input resize-none"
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
                    className="dn-btn px-3"
                  >
                    {aiTesting ? "Testing..." : "Test connection"}
                  </button>
                  <button
                    onClick={async () => {
                      await saveConfig({ ...config, aiConfig: aiDraft });
                      addToast("success", "Saved AI configuration");
                    }}
                    className="dn-btn dn-btn-primary px-3.5"
                  >
                    <Check size={13} /> Save AI settings
                  </button>
                </div>
              </div>
            )}

            {tab === "appearance" && (
              <div className="flex flex-col gap-4">
                <div>
                  <h3 className="dn-heading text-base m-0">Appearance</h3>
                  <p className="text-xs mt-1 mb-0" style={{ color: "var(--soft)" }}>
                    System follows Windows; Dark is the default.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 border" style={{ borderColor: "var(--line-strong)" }}>
                  {themes.map((t, idx) => {
                    const active = config.theme === t.id;
                    return (
                      <button
                        key={t.id}
                        onClick={() => saveConfig({ ...config, theme: t.id })}
                        className={`p-3 flex items-center gap-3 text-left cursor-pointer dn-hover ${
                          idx > 0 ? "border-t sm:border-t-0 sm:border-l" : ""
                        } ${active ? "dn-selected" : ""}`}
                        style={{ borderColor: "var(--line-strong)" }}
                        aria-pressed={active}
                      >
                        <span
                          className="w-8 h-8 border shrink-0 flex overflow-hidden"
                          style={{ borderColor: "var(--line-strong)" }}
                        >
                          {t.id !== "light" && <span className="flex-1" style={{ backgroundColor: "#000000" }} />}
                          {t.id !== "dark" && <span className="flex-1" style={{ backgroundColor: "#fafafa" }} />}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-semibold">{t.title}</div>
                          <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                            {t.detail}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <label className="flex flex-col gap-1.5 text-xs max-w-xs">
                  <span className="dn-label">Default Diff Mode</span>
                  <select
                    value={config.diffMode}
                    onChange={(e) =>
                      saveConfig({ ...config, diffMode: e.target.value as "unified" | "split" })
                    }
                    className="dn-input"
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
