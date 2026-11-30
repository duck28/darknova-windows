import { create } from "zustand";
import { api } from "../api/tauri";
import type {
  BlameLine,
  BranchInfo,
  CommitFileChange,
  CommitInfo,
  ConflictFileData,
  FileDiff,
  ForgeIssue,
  ForgePullRequest,
  ForgeRemoteInfo,
  GitFlowConfig,
  LfsStatus,
  RebaseCommitItem,
  RemoteInfo,
  RepoStatus,
  StashEntry,
  SubmoduleInfo,
  TagInfo,
  UndoStateInfo,
  WorktreeInfo,
} from "../types/git";

export type CenterMode = "graph" | "diff" | "conflict" | "rebase" | "blame" | "history";

export interface SelectedDiffTarget {
  filePath: string;
  mode: "unstaged" | "staged" | "commit" | "untracked" | "stash";
  sha?: string;
}

interface RepoStoreState {
  repoPath: string | null;
  loading: boolean;
  commits: CommitInfo[];
  status: RepoStatus | null;
  branches: BranchInfo[];
  remotes: RemoteInfo[];
  tags: TagInfo[];
  stashes: StashEntry[];
  worktrees: WorktreeInfo[];
  submodules: SubmoduleInfo[];
  lfsStatus: LfsStatus | null;
  gitflow: GitFlowConfig | null;
  undoState: UndoStateInfo;

  forgeInfo: ForgeRemoteInfo | null;
  pullRequests: ForgePullRequest[];
  issues: ForgeIssue[];

  searchQuery: string;
  branchFilter: string;

  // Selection state
  selectedView: "wip" | "commit";
  selectedCommit: CommitInfo | null;
  selectedCommitFiles: CommitFileChange[];
  centerMode: CenterMode;
  diffTarget: SelectedDiffTarget | null;
  currentDiff: FileDiff | null;
  conflictData: ConflictFileData | null;
  rebaseOntoSha: string | null;
  rebaseCommits: RebaseCommitItem[];
  blameLines: BlameLine[];
  fileHistoryCommits: CommitInfo[];

  loadRepo: (repoPath: string) => Promise<void>;
  refreshCore: () => Promise<void>;
  refreshForge: () => Promise<void>;
  setSearchQuery: (q: string) => Promise<void>;
  setBranchFilter: (branch: string) => Promise<void>;
  selectWip: () => void;
  selectCommit: (commit: CommitInfo) => Promise<void>;
  openDiff: (target: SelectedDiffTarget) => Promise<void>;
  openConflictEditor: (filePath: string) => Promise<void>;
  openInteractiveRebase: (ontoSha: string) => Promise<void>;
  openBlame: (filePath: string, rev?: string) => Promise<void>;
  openFileHistory: (filePath: string) => Promise<void>;
  closeCenterOverlay: () => void;
}

export const useRepoStore = create<RepoStoreState>((set, get) => ({
  repoPath: null,
  loading: false,
  commits: [],
  status: null,
  branches: [],
  remotes: [],
  tags: [],
  stashes: [],
  worktrees: [],
  submodules: [],
  lfsStatus: null,
  gitflow: null,
  undoState: { canUndo: false, canRedo: false },
  forgeInfo: null,
  pullRequests: [],
  issues: [],
  searchQuery: "",
  branchFilter: "",

  selectedView: "wip",
  selectedCommit: null,
  selectedCommitFiles: [],
  centerMode: "graph",
  diffTarget: null,
  currentDiff: null,
  conflictData: null,
  rebaseOntoSha: null,
  rebaseCommits: [],
  blameLines: [],
  fileHistoryCommits: [],

  loadRepo: async (repoPath) => {
    set({
      repoPath,
      loading: true,
      centerMode: "graph",
      selectedView: "wip",
      selectedCommit: null,
      selectedCommitFiles: [],
      diffTarget: null,
      currentDiff: null,
      conflictData: null,
      searchQuery: "",
      branchFilter: "",
    });
    await get().refreshCore();
    set({ loading: false });
    get().refreshForge().catch(() => {});
  },

  refreshCore: async () => {
    const repoPath = get().repoPath;
    if (!repoPath) return;
    const { searchQuery, branchFilter } = get();
    const [
      commits,
      status,
      branches,
      remotes,
      tags,
      stashes,
      worktrees,
      submodules,
      lfsStatus,
      gitflow,
      undoState,
    ] = await Promise.all([
      api.getCommitGraph(repoPath, 400, 0, searchQuery || undefined, branchFilter || undefined),
      api.getRepoStatus(repoPath),
      api.listBranches(repoPath),
      api.listRemotes(repoPath),
      api.listTags(repoPath),
      api.listStashes(repoPath),
      api.listWorktrees(repoPath).catch(() => []),
      api.listSubmodules(repoPath).catch(() => []),
      api.getLfsStatus(repoPath).catch(() => null),
      api.getGitflowConfig(repoPath).catch(() => null),
      api.getUndoState(repoPath).catch(() => ({ canUndo: false, canRedo: false })),
    ]);

    const currentDiffTarget = get().diffTarget;
    let updatedDiff = get().currentDiff;
    if (get().centerMode === "diff" && currentDiffTarget) {
      updatedDiff = await api
        .getFileDiff(
          repoPath,
          currentDiffTarget.filePath,
          currentDiffTarget.mode,
          currentDiffTarget.sha
        )
        .catch(() => null);
    }

    const selCommit = get().selectedCommit;
    const updatedCommit = selCommit
      ? commits.find((c) => c.sha === selCommit.sha) ?? selCommit
      : null;

    set({
      commits,
      status,
      branches,
      remotes,
      tags,
      stashes,
      worktrees,
      submodules,
      lfsStatus,
      gitflow,
      undoState,
      currentDiff: updatedDiff,
      selectedCommit: updatedCommit,
    });
  },

  refreshForge: async () => {
    const repoPath = get().repoPath;
    if (!repoPath) return;
    const forgeInfo = await api.detectRepoForge(repoPath).catch(() => null);
    set({ forgeInfo });
    if (forgeInfo) {
      const [pullRequests, issues] = await Promise.all([
        api.listPullRequests(repoPath).catch(() => []),
        api.listIssues(repoPath).catch(() => []),
      ]);
      set({ pullRequests, issues });
    } else {
      set({ pullRequests: [], issues: [] });
    }
  },

  setSearchQuery: async (q) => {
    set({ searchQuery: q });
    await get().refreshCore();
  },

  setBranchFilter: async (branch) => {
    set({ branchFilter: branch });
    await get().refreshCore();
  },

  selectWip: () => {
    set({ selectedView: "wip", selectedCommit: null, selectedCommitFiles: [] });
  },

  selectCommit: async (commit) => {
    const repoPath = get().repoPath;
    set({ selectedView: "commit", selectedCommit: commit, selectedCommitFiles: [] });
    if (!repoPath) return;
    if (commit.isStash) {
      const files = await api.getCommitFiles(repoPath, commit.sha).catch(() => []);
      set({ selectedCommitFiles: files });
    } else {
      const files = await api.getCommitFiles(repoPath, commit.sha).catch(() => []);
      set({ selectedCommitFiles: files });
    }
  },

  openDiff: async (target) => {
    const repoPath = get().repoPath;
    if (!repoPath) return;
    const diff = await api.getFileDiff(repoPath, target.filePath, target.mode, target.sha);
    set({
      centerMode: "diff",
      diffTarget: target,
      currentDiff: diff,
    });
  },

  openConflictEditor: async (filePath) => {
    const repoPath = get().repoPath;
    if (!repoPath) return;
    const data = await api.getConflictFile(repoPath, filePath);
    set({
      centerMode: "conflict",
      conflictData: data,
    });
  },

  openInteractiveRebase: async (ontoSha) => {
    const repoPath = get().repoPath;
    if (!repoPath) return;
    const items = await api.getInteractiveRebaseCommits(repoPath, ontoSha);
    set({
      centerMode: "rebase",
      rebaseOntoSha: ontoSha,
      rebaseCommits: items,
    });
  },

  openBlame: async (filePath, rev) => {
    const repoPath = get().repoPath;
    if (!repoPath) return;
    const lines = await api.getFileBlame(repoPath, filePath, rev);
    set({
      centerMode: "blame",
      diffTarget: { filePath, mode: "commit", sha: rev },
      blameLines: lines,
    });
  },

  openFileHistory: async (filePath) => {
    const repoPath = get().repoPath;
    if (!repoPath) return;
    const commits = await api.getFileHistory(repoPath, filePath, 100);
    set({
      centerMode: "history",
      diffTarget: { filePath, mode: "commit" },
      fileHistoryCommits: commits,
    });
  },

  closeCenterOverlay: () => {
    set({
      centerMode: "graph",
      diffTarget: null,
      currentDiff: null,
      conflictData: null,
      rebaseOntoSha: null,
      rebaseCommits: [],
    });
  },
}));
