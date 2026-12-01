import { create } from "zustand";
import { api } from "../api/tauri";
import type { AppConfig, ThemeName } from "../types/git";
import { applyTheme, normalizeTheme } from "../utils/theme";

export type MainTabView = "repo" | "new-tab" | "launchpad" | "workspaces";

export interface ToastMessage {
  id: string;
  kind: "info" | "success" | "error";
  text: string;
}

const DEFAULT_CONFIG: AppConfig = {
  theme: "dark",
  recentRepos: [],
  openTabs: [],
  activeTab: null,
  activeProfileId: "default",
  profiles: [
    {
      id: "default",
      name: "Default Profile",
      avatarColor: "#7aa2f7",
      avatarType: "creature",
      avatarCreature: "octopus",
      avatarPhoto: "",
      gitName: "",
      gitEmail: "",
      sshKeyPath: "",
      gpgKeyId: "",
      signCommits: false,
      defaultTheme: "dark",
    },
  ],
  workspaces: [],
  forgeAccounts: [],
  aiConfig: {
    provider: "ollama",
    baseUrl: "http://localhost:11434",
    apiKey: "",
    model: "llama3.2",
    systemPrompt:
      "Write a concise, clear Conventional Commits message (50-char title + optional bullet body) summarizing the staged git diff. Output JSON with fields `title` and `body`.",
  },
  fontSize: 13,
  diffMode: "unified",
  autoFetchMinutes: 0,
};

interface AppStoreState {
  config: AppConfig;
  loaded: boolean;
  mainView: MainTabView;
  activeRepoPath: string | null;
  terminalOpen: boolean;
  settingsOpen: boolean;
  settingsTab: "profiles" | "forges" | "ai" | "appearance";
  commandPaletteOpen: boolean;
  patchModalOpen: boolean;
  patchModalInitialMode: "create" | "apply";
  openWorkspaceModalOpen: boolean;
  selectedWorkspaceId: string | null;
  toasts: ToastMessage[];

  initApp: () => Promise<void>;
  saveConfig: (next: AppConfig) => Promise<void>;
  setTheme: (theme: ThemeName) => Promise<void>;
  openRepoTab: (path: string) => Promise<void>;
  closeRepoTab: (path: string) => Promise<void>;
  setMainView: (view: MainTabView) => void;
  setActiveRepo: (path: string) => Promise<void>;
  setTerminalOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean, tab?: "profiles" | "forges" | "ai" | "appearance") => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setPatchModalOpen: (open: boolean, mode?: "create" | "apply") => void;
  setOpenWorkspaceModalOpen: (open: boolean) => void;
  setSelectedWorkspaceId: (id: string | null) => void;
  addToast: (kind: "info" | "success" | "error", text: string) => void;
  removeToast: (id: string) => void;
}

export const useAppStore = create<AppStoreState>((set, get) => ({
  config: DEFAULT_CONFIG,
  loaded: false,
  mainView: "new-tab",
  activeRepoPath: null,
  terminalOpen: false,
  settingsOpen: false,
  settingsTab: "profiles",
  commandPaletteOpen: false,
  patchModalOpen: false,
  patchModalInitialMode: "create",
  openWorkspaceModalOpen: false,
  selectedWorkspaceId: null,
  toasts: [],

  initApp: async () => {
    try {
      const raw = await api.getConfig();
      const cfg: AppConfig = {
        ...raw,
        theme: applyTheme(raw.theme),
        profiles: raw.profiles.map((p) => ({ ...p, defaultTheme: normalizeTheme(p.defaultTheme) })),
      };
      const validTabs: string[] = [];
      for (const tab of cfg.openTabs) {
        try {
          const root = await api.openRepository(tab);
          if (!validTabs.includes(root)) validTabs.push(root);
        } catch {
          // Skip missing repo tab
        }
      }
      const active =
        cfg.activeTab && validTabs.includes(cfg.activeTab)
          ? cfg.activeTab
          : validTabs[0] || null;
      const updatedCfg = { ...cfg, openTabs: validTabs, activeTab: active };
      set({
        config: updatedCfg,
        loaded: true,
        activeRepoPath: active,
        mainView: active ? "repo" : "new-tab",
      });
      if (active) {
        await api.watchRepository(active).catch(() => {});
      }
    } catch {
      applyTheme("dark");
      set({ loaded: true });
    }
  },

  saveConfig: async (next) => {
    applyTheme(next.theme);
    const saved = await api.saveConfig(next);
    set({ config: saved });
  },

  setTheme: async (theme) => {
    const next = { ...get().config, theme };
    await get().saveConfig(next);
  },

  openRepoTab: async (path) => {
    const root = await api.openRepository(path);
    const cfg = await api.getConfig();
    const openTabs = cfg.openTabs.includes(root) ? cfg.openTabs : [...cfg.openTabs, root];
    const next = { ...cfg, openTabs, activeTab: root };
    await get().saveConfig(next);
    await api.watchRepository(root).catch(() => {});
    set({ activeRepoPath: root, mainView: "repo" });
  },

  closeRepoTab: async (path) => {
    const cfg = get().config;
    const openTabs = cfg.openTabs.filter((t) => t !== path);
    const activeRepoPath =
      get().activeRepoPath === path ? openTabs[0] || null : get().activeRepoPath;
    const next = { ...cfg, openTabs, activeTab: activeRepoPath };
    await get().saveConfig(next);
    set({
      activeRepoPath,
      mainView: activeRepoPath ? "repo" : "new-tab",
    });
  },

  setMainView: (view) => set({ mainView: view }),

  setActiveRepo: async (path) => {
    const cfg = get().config;
    const next = { ...cfg, activeTab: path };
    await get().saveConfig(next);
    await api.watchRepository(path).catch(() => {});
    set({ activeRepoPath: path, mainView: "repo" });
  },

  setTerminalOpen: (open) => set({ terminalOpen: open }),
  setSettingsOpen: (open, tab) =>
    set((s) => ({ settingsOpen: open, settingsTab: tab ?? s.settingsTab })),
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  setPatchModalOpen: (open, mode) =>
    set((s) => ({
      patchModalOpen: open,
      patchModalInitialMode: mode ?? s.patchModalInitialMode,
    })),
  setOpenWorkspaceModalOpen: (open) => set({ openWorkspaceModalOpen: open }),
  setSelectedWorkspaceId: (id) => set({ selectedWorkspaceId: id }),

  addToast: (kind, text) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-4), { id, kind, text }] }));
    setTimeout(() => {
      get().removeToast(id);
    }, 4500);
  },

  removeToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
