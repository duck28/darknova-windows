pub mod config;
pub mod git;
pub mod integrations;
pub mod models;
pub mod terminal;
pub mod watcher;

/// User-Agent sent with every outgoing HTTP request (forge APIs, gists, patch downloads).
pub const USER_AGENT: &str = concat!("darknova/", env!("CARGO_PKG_VERSION"));

use config::ConfigStore;
use git::undo::{UndoManager, UndoSnapshot};
use models::*;
use tauri::{AppHandle, State};
use terminal::TerminalManager;
use watcher::RepoWatcher;

struct AppState {
    config: ConfigStore,
    undo: UndoManager,
    terminal: TerminalManager,
    watcher: RepoWatcher,
}

#[tauri::command]
fn get_config(state: State<AppState>) -> AppConfig {
    state.config.get()
}

#[tauri::command]
fn save_config(state: State<AppState>, config: AppConfig) -> Result<AppConfig, String> {
    state.config.save(config)
}

#[tauri::command]
async fn open_repository(
    app: AppHandle,
    state: State<'_, AppState>,
    path: String,
) -> Result<String, String> {
    let root = git::runner::find_repo_root(&path).await?;
    let _ = state.config.add_recent_repo(&root);
    let _ = state.watcher.watch(app, &root);
    Ok(root)
}

#[tauri::command]
async fn watch_repository(
    app: AppHandle,
    state: State<'_, AppState>,
    repo_path: String,
) -> Result<(), String> {
    state.watcher.watch(app, &repo_path)
}

#[tauri::command]
async fn init_repository(
    state: State<'_, AppState>,
    path: String,
    initial_branch: Option<String>,
) -> Result<String, String> {
    let root = git::runner::init_repo(&path, initial_branch.as_deref()).await?;
    let _ = state.config.add_recent_repo(&root);
    Ok(root)
}

#[tauri::command]
async fn clone_repository(
    state: State<'_, AppState>,
    url: String,
    destination: String,
) -> Result<String, String> {
    let profile = state.config.active_profile();
    let root = git::runner::clone_repo(&url, &destination, profile.as_ref()).await?;
    let _ = state.config.add_recent_repo(&root);
    Ok(root)
}

#[tauri::command]
async fn get_commit_graph(
    repo_path: String,
    limit: Option<usize>,
    skip: Option<usize>,
    search: Option<String>,
    branch_filter: Option<String>,
) -> Result<Vec<CommitInfo>, String> {
    git::log::get_commit_graph(
        &repo_path,
        limit.unwrap_or(300),
        skip.unwrap_or(0),
        search.as_deref(),
        branch_filter.as_deref(),
    )
    .await
}

#[tauri::command]
async fn get_commit_files(
    repo_path: String,
    sha: String,
) -> Result<Vec<CommitFileChange>, String> {
    git::log::get_commit_files(&repo_path, &sha).await
}

#[tauri::command]
async fn get_file_history(
    repo_path: String,
    file_path: String,
    limit: Option<usize>,
) -> Result<Vec<CommitInfo>, String> {
    git::log::get_file_history(&repo_path, &file_path, limit.unwrap_or(100)).await
}

#[tauri::command]
async fn get_file_blame(
    repo_path: String,
    file_path: String,
    rev: Option<String>,
) -> Result<Vec<BlameLine>, String> {
    git::log::get_file_blame(&repo_path, &file_path, rev.as_deref()).await
}

#[tauri::command]
async fn get_repo_status(repo_path: String) -> Result<RepoStatus, String> {
    git::status::get_repo_status(&repo_path).await
}

#[tauri::command]
async fn get_file_diff(
    repo_path: String,
    file_path: String,
    mode: String,
    sha: Option<String>,
) -> Result<FileDiff, String> {
    git::diff::get_file_diff(&repo_path, &file_path, &mode, sha.as_deref()).await
}

#[tauri::command]
async fn stage_files(repo_path: String, paths: Vec<String>) -> Result<(), String> {
    git::diff::stage_files(&repo_path, &paths).await
}

#[tauri::command]
async fn unstage_files(repo_path: String, paths: Vec<String>) -> Result<(), String> {
    git::diff::unstage_files(&repo_path, &paths).await
}

#[tauri::command]
async fn discard_files(repo_path: String, paths: Vec<String>) -> Result<(), String> {
    git::diff::discard_files(&repo_path, &paths).await
}

#[tauri::command]
async fn apply_hunk_action(
    repo_path: String,
    file_path: String,
    hunk_index: usize,
    action: String,
    line_indices: Option<Vec<usize>>,
) -> Result<(), String> {
    git::diff::apply_hunk_action(&repo_path, &file_path, hunk_index, &action, line_indices).await
}

#[tauri::command]
async fn list_branches(repo_path: String) -> Result<Vec<BranchInfo>, String> {
    git::branches::list_branches(&repo_path).await
}

#[tauri::command]
async fn checkout_target(
    state: State<'_, AppState>,
    repo_path: String,
    target: String,
) -> Result<String, String> {
    let pre = UndoManager::capture_head(&repo_path).await;
    let res = git::branches::checkout_target(&repo_path, &target).await?;
    if let (Some((pre_ref, pre_sha)), Some((post_ref, post_sha))) =
        (pre, UndoManager::capture_head(&repo_path).await)
    {
        state.undo.record(
            &repo_path,
            UndoSnapshot {
                label: format!("Checkout {}", target),
                pre_ref,
                pre_sha,
                post_ref,
                post_sha,
            },
        );
    }
    Ok(res)
}

#[tauri::command]
async fn create_branch(
    repo_path: String,
    name: String,
    start_point: Option<String>,
    checkout: bool,
) -> Result<String, String> {
    git::branches::create_branch(&repo_path, &name, start_point.as_deref(), checkout).await
}

#[tauri::command]
async fn delete_branch(repo_path: String, name: String, force: bool) -> Result<String, String> {
    git::branches::delete_branch(&repo_path, &name, force).await
}

#[tauri::command]
async fn rename_branch(
    repo_path: String,
    old_name: String,
    new_name: String,
) -> Result<String, String> {
    git::branches::rename_branch(&repo_path, &old_name, &new_name).await
}

#[tauri::command]
async fn commit_changes(
    state: State<'_, AppState>,
    repo_path: String,
    summary: String,
    description: String,
    amend: bool,
    sign: bool,
) -> Result<String, String> {
    let pre = UndoManager::capture_head(&repo_path).await;
    let profile = state.config.active_profile();
    let res = git::branches::commit_changes(
        &repo_path,
        &summary,
        &description,
        amend,
        sign,
        profile.as_ref(),
    )
    .await?;
    if let (Some((pre_ref, pre_sha)), Some((post_ref, post_sha))) =
        (pre, UndoManager::capture_head(&repo_path).await)
    {
        state.undo.record(
            &repo_path,
            UndoSnapshot {
                label: format!("Commit \"{}\"", summary),
                pre_ref,
                pre_sha,
                post_ref,
                post_sha,
            },
        );
    }
    Ok(res)
}

#[tauri::command]
async fn merge_branch(
    state: State<'_, AppState>,
    repo_path: String,
    source: String,
    mode: String,
) -> Result<String, String> {
    let pre = UndoManager::capture_head(&repo_path).await;
    let profile = state.config.active_profile();
    let res = git::branches::merge_branch(&repo_path, &source, &mode, profile.as_ref()).await?;
    if let (Some((pre_ref, pre_sha)), Some((post_ref, post_sha))) =
        (pre, UndoManager::capture_head(&repo_path).await)
    {
        state.undo.record(
            &repo_path,
            UndoSnapshot {
                label: format!("Merge {}", source),
                pre_ref,
                pre_sha,
                post_ref,
                post_sha,
            },
        );
    }
    Ok(res)
}

#[tauri::command]
async fn rebase_branch(
    state: State<'_, AppState>,
    repo_path: String,
    onto: String,
) -> Result<String, String> {
    let pre = UndoManager::capture_head(&repo_path).await;
    let profile = state.config.active_profile();
    let res = git::branches::rebase_branch(&repo_path, &onto, profile.as_ref()).await?;
    if let (Some((pre_ref, pre_sha)), Some((post_ref, post_sha))) =
        (pre, UndoManager::capture_head(&repo_path).await)
    {
        state.undo.record(
            &repo_path,
            UndoSnapshot {
                label: format!("Rebase onto {}", onto),
                pre_ref,
                pre_sha,
                post_ref,
                post_sha,
            },
        );
    }
    Ok(res)
}

#[tauri::command]
async fn cherry_pick_commit(
    state: State<'_, AppState>,
    repo_path: String,
    sha: String,
) -> Result<String, String> {
    let pre = UndoManager::capture_head(&repo_path).await;
    let profile = state.config.active_profile();
    let res = git::branches::cherry_pick_commit(&repo_path, &sha, profile.as_ref()).await?;
    if let (Some((pre_ref, pre_sha)), Some((post_ref, post_sha))) =
        (pre, UndoManager::capture_head(&repo_path).await)
    {
        state.undo.record(
            &repo_path,
            UndoSnapshot {
                label: format!("Cherry-pick {}", &sha.chars().take(7).collect::<String>()),
                pre_ref,
                pre_sha,
                post_ref,
                post_sha,
            },
        );
    }
    Ok(res)
}

#[tauri::command]
async fn revert_commit(
    state: State<'_, AppState>,
    repo_path: String,
    sha: String,
) -> Result<String, String> {
    let pre = UndoManager::capture_head(&repo_path).await;
    let profile = state.config.active_profile();
    let res = git::branches::revert_commit(&repo_path, &sha, profile.as_ref()).await?;
    if let (Some((pre_ref, pre_sha)), Some((post_ref, post_sha))) =
        (pre, UndoManager::capture_head(&repo_path).await)
    {
        state.undo.record(
            &repo_path,
            UndoSnapshot {
                label: format!("Revert {}", &sha.chars().take(7).collect::<String>()),
                pre_ref,
                pre_sha,
                post_ref,
                post_sha,
            },
        );
    }
    Ok(res)
}

#[tauri::command]
async fn reset_to_commit(
    state: State<'_, AppState>,
    repo_path: String,
    sha: String,
    mode: String,
) -> Result<String, String> {
    let pre = UndoManager::capture_head(&repo_path).await;
    let res = git::branches::reset_to_commit(&repo_path, &sha, &mode).await?;
    if let (Some((pre_ref, pre_sha)), Some((post_ref, post_sha))) =
        (pre, UndoManager::capture_head(&repo_path).await)
    {
        state.undo.record(
            &repo_path,
            UndoSnapshot {
                label: format!("Reset ({}) to {}", mode, &sha.chars().take(7).collect::<String>()),
                pre_ref,
                pre_sha,
                post_ref,
                post_sha,
            },
        );
    }
    Ok(res)
}

#[tauri::command]
async fn fetch_all(state: State<'_, AppState>, repo_path: String) -> Result<String, String> {
    let profile = state.config.active_profile();
    git::branches::fetch_all(&repo_path, profile.as_ref()).await
}

#[tauri::command]
async fn pull_repo(
    state: State<'_, AppState>,
    repo_path: String,
    mode: String,
) -> Result<String, String> {
    let pre = UndoManager::capture_head(&repo_path).await;
    let profile = state.config.active_profile();
    let res = git::branches::pull_repo(&repo_path, &mode, profile.as_ref()).await?;
    if let (Some((pre_ref, pre_sha)), Some((post_ref, post_sha))) =
        (pre, UndoManager::capture_head(&repo_path).await)
    {
        state.undo.record(
            &repo_path,
            UndoSnapshot {
                label: "Pull".to_string(),
                pre_ref,
                pre_sha,
                post_ref,
                post_sha,
            },
        );
    }
    Ok(res)
}

#[tauri::command]
async fn push_repo(
    state: State<'_, AppState>,
    repo_path: String,
    force_with_lease: bool,
    include_tags: bool,
) -> Result<String, String> {
    let profile = state.config.active_profile();
    git::branches::push_repo(&repo_path, force_with_lease, include_tags, profile.as_ref()).await
}

#[tauri::command]
async fn list_remotes(repo_path: String) -> Result<Vec<RemoteInfo>, String> {
    git::branches::list_remotes(&repo_path).await
}

#[tauri::command]
async fn add_remote(repo_path: String, name: String, url: String) -> Result<String, String> {
    git::branches::add_remote(&repo_path, &name, &url).await
}

#[tauri::command]
async fn remove_remote(repo_path: String, name: String) -> Result<String, String> {
    git::branches::remove_remote(&repo_path, &name).await
}

#[tauri::command]
async fn list_tags(repo_path: String) -> Result<Vec<TagInfo>, String> {
    git::branches::list_tags(&repo_path).await
}

#[tauri::command]
async fn create_tag(
    state: State<'_, AppState>,
    repo_path: String,
    name: String,
    target: Option<String>,
    message: Option<String>,
) -> Result<String, String> {
    let profile = state.config.active_profile();
    git::branches::create_tag(
        &repo_path,
        &name,
        target.as_deref(),
        message.as_deref(),
        profile.as_ref(),
    )
    .await
}

#[tauri::command]
async fn delete_tag(repo_path: String, name: String) -> Result<String, String> {
    git::branches::delete_tag(&repo_path, &name).await
}

#[tauri::command]
async fn push_tag(
    state: State<'_, AppState>,
    repo_path: String,
    remote: String,
    name: String,
) -> Result<String, String> {
    let profile = state.config.active_profile();
    git::branches::push_tag(&repo_path, &remote, &name, profile.as_ref()).await
}

#[tauri::command]
async fn list_stashes(repo_path: String) -> Result<Vec<StashEntry>, String> {
    git::branches::list_stashes(&repo_path).await
}

#[tauri::command]
async fn create_stash(
    state: State<'_, AppState>,
    repo_path: String,
    message: Option<String>,
    include_untracked: bool,
) -> Result<String, String> {
    let profile = state.config.active_profile();
    git::branches::create_stash(
        &repo_path,
        message.as_deref(),
        include_untracked,
        profile.as_ref(),
    )
    .await
}

#[tauri::command]
async fn apply_stash(repo_path: String, index: usize) -> Result<String, String> {
    git::branches::apply_stash(&repo_path, index).await
}

#[tauri::command]
async fn pop_stash(repo_path: String, index: usize) -> Result<String, String> {
    git::branches::pop_stash(&repo_path, index).await
}

#[tauri::command]
async fn drop_stash(repo_path: String, index: usize) -> Result<String, String> {
    git::branches::drop_stash(&repo_path, index).await
}

#[tauri::command]
fn get_undo_state(state: State<AppState>, repo_path: String) -> UndoStateInfo {
    state.undo.info(&repo_path)
}

#[tauri::command]
async fn undo_last_action(state: State<'_, AppState>, repo_path: String) -> Result<String, String> {
    state.undo.undo(&repo_path).await
}

#[tauri::command]
async fn redo_last_action(state: State<'_, AppState>, repo_path: String) -> Result<String, String> {
    state.undo.redo(&repo_path).await
}

#[tauri::command]
async fn get_conflict_file(
    repo_path: String,
    file_path: String,
) -> Result<ConflictFileData, String> {
    git::conflicts::get_conflict_file(&repo_path, &file_path).await
}

#[tauri::command]
async fn resolve_conflict_file(
    repo_path: String,
    file_path: String,
    resolved_content: String,
) -> Result<(), String> {
    git::conflicts::resolve_conflict_file(&repo_path, &file_path, &resolved_content).await
}

#[tauri::command]
async fn abort_repo_operation(repo_path: String, kind: String) -> Result<String, String> {
    git::conflicts::abort_repo_operation(&repo_path, &kind).await
}

#[tauri::command]
async fn continue_repo_operation(repo_path: String, kind: String) -> Result<String, String> {
    git::conflicts::continue_repo_operation(&repo_path, &kind).await
}

#[tauri::command]
async fn get_interactive_rebase_commits(
    repo_path: String,
    onto_sha: String,
) -> Result<Vec<RebaseCommitItem>, String> {
    git::rebase::get_interactive_rebase_commits(&repo_path, &onto_sha).await
}

#[tauri::command]
async fn start_interactive_rebase(
    state: State<'_, AppState>,
    repo_path: String,
    onto_sha: String,
    steps: Vec<RebaseStep>,
) -> Result<RebaseResult, String> {
    let pre = UndoManager::capture_head(&repo_path).await;
    let profile = state.config.active_profile();
    let res = git::rebase::start_interactive_rebase(
        &repo_path,
        &onto_sha,
        &steps,
        profile.as_ref(),
    )
    .await?;
    if let (Some((pre_ref, pre_sha)), Some((post_ref, post_sha))) =
        (pre, UndoManager::capture_head(&repo_path).await)
    {
        state.undo.record(
            &repo_path,
            UndoSnapshot {
                label: "Interactive Rebase".to_string(),
                pre_ref,
                pre_sha,
                post_ref,
                post_sha,
            },
        );
    }
    Ok(res)
}

#[tauri::command]
async fn list_worktrees(repo_path: String) -> Result<Vec<WorktreeInfo>, String> {
    git::advanced::list_worktrees(&repo_path).await
}

#[tauri::command]
async fn add_worktree(
    repo_path: String,
    path: String,
    branch: String,
    create_new_branch: bool,
) -> Result<String, String> {
    git::advanced::add_worktree(&repo_path, &path, &branch, create_new_branch).await
}

#[tauri::command]
async fn remove_worktree(repo_path: String, path: String, force: bool) -> Result<String, String> {
    git::advanced::remove_worktree(&repo_path, &path, force).await
}

#[tauri::command]
async fn prune_worktrees(repo_path: String) -> Result<String, String> {
    git::advanced::prune_worktrees(&repo_path).await
}

#[tauri::command]
async fn list_submodules(repo_path: String) -> Result<Vec<SubmoduleInfo>, String> {
    git::advanced::list_submodules(&repo_path).await
}

#[tauri::command]
async fn update_submodules(repo_path: String) -> Result<String, String> {
    git::advanced::update_submodules(&repo_path).await
}

#[tauri::command]
async fn add_submodule(repo_path: String, url: String, path: String) -> Result<String, String> {
    git::advanced::add_submodule(&repo_path, &url, &path).await
}

#[tauri::command]
async fn get_lfs_status(repo_path: String) -> Result<LfsStatus, String> {
    git::advanced::get_lfs_status(&repo_path).await
}

#[tauri::command]
async fn lfs_track(repo_path: String, pattern: String) -> Result<String, String> {
    git::advanced::lfs_track(&repo_path, &pattern).await
}

#[tauri::command]
async fn lfs_untrack(repo_path: String, pattern: String) -> Result<String, String> {
    git::advanced::lfs_untrack(&repo_path, &pattern).await
}

#[tauri::command]
async fn lfs_pull(repo_path: String) -> Result<String, String> {
    git::advanced::lfs_pull(&repo_path).await
}

#[tauri::command]
async fn lfs_push(repo_path: String) -> Result<String, String> {
    git::advanced::lfs_push(&repo_path).await
}

#[tauri::command]
async fn lfs_prune(repo_path: String) -> Result<String, String> {
    git::advanced::lfs_prune(&repo_path).await
}

#[tauri::command]
async fn get_gitflow_config(repo_path: String) -> Result<GitFlowConfig, String> {
    git::advanced::get_gitflow_config(&repo_path).await
}

#[tauri::command]
async fn init_gitflow(
    state: State<'_, AppState>,
    repo_path: String,
    cfg: GitFlowConfig,
) -> Result<GitFlowConfig, String> {
    let profile = state.config.active_profile();
    git::advanced::init_gitflow(&repo_path, &cfg, profile.as_ref()).await
}

#[tauri::command]
async fn gitflow_start(
    repo_path: String,
    kind: String,
    name: String,
) -> Result<String, String> {
    git::advanced::gitflow_start(&repo_path, &kind, &name).await
}

#[tauri::command]
async fn gitflow_finish(
    state: State<'_, AppState>,
    repo_path: String,
    kind: String,
    name: String,
) -> Result<String, String> {
    let profile = state.config.active_profile();
    git::advanced::gitflow_finish(&repo_path, &kind, &name, profile.as_ref()).await
}

#[tauri::command]
async fn create_patch(
    repo_path: String,
    source: String,
    target: Option<String>,
) -> Result<PatchBundle, String> {
    git::patches::create_patch(&repo_path, &source, target.as_deref()).await
}

#[tauri::command]
async fn apply_patch(
    repo_path: String,
    patch_content: String,
    three_way: bool,
) -> Result<String, String> {
    git::patches::apply_patch(&repo_path, &patch_content, three_way).await
}

#[tauri::command]
async fn share_patch_gist(
    token: String,
    description: String,
    filename: String,
    content: String,
    public: bool,
) -> Result<GistShareResult, String> {
    git::patches::share_patch_gist(&token, &description, &filename, &content, public).await
}

#[tauri::command]
async fn fetch_patch_from_url(url: String, token: Option<String>) -> Result<String, String> {
    git::patches::fetch_patch_from_url(&url, token.as_deref()).await
}

#[tauri::command]
async fn save_text_file(path: String, content: String) -> Result<(), String> {
    std::fs::write(&path, content).map_err(|e| e.to_string())
}

#[tauri::command]
async fn read_text_file(path: String) -> Result<String, String> {
    std::fs::read_to_string(&path).map_err(|e| e.to_string())
}

#[tauri::command]
async fn detect_repo_forge(repo_path: String) -> Result<Option<ForgeRemoteInfo>, String> {
    Ok(integrations::forge::detect_repo_forge(&repo_path).await)
}

#[tauri::command]
async fn detect_gh_cli_token() -> Result<String, String> {
    integrations::forge::detect_gh_cli_token().await
}

#[tauri::command]
async fn list_pull_requests(
    state: State<'_, AppState>,
    repo_path: String,
) -> Result<Vec<ForgePullRequest>, String> {
    let accounts = state.config.get().forge_accounts;
    integrations::forge::list_pull_requests(&repo_path, &accounts).await
}

#[tauri::command]
async fn list_issues(
    state: State<'_, AppState>,
    repo_path: String,
) -> Result<Vec<ForgeIssue>, String> {
    let accounts = state.config.get().forge_accounts;
    integrations::forge::list_issues(&repo_path, &accounts).await
}

#[tauri::command]
async fn create_pull_request(
    state: State<'_, AppState>,
    repo_path: String,
    title: String,
    body: String,
    head: String,
    base: String,
    draft: bool,
) -> Result<ForgePullRequest, String> {
    let accounts = state.config.get().forge_accounts;
    integrations::forge::create_pull_request(
        &repo_path, &accounts, &title, &body, &head, &base, draft,
    )
    .await
}

#[tauri::command]
async fn checkout_pull_request(
    repo_path: String,
    pr_number: u64,
    source_branch: String,
) -> Result<String, String> {
    integrations::forge::checkout_pull_request(&repo_path, pr_number, &source_branch).await
}

#[tauri::command]
async fn get_workspace_summaries(
    repo_paths: Vec<String>,
) -> Result<Vec<WorkspaceRepoSummary>, String> {
    let mut out = Vec::with_capacity(repo_paths.len());
    for p in repo_paths {
        out.push(integrations::forge::summarize_repo_for_workspace(&p).await);
    }
    Ok(out)
}

#[tauri::command]
async fn discover_git_repos(
    root_path: String,
    max_depth: Option<usize>,
) -> Result<Vec<DiscoveredRepo>, String> {
    git::runner::discover_git_repos(&root_path, max_depth.unwrap_or(5)).await
}

#[tauri::command]
fn import_profile_avatar_photo(file_path: String) -> Result<String, String> {
    use base64::Engine;
    let p = std::path::Path::new(&file_path);
    if !p.exists() || !p.is_file() {
        return Err("Selected image file does not exist".to_string());
    }
    let bytes = std::fs::read(p).map_err(|e| format!("Failed to read image: {}", e))?;
    if bytes.len() > 5 * 1024 * 1024 {
        return Err("Image file exceeds 5 MB limit".to_string());
    }
    let ext = p
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();
    let mime = match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "svg" => "image/svg+xml",
        _ => return Err("Unsupported image format (use PNG, JPG, WebP, GIF, or SVG)".to_string()),
    };
    let encoded = base64::engine::general_purpose::STANDARD.encode(bytes);
    Ok(format!("data:{};base64,{}", mime, encoded))
}

#[tauri::command]
async fn get_launchpad_summary(
    state: State<'_, AppState>,
    repo_paths: Vec<String>,
) -> Result<LaunchpadData, String> {
    let accounts = state.config.get().forge_accounts;
    Ok(integrations::forge::get_launchpad_summary(&repo_paths, &accounts).await)
}

#[tauri::command]
async fn generate_commit_message(
    state: State<'_, AppState>,
    repo_path: String,
) -> Result<GeneratedCommitMessage, String> {
    let ai_cfg = state.config.get().ai_config;
    integrations::ai::generate_commit_message(&repo_path, &ai_cfg).await
}

#[tauri::command]
async fn test_ai_connection(ai_config: AiConfig) -> Result<String, String> {
    integrations::ai::test_ai_connection(&ai_config).await
}

#[tauri::command]
async fn apply_profile_to_repo(repo_path: String, profile: ProfileConfig) -> Result<(), String> {
    if !profile.git_name.trim().is_empty() {
        git::runner::run_git(&repo_path, &["config", "user.name", profile.git_name.trim()], None).await?;
    }
    if !profile.git_email.trim().is_empty() {
        git::runner::run_git(&repo_path, &["config", "user.email", profile.git_email.trim()], None).await?;
    }
    if !profile.gpg_key_id.trim().is_empty() {
        git::runner::run_git(&repo_path, &["config", "user.signingkey", profile.gpg_key_id.trim()], None).await?;
    }
    git::runner::run_git(
        &repo_path,
        &[
            "config",
            "commit.gpgsign",
            if profile.sign_commits { "true" } else { "false" },
        ],
        None,
    )
    .await?;
    Ok(())
}

#[tauri::command]
fn pty_spawn(
    app: AppHandle,
    state: State<AppState>,
    cwd: String,
    cols: u16,
    rows: u16,
) -> Result<String, String> {
    state.terminal.spawn(app, &cwd, cols, rows)
}

#[tauri::command]
fn pty_write(state: State<AppState>, id: String, data: String) -> Result<(), String> {
    state.terminal.write(&id, &data)
}

#[tauri::command]
fn pty_resize(state: State<AppState>, id: String, cols: u16, rows: u16) -> Result<(), String> {
    state.terminal.resize(&id, cols, rows)
}

#[tauri::command]
fn pty_kill(state: State<AppState>, id: String) -> Result<(), String> {
    state.terminal.kill(&id)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app_state = AppState {
        config: ConfigStore::new(),
        undo: UndoManager::new(),
        terminal: TerminalManager::new(),
        watcher: RepoWatcher::new(),
    };

    tauri::Builder::default()
        .manage(app_state)
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            get_config,
            save_config,
            open_repository,
            watch_repository,
            init_repository,
            clone_repository,
            get_commit_graph,
            get_commit_files,
            get_file_history,
            get_file_blame,
            get_repo_status,
            get_file_diff,
            stage_files,
            unstage_files,
            discard_files,
            apply_hunk_action,
            list_branches,
            checkout_target,
            create_branch,
            delete_branch,
            rename_branch,
            commit_changes,
            merge_branch,
            rebase_branch,
            cherry_pick_commit,
            revert_commit,
            reset_to_commit,
            fetch_all,
            pull_repo,
            push_repo,
            list_remotes,
            add_remote,
            remove_remote,
            list_tags,
            create_tag,
            delete_tag,
            push_tag,
            list_stashes,
            create_stash,
            apply_stash,
            pop_stash,
            drop_stash,
            get_undo_state,
            undo_last_action,
            redo_last_action,
            get_conflict_file,
            resolve_conflict_file,
            abort_repo_operation,
            continue_repo_operation,
            get_interactive_rebase_commits,
            start_interactive_rebase,
            list_worktrees,
            add_worktree,
            remove_worktree,
            prune_worktrees,
            list_submodules,
            update_submodules,
            add_submodule,
            get_lfs_status,
            lfs_track,
            lfs_untrack,
            lfs_pull,
            lfs_push,
            lfs_prune,
            get_gitflow_config,
            init_gitflow,
            gitflow_start,
            gitflow_finish,
            create_patch,
            apply_patch,
            share_patch_gist,
            fetch_patch_from_url,
            save_text_file,
            read_text_file,
            detect_repo_forge,
            detect_gh_cli_token,
            list_pull_requests,
            list_issues,
            create_pull_request,
            checkout_pull_request,
            get_workspace_summaries,
            discover_git_repos,
            import_profile_avatar_photo,
            get_launchpad_summary,
            generate_commit_message,
            test_ai_connection,
            apply_profile_to_repo,
            pty_spawn,
            pty_write,
            pty_resize,
            pty_kill,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Darknova");
}
