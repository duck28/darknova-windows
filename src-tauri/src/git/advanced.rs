use crate::git::runner::{run_git, run_git_raw};
use crate::models::{GitFlowConfig, LfsFileEntry, LfsStatus, ProfileConfig, SubmoduleInfo, WorktreeInfo};
use std::path::Path;

// ---------------- Worktrees ----------------

pub async fn list_worktrees(repo_path: &str) -> Result<Vec<WorktreeInfo>, String> {
    let out = run_git(repo_path, &["worktree", "list", "--porcelain"], None).await?;
    let mut worktrees = Vec::new();
    let mut current: Option<WorktreeInfo> = None;

    for line in out.lines() {
        if line.trim().is_empty() {
            if let Some(wt) = current.take() {
                worktrees.push(wt);
            }
            continue;
        }
        if let Some(path) = line.strip_prefix("worktree ") {
            if let Some(wt) = current.take() {
                worktrees.push(wt);
            }
            current = Some(WorktreeInfo {
                path: path.trim().to_string(),
                head_sha: String::new(),
                branch: None,
                is_main: worktrees.is_empty(),
                is_bare: false,
                is_locked: false,
                prunable: false,
            });
        } else if let Some(ref mut wt) = current {
            if let Some(sha) = line.strip_prefix("HEAD ") {
                wt.head_sha = sha.trim().to_string();
            } else if let Some(b) = line.strip_prefix("branch ") {
                wt.branch = Some(
                    b.trim()
                        .strip_prefix("refs/heads/")
                        .unwrap_or(b.trim())
                        .to_string(),
                );
            } else if line == "bare" {
                wt.is_bare = true;
            } else if line.starts_with("locked") {
                wt.is_locked = true;
            } else if line.starts_with("prunable") {
                wt.prunable = true;
            }
        }
    }
    if let Some(wt) = current.take() {
        worktrees.push(wt);
    }

    Ok(worktrees)
}

pub async fn add_worktree(
    repo_path: &str,
    path: &str,
    branch: &str,
    create_new_branch: bool,
) -> Result<String, String> {
    let args = if create_new_branch {
        vec!["worktree", "add", "-b", branch, path]
    } else {
        vec!["worktree", "add", path, branch]
    };
    run_git(repo_path, &args, None).await
}

pub async fn remove_worktree(
    repo_path: &str,
    path: &str,
    force: bool,
) -> Result<String, String> {
    let args = if force {
        vec!["worktree", "remove", "--force", path]
    } else {
        vec!["worktree", "remove", path]
    };
    run_git(repo_path, &args, None).await
}

pub async fn prune_worktrees(repo_path: &str) -> Result<String, String> {
    run_git(repo_path, &["worktree", "prune"], None).await
}

// ---------------- Submodules ----------------

pub async fn list_submodules(repo_path: &str) -> Result<Vec<SubmoduleInfo>, String> {
    let out = run_git_raw(Some(repo_path), &["submodule", "status"], None, None).await?;
    if out.exit_code != 0 {
        return Ok(Vec::new());
    }

    let mut subs = Vec::new();
    for line in out.stdout.lines() {
        if line.len() < 42 {
            continue;
        }
        let prefix = line.chars().next().unwrap_or(' ');
        let rest = &line[1..];
        let parts: Vec<&str> = rest.split_whitespace().collect();
        if parts.len() >= 2 {
            let sha = parts[0].to_string();
            let path = parts[1].to_string();
            let describe = parts.get(2..).map(|s| s.join(" ")).unwrap_or_default();
            let status = match prefix {
                '-' => "uninitialized",
                '+' => "modified",
                'U' => "conflict",
                _ => "clean",
            }
            .to_string();
            let name = Path::new(&path)
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_else(|| path.clone());
            subs.push(SubmoduleInfo {
                name,
                path,
                sha,
                status,
                describe,
            });
        }
    }
    Ok(subs)
}

pub async fn update_submodules(repo_path: &str) -> Result<String, String> {
    run_git(
        repo_path,
        &["submodule", "update", "--init", "--recursive"],
        None,
    )
    .await
}

pub async fn add_submodule(repo_path: &str, url: &str, path: &str) -> Result<String, String> {
    run_git(repo_path, &["submodule", "add", url, path], None).await
}

// ---------------- Git LFS ----------------

pub async fn get_lfs_status(repo_path: &str) -> Result<LfsStatus, String> {
    let ver_out = run_git_raw(Some(repo_path), &["lfs", "version"], None, None).await;
    let (installed, version) = match ver_out {
        Ok(o) if o.exit_code == 0 => (true, o.stdout.trim().to_string()),
        _ => (false, String::new()),
    };

    let mut tracked_patterns = Vec::new();
    let gitattrs = Path::new(repo_path).join(".gitattributes");
    if let Ok(content) = std::fs::read_to_string(&gitattrs) {
        for line in content.lines() {
            if line.contains("filter=lfs") {
                if let Some(pat) = line.split_whitespace().next() {
                    tracked_patterns.push(pat.to_string());
                }
            }
        }
    }

    let mut files = Vec::new();
    if installed {
        if let Ok(out) = run_git_raw(Some(repo_path), &["lfs", "ls-files", "-l"], None, None).await {
            if out.exit_code == 0 {
                for line in out.stdout.lines() {
                    let parts: Vec<&str> = line.splitn(3, ' ').collect();
                    if parts.len() >= 3 {
                        files.push(LfsFileEntry {
                            oid: parts[0].to_string(),
                            downloaded: parts[1] == "*",
                            path: parts[2].to_string(),
                        });
                    }
                }
            }
        }
    }

    Ok(LfsStatus {
        installed,
        version,
        tracked_patterns,
        files,
    })
}

pub async fn lfs_track(repo_path: &str, pattern: &str) -> Result<String, String> {
    run_git(repo_path, &["lfs", "track", pattern], None).await
}

pub async fn lfs_untrack(repo_path: &str, pattern: &str) -> Result<String, String> {
    run_git(repo_path, &["lfs", "untrack", pattern], None).await
}

pub async fn lfs_pull(repo_path: &str) -> Result<String, String> {
    run_git(repo_path, &["lfs", "pull"], None).await
}

pub async fn lfs_push(repo_path: &str) -> Result<String, String> {
    run_git(repo_path, &["lfs", "push", "--all", "origin"], None).await
}

pub async fn lfs_prune(repo_path: &str) -> Result<String, String> {
    run_git(repo_path, &["lfs", "prune"], None).await
}

// ---------------- GitFlow ----------------

async fn read_git_config(repo_path: &str, key: &str) -> Option<String> {
    run_git_raw(Some(repo_path), &["config", "--get", key], None, None)
        .await
        .ok()
        .filter(|o| o.exit_code == 0)
        .map(|o| o.stdout.trim().to_string())
        .filter(|s| !s.is_empty())
}

pub async fn get_gitflow_config(repo_path: &str) -> Result<GitFlowConfig, String> {
    let master = read_git_config(repo_path, "gitflow.branch.master").await;
    let develop = read_git_config(repo_path, "gitflow.branch.develop").await;
    let initialized = master.is_some() && develop.is_some();

    Ok(GitFlowConfig {
        initialized,
        master_branch: master.unwrap_or_else(|| "main".to_string()),
        develop_branch: develop.unwrap_or_else(|| "develop".to_string()),
        feature_prefix: read_git_config(repo_path, "gitflow.prefix.feature")
            .await
            .unwrap_or_else(|| "feature/".to_string()),
        release_prefix: read_git_config(repo_path, "gitflow.prefix.release")
            .await
            .unwrap_or_else(|| "release/".to_string()),
        hotfix_prefix: read_git_config(repo_path, "gitflow.prefix.hotfix")
            .await
            .unwrap_or_else(|| "hotfix/".to_string()),
        version_tag_prefix: read_git_config(repo_path, "gitflow.prefix.versiontag")
            .await
            .unwrap_or_default(),
    })
}

pub async fn init_gitflow(
    repo_path: &str,
    cfg: &GitFlowConfig,
    profile: Option<&ProfileConfig>,
) -> Result<GitFlowConfig, String> {
    run_git(repo_path, &["config", "gitflow.branch.master", &cfg.master_branch], None).await?;
    run_git(repo_path, &["config", "gitflow.branch.develop", &cfg.develop_branch], None).await?;
    run_git(repo_path, &["config", "gitflow.prefix.feature", &cfg.feature_prefix], None).await?;
    run_git(repo_path, &["config", "gitflow.prefix.release", &cfg.release_prefix], None).await?;
    run_git(repo_path, &["config", "gitflow.prefix.hotfix", &cfg.hotfix_prefix], None).await?;
    run_git(
        repo_path,
        &["config", "gitflow.prefix.versiontag", &cfg.version_tag_prefix],
        None,
    )
    .await?;

    // Ensure develop branch exists if repository already has commits
    let develop_exists = run_git_raw(
        Some(repo_path),
        &[
            "show-ref",
            "--verify",
            "--quiet",
            &format!("refs/heads/{}", cfg.develop_branch),
        ],
        None,
        None,
    )
    .await
    .map(|o| o.exit_code == 0)
    .unwrap_or(false);

    if !develop_exists {
        let base_exists = run_git_raw(
            Some(repo_path),
            &[
                "show-ref",
                "--verify",
                "--quiet",
                &format!("refs/heads/{}", cfg.master_branch),
            ],
            None,
            None,
        )
        .await
        .map(|o| o.exit_code == 0)
        .unwrap_or(false);

        if base_exists {
            run_git(
                repo_path,
                &["branch", &cfg.develop_branch, &cfg.master_branch],
                profile,
            )
            .await?;
        }
    }

    get_gitflow_config(repo_path).await
}

pub async fn gitflow_start(
    repo_path: &str,
    kind: &str, // "feature" | "release" | "hotfix"
    name: &str,
) -> Result<String, String> {
    let cfg = get_gitflow_config(repo_path).await?;
    if !cfg.initialized {
        return Err("GitFlow is not initialized in this repository".to_string());
    }
    let (prefix, base) = match kind {
        "feature" => (&cfg.feature_prefix, &cfg.develop_branch),
        "release" => (&cfg.release_prefix, &cfg.develop_branch),
        "hotfix" => (&cfg.hotfix_prefix, &cfg.master_branch),
        _ => return Err(format!("Unsupported GitFlow branch kind: {}", kind)),
    };
    let clean_name = name.trim().trim_start_matches(prefix);
    let full_branch = format!("{}{}", prefix, clean_name);
    run_git(repo_path, &["checkout", "-b", &full_branch, base], None).await?;
    Ok(full_branch)
}

pub async fn gitflow_finish(
    repo_path: &str,
    kind: &str,
    name: &str,
    profile: Option<&ProfileConfig>,
) -> Result<String, String> {
    let cfg = get_gitflow_config(repo_path).await?;
    if !cfg.initialized {
        return Err("GitFlow is not initialized in this repository".to_string());
    }
    let prefix = match kind {
        "feature" => &cfg.feature_prefix,
        "release" => &cfg.release_prefix,
        "hotfix" => &cfg.hotfix_prefix,
        _ => return Err(format!("Unsupported GitFlow branch kind: {}", kind)),
    };
    let clean_name = name.trim().trim_start_matches(prefix);
    let full_branch = format!("{}{}", prefix, clean_name);

    match kind {
        "feature" => {
            run_git(repo_path, &["checkout", &cfg.develop_branch], None).await?;
            run_git(
                repo_path,
                &["merge", "--no-ff", &full_branch],
                profile,
            )
            .await?;
            run_git(repo_path, &["branch", "-d", &full_branch], None).await?;
        }
        "release" | "hotfix" => {
            run_git(repo_path, &["checkout", &cfg.master_branch], None).await?;
            run_git(
                repo_path,
                &["merge", "--no-ff", &full_branch],
                profile,
            )
            .await?;
            let tag_name = format!("{}{}", cfg.version_tag_prefix, clean_name);
            run_git(
                repo_path,
                &["tag", "-a", &tag_name, "-m", &format!("{} {}", kind, clean_name)],
                profile,
            )
            .await?;
            run_git(repo_path, &["checkout", &cfg.develop_branch], None).await?;
            run_git(
                repo_path,
                &["merge", "--no-ff", &full_branch],
                profile,
            )
            .await?;
            run_git(repo_path, &["branch", "-d", &full_branch], None).await?;
        }
        _ => {}
    }

    Ok(format!("Finished {} {}", kind, clean_name))
}
