export interface RefLabel {
  name: string;
  fullName: string;
  kind: "local" | "remote" | "head" | "tag" | "stash";
  isHead: boolean;
  remote?: string | null;
}

export interface CommitInfo {
  sha: string;
  shortSha: string;
  parents: string[];
  authorName: string;
  authorEmail: string;
  authorTimestamp: number;
  committerName: string;
  committerEmail: string;
  committerTimestamp: number;
  subject: string;
  body: string;
  refs: RefLabel[];
  gpgStatus: string;
  gpgSigner: string;
  isStash: boolean;
  stashIndex?: number | null;
}

export interface CommitFileChange {
  path: string;
  oldPath?: string | null;
  status: string;
  additions: number;
  deletions: number;
}

export interface FileStatusEntry {
  path: string;
  oldPath?: string | null;
  indexStatus: string;
  worktreeStatus: string;
  statusLabel: string;
}

export interface RepoOperationState {
  kind: "none" | "merge" | "rebase" | "cherry-pick" | "revert" | "bisect";
  ontoOrHead?: string | null;
}

export interface RepoStatus {
  repoPath: string;
  headBranch?: string | null;
  headSha?: string | null;
  detached: boolean;
  upstream?: string | null;
  ahead: number;
  behind: number;
  staged: FileStatusEntry[];
  unstaged: FileStatusEntry[];
  untracked: FileStatusEntry[];
  conflicted: FileStatusEntry[];
  operation: RepoOperationState;
}

export interface DiffLine {
  kind: "context" | "add" | "del" | "meta";
  oldLine?: number | null;
  newLine?: number | null;
  content: string;
}

export interface DiffHunk {
  index: number;
  header: string;
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: DiffLine[];
}

export interface FileDiff {
  path: string;
  oldPath?: string | null;
  isBinary: boolean;
  hunks: DiffHunk[];
}

export interface BranchInfo {
  name: string;
  fullName: string;
  isRemote: boolean;
  remoteName?: string | null;
  isHead: boolean;
  sha: string;
  upstream?: string | null;
  ahead: number;
  behind: number;
  lastCommitSubject: string;
}

export interface RemoteInfo {
  name: string;
  fetchUrl: string;
  pushUrl: string;
}

export interface TagInfo {
  name: string;
  sha: string;
  message: string;
  tagger: string;
  dateTimestamp: number;
}

export interface StashEntry {
  index: number;
  name: string;
  sha: string;
  branch: string;
  message: string;
  timestamp: number;
}

export interface WorktreeInfo {
  path: string;
  headSha: string;
  branch?: string | null;
  isMain: boolean;
  isBare: boolean;
  isLocked: boolean;
  prunable: boolean;
}

export interface SubmoduleInfo {
  name: string;
  path: string;
  sha: string;
  status: string;
  describe: string;
}

export interface LfsFileEntry {
  oid: string;
  path: string;
  downloaded: boolean;
}

export interface LfsStatus {
  installed: boolean;
  version: string;
  trackedPatterns: string[];
  files: LfsFileEntry[];
}

export interface GitFlowConfig {
  initialized: boolean;
  masterBranch: string;
  developBranch: string;
  featurePrefix: string;
  releasePrefix: string;
  hotfixPrefix: string;
  versionTagPrefix: string;
}

export interface ConflictBlock {
  index: number;
  startLine: number;
  endLine: number;
  oursLabel: string;
  theirsLabel: string;
  oursLines: string[];
  baseLines: string[];
  theirsLines: string[];
}

export interface ConflictFileData {
  path: string;
  workingContent: string;
  baseContent: string;
  oursContent: string;
  theirsContent: string;
  oursLabel: string;
  theirsLabel: string;
  blocks: ConflictBlock[];
}

export interface RebaseCommitItem {
  sha: string;
  shortSha: string;
  subject: string;
  body: string;
  authorName: string;
  authorTimestamp: number;
}

export interface RebaseStep {
  action: "pick" | "reword" | "edit" | "squash" | "fixup" | "drop";
  sha: string;
  message?: string;
}

export interface RebaseResult {
  status: "completed" | "conflicts" | "stopped";
  message: string;
}

export interface BlameLine {
  lineNumber: number;
  sha: string;
  shortSha: string;
  author: string;
  timestamp: number;
  summary: string;
  content: string;
}

export interface UndoStateInfo {
  canUndo: boolean;
  canRedo: boolean;
  undoLabel?: string | null;
  redoLabel?: string | null;
}

export interface ProfileConfig {
  id: string;
  name: string;
  avatarColor: string;
  avatarType?: "creature" | "photo" | "initials";
  avatarCreature?: string;
  avatarPhoto?: string;
  gitName: string;
  gitEmail: string;
  sshKeyPath: string;
  gpgKeyId: string;
  signCommits: boolean;
  defaultTheme: string;
}

export interface DiscoveredRepo {
  path: string;
  relativePath: string;
  name: string;
  branch?: string | null;
  dirtyCount: number;
}

export interface WorkspaceConfig {
  id: string;
  name: string;
  description: string;
  repoPaths: string[];
}

export interface WorkspaceRepoSummary {
  path: string;
  name: string;
  branch?: string | null;
  dirtyCount: number;
  ahead: number;
  behind: number;
  stashCount: number;
  isValid: boolean;
}

export interface ForgeAccount {
  id: string;
  provider: "github" | "gitlab" | "gitea";
  label: string;
  host: string;
  token: string;
  username: string;
}

export interface ForgeRemoteInfo {
  provider: "github" | "gitlab" | "gitea";
  host: string;
  owner: string;
  repo: string;
  remoteName: string;
}

export interface ForgePullRequest {
  id: number;
  number: number;
  title: string;
  state: string;
  author: string;
  sourceBranch: string;
  targetBranch: string;
  url: string;
  isDraft: boolean;
  updatedAt: string;
  repoName: string;
  repoPath: string;
  provider: string;
}

export interface ForgeIssue {
  id: number;
  number: number;
  title: string;
  state: string;
  author: string;
  labels: string[];
  url: string;
  updatedAt: string;
  repoName: string;
  repoPath: string;
  provider: string;
}

export interface LaunchpadData {
  pullRequests: ForgePullRequest[];
  issues: ForgeIssue[];
  wipRepos: WorkspaceRepoSummary[];
  errors: string[];
}

export interface AiConfig {
  provider: "ollama" | "openai" | "anthropic" | "gemini" | "custom";
  baseUrl: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
}

export interface GeneratedCommitMessage {
  title: string;
  body: string;
}

export interface PatchBundle {
  content: string;
  fileCount: number;
  summary: string;
}

export interface GistShareResult {
  url: string;
  rawUrl: string;
  id: string;
}

export type ThemeName = "dark" | "light" | "high-contrast" | "midnight";

export interface AppConfig {
  theme: ThemeName;
  recentRepos: string[];
  openTabs: string[];
  activeTab?: string | null;
  activeProfileId?: string | null;
  profiles: ProfileConfig[];
  workspaces: WorkspaceConfig[];
  forgeAccounts: ForgeAccount[];
  aiConfig: AiConfig;
  fontSize: number;
  diffMode: "unified" | "split";
  autoFetchMinutes: number;
}
