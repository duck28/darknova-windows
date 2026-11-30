import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { open, save } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import type {
  AiConfig,
  AppConfig,
  BlameLine,
  BranchInfo,
  CommitFileChange,
  CommitInfo,
  ConflictFileData,
  DiscoveredRepo,
  FileDiff,
  ForgeIssue,
  ForgePullRequest,
  ForgeRemoteInfo,
  GeneratedCommitMessage,
  GistShareResult,
  GitFlowConfig,
  LaunchpadData,
  LfsStatus,
  PatchBundle,
  ProfileConfig,
  RebaseCommitItem,
  RebaseResult,
  RebaseStep,
  RemoteInfo,
  RepoStatus,
  StashEntry,
  SubmoduleInfo,
  TagInfo,
  UndoStateInfo,
  WorkspaceRepoSummary,
  WorktreeInfo,
} from "../types/git";

export const api = {
  // Dialogs & System
  pickFolder: (title = "Select Repository Folder") =>
    open({ directory: true, multiple: false, title }) as Promise<string | null>,
  pickFile: (title = "Select File") =>
    open({ directory: false, multiple: false, title }) as Promise<string | null>,
  pickImageFile: (title = "Select Profile Avatar Image") =>
    open({
      directory: false,
      multiple: false,
      title,
      filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp", "gif", "svg"] }],
    }) as Promise<string | null>,
  saveFileDialog: (title = "Save File", defaultPath?: string) =>
    save({ title, defaultPath }),
  openExternalUrl: (url: string) => openUrl(url),

  // Events
  onRepoChanged: (cb: (repoPath: string) => void): Promise<UnlistenFn> =>
    listen<{ repoPath: string }>("repo-changed", (e) => cb(e.payload.repoPath)),
  onPtyOutput: (cb: (payload: { id: string; data: string }) => void): Promise<UnlistenFn> =>
    listen<{ id: string; data: string }>("pty-output", (e) => cb(e.payload)),
  onPtyExit: (cb: (payload: { id: string }) => void): Promise<UnlistenFn> =>
    listen<{ id: string }>("pty-exit", (e) => cb(e.payload)),

  // Config
  getConfig: () => invoke<AppConfig>("get_config"),
  saveConfig: (config: AppConfig) => invoke<AppConfig>("save_config", { config }),

  // Repo lifecycle
  openRepository: (path: string) => invoke<string>("open_repository", { path }),
  watchRepository: (repoPath: string) => invoke<void>("watch_repository", { repoPath }),
  initRepository: (path: string, initialBranch?: string) =>
    invoke<string>("init_repository", { path, initialBranch }),
  cloneRepository: (url: string, destination: string) =>
    invoke<string>("clone_repository", { url, destination }),

  // Graph & History
  getCommitGraph: (
    repoPath: string,
    limit = 300,
    skip = 0,
    search?: string,
    branchFilter?: string
  ) => invoke<CommitInfo[]>("get_commit_graph", { repoPath, limit, skip, search, branchFilter }),
  getCommitFiles: (repoPath: string, sha: string) =>
    invoke<CommitFileChange[]>("get_commit_files", { repoPath, sha }),
  getFileHistory: (repoPath: string, filePath: string, limit = 100) =>
    invoke<CommitInfo[]>("get_file_history", { repoPath, filePath, limit }),
  getFileBlame: (repoPath: string, filePath: string, rev?: string) =>
    invoke<BlameLine[]>("get_file_blame", { repoPath, filePath, rev }),

  // Status & Diff / Staging
  getRepoStatus: (repoPath: string) => invoke<RepoStatus>("get_repo_status", { repoPath }),
  getFileDiff: (
    repoPath: string,
    filePath: string,
    mode: "unstaged" | "staged" | "commit" | "untracked" | "stash",
    sha?: string
  ) => invoke<FileDiff>("get_file_diff", { repoPath, filePath, mode, sha }),
  stageFiles: (repoPath: string, paths: string[]) =>
    invoke<void>("stage_files", { repoPath, paths }),
  unstageFiles: (repoPath: string, paths: string[]) =>
    invoke<void>("unstage_files", { repoPath, paths }),
  discardFiles: (repoPath: string, paths: string[]) =>
    invoke<void>("discard_files", { repoPath, paths }),
  applyHunkAction: (
    repoPath: string,
    filePath: string,
    hunkIndex: number,
    action: "stage" | "unstage" | "discard",
    lineIndices?: number[]
  ) =>
    invoke<void>("apply_hunk_action", {
      repoPath,
      filePath,
      hunkIndex,
      action,
      lineIndices,
    }),

  // Branches, Commits, Sync, Tags, Stashes
  listBranches: (repoPath: string) => invoke<BranchInfo[]>("list_branches", { repoPath }),
  checkoutTarget: (repoPath: string, target: string) =>
    invoke<string>("checkout_target", { repoPath, target }),
  createBranch: (repoPath: string, name: string, startPoint?: string, checkout = true) =>
    invoke<string>("create_branch", { repoPath, name, startPoint, checkout }),
  deleteBranch: (repoPath: string, name: string, force = false) =>
    invoke<string>("delete_branch", { repoPath, name, force }),
  renameBranch: (repoPath: string, oldName: string, newName: string) =>
    invoke<string>("rename_branch", { repoPath, oldName, newName }),
  commitChanges: (
    repoPath: string,
    summary: string,
    description: string,
    amend: boolean,
    sign: boolean
  ) => invoke<string>("commit_changes", { repoPath, summary, description, amend, sign }),
  mergeBranch: (repoPath: string, source: string, mode: "default" | "no-ff" | "squash") =>
    invoke<string>("merge_branch", { repoPath, source, mode }),
  rebaseBranch: (repoPath: string, onto: string) =>
    invoke<string>("rebase_branch", { repoPath, onto }),
  cherryPickCommit: (repoPath: string, sha: string) =>
    invoke<string>("cherry_pick_commit", { repoPath, sha }),
  revertCommit: (repoPath: string, sha: string) =>
    invoke<string>("revert_commit", { repoPath, sha }),
  resetToCommit: (repoPath: string, sha: string, mode: "soft" | "mixed" | "hard") =>
    invoke<string>("reset_to_commit", { repoPath, sha, mode }),
  fetchAll: (repoPath: string) => invoke<string>("fetch_all", { repoPath }),
  pullRepo: (repoPath: string, mode: "default" | "ff-only" | "rebase") =>
    invoke<string>("pull_repo", { repoPath, mode }),
  pushRepo: (repoPath: string, forceWithLease = false, includeTags = false) =>
    invoke<string>("push_repo", { repoPath, forceWithLease, includeTags }),
  listRemotes: (repoPath: string) => invoke<RemoteInfo[]>("list_remotes", { repoPath }),
  addRemote: (repoPath: string, name: string, url: string) =>
    invoke<string>("add_remote", { repoPath, name, url }),
  removeRemote: (repoPath: string, name: string) =>
    invoke<string>("remove_remote", { repoPath, name }),
  listTags: (repoPath: string) => invoke<TagInfo[]>("list_tags", { repoPath }),
  createTag: (repoPath: string, name: string, target?: string, message?: string) =>
    invoke<string>("create_tag", { repoPath, name, target, message }),
  deleteTag: (repoPath: string, name: string) =>
    invoke<string>("delete_tag", { repoPath, name }),
  pushTag: (repoPath: string, remote: string, name: string) =>
    invoke<string>("push_tag", { repoPath, remote, name }),
  listStashes: (repoPath: string) => invoke<StashEntry[]>("list_stashes", { repoPath }),
  createStash: (repoPath: string, message?: string, includeUntracked = true) =>
    invoke<string>("create_stash", { repoPath, message, includeUntracked }),
  applyStash: (repoPath: string, index: number) =>
    invoke<string>("apply_stash", { repoPath, index }),
  popStash: (repoPath: string, index: number) =>
    invoke<string>("pop_stash", { repoPath, index }),
  dropStash: (repoPath: string, index: number) =>
    invoke<string>("drop_stash", { repoPath, index }),

  // Undo/Redo
  getUndoState: (repoPath: string) => invoke<UndoStateInfo>("get_undo_state", { repoPath }),
  undoLastAction: (repoPath: string) => invoke<string>("undo_last_action", { repoPath }),
  redoLastAction: (repoPath: string) => invoke<string>("redo_last_action", { repoPath }),

  // Conflicts & Interactive Rebase
  getConflictFile: (repoPath: string, filePath: string) =>
    invoke<ConflictFileData>("get_conflict_file", { repoPath, filePath }),
  resolveConflictFile: (repoPath: string, filePath: string, resolvedContent: string) =>
    invoke<void>("resolve_conflict_file", { repoPath, filePath, resolvedContent }),
  abortRepoOperation: (repoPath: string, kind: string) =>
    invoke<string>("abort_repo_operation", { repoPath, kind }),
  continueRepoOperation: (repoPath: string, kind: string) =>
    invoke<string>("continue_repo_operation", { repoPath, kind }),
  getInteractiveRebaseCommits: (repoPath: string, ontoSha: string) =>
    invoke<RebaseCommitItem[]>("get_interactive_rebase_commits", { repoPath, ontoSha }),
  startInteractiveRebase: (repoPath: string, ontoSha: string, steps: RebaseStep[]) =>
    invoke<RebaseResult>("start_interactive_rebase", { repoPath, ontoSha, steps }),

  // Worktrees, Submodules, LFS, GitFlow
  listWorktrees: (repoPath: string) => invoke<WorktreeInfo[]>("list_worktrees", { repoPath }),
  addWorktree: (repoPath: string, path: string, branch: string, createNewBranch: boolean) =>
    invoke<string>("add_worktree", { repoPath, path, branch, createNewBranch }),
  removeWorktree: (repoPath: string, path: string, force: boolean) =>
    invoke<string>("remove_worktree", { repoPath, path, force }),
  pruneWorktrees: (repoPath: string) => invoke<string>("prune_worktrees", { repoPath }),
  listSubmodules: (repoPath: string) => invoke<SubmoduleInfo[]>("list_submodules", { repoPath }),
  updateSubmodules: (repoPath: string) => invoke<string>("update_submodules", { repoPath }),
  addSubmodule: (repoPath: string, url: string, path: string) =>
    invoke<string>("add_submodule", { repoPath, url, path }),
  getLfsStatus: (repoPath: string) => invoke<LfsStatus>("get_lfs_status", { repoPath }),
  lfsTrack: (repoPath: string, pattern: string) =>
    invoke<string>("lfs_track", { repoPath, pattern }),
  lfsUntrack: (repoPath: string, pattern: string) =>
    invoke<string>("lfs_untrack", { repoPath, pattern }),
  lfsPull: (repoPath: string) => invoke<string>("lfs_pull", { repoPath }),
  lfsPush: (repoPath: string) => invoke<string>("lfs_push", { repoPath }),
  lfsPrune: (repoPath: string) => invoke<string>("lfs_prune", { repoPath }),
  getGitflowConfig: (repoPath: string) =>
    invoke<GitFlowConfig>("get_gitflow_config", { repoPath }),
  initGitflow: (repoPath: string, cfg: GitFlowConfig) =>
    invoke<GitFlowConfig>("init_gitflow", { repoPath, cfg }),
  gitflowStart: (repoPath: string, kind: "feature" | "release" | "hotfix", name: string) =>
    invoke<string>("gitflow_start", { repoPath, kind, name }),
  gitflowFinish: (repoPath: string, kind: "feature" | "release" | "hotfix", name: string) =>
    invoke<string>("gitflow_finish", { repoPath, kind, name }),

  // Patches
  createPatch: (
    repoPath: string,
    source: "unstaged" | "staged" | "all" | "commit" | "range",
    target?: string
  ) => invoke<PatchBundle>("create_patch", { repoPath, source, target }),
  applyPatch: (repoPath: string, patchContent: string, threeWay: boolean) =>
    invoke<string>("apply_patch", { repoPath, patchContent, threeWay }),
  sharePatchGist: (
    token: string,
    description: string,
    filename: string,
    content: string,
    isPublic: boolean
  ) =>
    invoke<GistShareResult>("share_patch_gist", {
      token,
      description,
      filename,
      content,
      public: isPublic,
    }),
  fetchPatchFromUrl: (url: string, token?: string) =>
    invoke<string>("fetch_patch_from_url", { url, token }),
  saveTextFile: (path: string, content: string) =>
    invoke<void>("save_text_file", { path, content }),
  readTextFile: (path: string) => invoke<string>("read_text_file", { path }),

  // Forges, Launchpad, Workspaces, AI, Profiles
  detectRepoForge: (repoPath: string) =>
    invoke<ForgeRemoteInfo | null>("detect_repo_forge", { repoPath }),
  detectGhCliToken: () => invoke<string>("detect_gh_cli_token"),
  listPullRequests: (repoPath: string) =>
    invoke<ForgePullRequest[]>("list_pull_requests", { repoPath }),
  listIssues: (repoPath: string) => invoke<ForgeIssue[]>("list_issues", { repoPath }),
  createPullRequest: (
    repoPath: string,
    title: string,
    body: string,
    head: string,
    base: string,
    draft: boolean
  ) => invoke<ForgePullRequest>("create_pull_request", { repoPath, title, body, head, base, draft }),
  checkoutPullRequest: (repoPath: string, prNumber: number, sourceBranch: string) =>
    invoke<string>("checkout_pull_request", { repoPath, prNumber, sourceBranch }),
  getWorkspaceSummaries: (repoPaths: string[]) =>
    invoke<WorkspaceRepoSummary[]>("get_workspace_summaries", { repoPaths }),
  discoverGitRepos: (rootPath: string, maxDepth = 5) =>
    invoke<DiscoveredRepo[]>("discover_git_repos", { rootPath, maxDepth }),
  importProfileAvatarPhoto: (filePath: string) =>
    invoke<string>("import_profile_avatar_photo", { filePath }),
  getLaunchpadSummary: (repoPaths: string[]) =>
    invoke<LaunchpadData>("get_launchpad_summary", { repoPaths }),
  generateCommitMessage: (repoPath: string) =>
    invoke<GeneratedCommitMessage>("generate_commit_message", { repoPath }),
  testAiConnection: (aiConfig: AiConfig) =>
    invoke<string>("test_ai_connection", { aiConfig }),
  applyProfileToRepo: (repoPath: string, profile: ProfileConfig) =>
    invoke<void>("apply_profile_to_repo", { repoPath, profile }),

  // Terminal PTY
  ptySpawn: (cwd: string, cols: number, rows: number) =>
    invoke<string>("pty_spawn", { cwd, cols, rows }),
  ptyWrite: (id: string, data: string) => invoke<void>("pty_write", { id, data }),
  ptyResize: (id: string, cols: number, rows: number) =>
    invoke<void>("pty_resize", { id, cols, rows }),
  ptyKill: (id: string) => invoke<void>("pty_kill", { id }),
};
