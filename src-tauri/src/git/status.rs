use crate::git::runner::run_git_raw;
use crate::models::{FileStatusEntry, RepoOperationState, RepoStatus};
use std::path::Path;

fn code_to_label(c: char) -> &'static str {
    match c {
        'M' => "modified",
        'A' => "added",
        'D' => "deleted",
        'R' => "renamed",
        'C' => "copied",
        'T' => "typechange",
        'U' => "conflicted",
        '?' => "untracked",
        _ => "modified",
    }
}

pub fn parse_porcelain_v2(
    repo_path: &str,
    raw: &str,
    operation: RepoOperationState,
) -> RepoStatus {
    let mut head_branch: Option<String> = None;
    let mut head_sha: Option<String> = None;
    let mut detached = false;
    let mut upstream: Option<String> = None;
    let mut ahead: u32 = 0;
    let mut behind: u32 = 0;
    let mut staged = Vec::new();
    let mut unstaged = Vec::new();
    let mut untracked = Vec::new();
    let mut conflicted = Vec::new();

    let records: Vec<&str> = raw.split('\0').collect();
    let mut i = 0;
    while i < records.len() {
        let rec = records[i];
        i += 1;
        if rec.is_empty() {
            continue;
        }

        if let Some(rest) = rec.strip_prefix("# branch.oid ") {
            let trimmed = rest.trim();
            if trimmed != "(initial)" {
                head_sha = Some(trimmed.to_string());
            }
        } else if let Some(rest) = rec.strip_prefix("# branch.head ") {
            let trimmed = rest.trim();
            if trimmed == "(detached)" {
                detached = true;
                head_branch = None;
            } else {
                detached = false;
                head_branch = Some(trimmed.to_string());
            }
        } else if let Some(rest) = rec.strip_prefix("# branch.upstream ") {
            upstream = Some(rest.trim().to_string());
        } else if let Some(rest) = rec.strip_prefix("# branch.ab ") {
            for part in rest.split_whitespace() {
                if let Some(a) = part.strip_prefix('+') {
                    ahead = a.parse::<u32>().unwrap_or(0);
                } else if let Some(b) = part.strip_prefix('-') {
                    behind = b.parse::<u32>().unwrap_or(0);
                }
            }
        } else if let Some(path) = rec.strip_prefix("? ") {
            untracked.push(FileStatusEntry {
                path: path.to_string(),
                old_path: None,
                index_status: "?".to_string(),
                worktree_status: "?".to_string(),
                status_label: "untracked".to_string(),
            });
        } else if rec.starts_with("1 ") {
            // 1 <XY> <sub> <mH> <mI> <mW> <hH> <hI> <path>
            let parts: Vec<&str> = rec.splitn(9, ' ').collect();
            if parts.len() == 9 {
                let xy = parts[1];
                let mut chars = xy.chars();
                let x = chars.next().unwrap_or('.');
                let y = chars.next().unwrap_or('.');
                let path = parts[8].to_string();

                if x != '.' && x != '?' {
                    staged.push(FileStatusEntry {
                        path: path.clone(),
                        old_path: None,
                        index_status: x.to_string(),
                        worktree_status: y.to_string(),
                        status_label: code_to_label(x).to_string(),
                    });
                }
                if y != '.' && y != '?' {
                    unstaged.push(FileStatusEntry {
                        path,
                        old_path: None,
                        index_status: x.to_string(),
                        worktree_status: y.to_string(),
                        status_label: code_to_label(y).to_string(),
                    });
                }
            }
        } else if rec.starts_with("2 ") {
            // 2 <XY> <sub> <mH> <mI> <mW> <hH> <hI> <X><score> <path>\0<origPath>
            let parts: Vec<&str> = rec.splitn(10, ' ').collect();
            let orig_path = if i < records.len() {
                let p = records[i].to_string();
                i += 1;
                Some(p)
            } else {
                None
            };
            if parts.len() == 10 {
                let xy = parts[1];
                let mut chars = xy.chars();
                let x = chars.next().unwrap_or('.');
                let y = chars.next().unwrap_or('.');
                let path = parts[9].to_string();

                if x != '.' {
                    staged.push(FileStatusEntry {
                        path: path.clone(),
                        old_path: orig_path.clone(),
                        index_status: x.to_string(),
                        worktree_status: y.to_string(),
                        status_label: code_to_label(x).to_string(),
                    });
                }
                if y != '.' {
                    unstaged.push(FileStatusEntry {
                        path,
                        old_path: orig_path,
                        index_status: x.to_string(),
                        worktree_status: y.to_string(),
                        status_label: code_to_label(y).to_string(),
                    });
                }
            }
        } else if rec.starts_with("u ") {
            // u <XY> <sub> <m1> <m2> <m3> <mW> <h1> <h2> <h3> <path>
            let parts: Vec<&str> = rec.splitn(11, ' ').collect();
            if parts.len() == 11 {
                let xy = parts[1];
                let mut chars = xy.chars();
                let x = chars.next().unwrap_or('U');
                let y = chars.next().unwrap_or('U');
                let path = parts[10].to_string();
                conflicted.push(FileStatusEntry {
                    path,
                    old_path: None,
                    index_status: x.to_string(),
                    worktree_status: y.to_string(),
                    status_label: "conflicted".to_string(),
                });
            }
        }
    }

    RepoStatus {
        repo_path: repo_path.to_string(),
        head_branch,
        head_sha,
        detached,
        upstream,
        ahead,
        behind,
        staged,
        unstaged,
        untracked,
        conflicted,
        operation,
    }
}

pub async fn detect_operation_state(repo_path: &str) -> RepoOperationState {
    let git_dir_out = run_git_raw(Some(repo_path), &["rev-parse", "--git-dir"], None, None).await;
    let git_dir = match git_dir_out {
        Ok(o) if o.exit_code == 0 => {
            let p = Path::new(o.stdout.trim());
            if p.is_absolute() {
                p.to_path_buf()
            } else {
                Path::new(repo_path).join(p)
            }
        }
        _ => Path::new(repo_path).join(".git"),
    };

    if git_dir.join("rebase-merge").exists() || git_dir.join("rebase-apply").exists() {
        let head_name = std::fs::read_to_string(git_dir.join("rebase-merge").join("head-name"))
            .ok()
            .map(|s| s.trim().strip_prefix("refs/heads/").unwrap_or(s.trim()).to_string());
        return RepoOperationState {
            kind: "rebase".to_string(),
            onto_or_head: head_name,
        };
    }
    if git_dir.join("MERGE_HEAD").exists() {
        let merge_head = std::fs::read_to_string(git_dir.join("MERGE_HEAD"))
            .ok()
            .map(|s| s.trim().chars().take(7).collect());
        return RepoOperationState {
            kind: "merge".to_string(),
            onto_or_head: merge_head,
        };
    }
    if git_dir.join("CHERRY_PICK_HEAD").exists() {
        let cp = std::fs::read_to_string(git_dir.join("CHERRY_PICK_HEAD"))
            .ok()
            .map(|s| s.trim().chars().take(7).collect());
        return RepoOperationState {
            kind: "cherry-pick".to_string(),
            onto_or_head: cp,
        };
    }
    if git_dir.join("REVERT_HEAD").exists() {
        let rv = std::fs::read_to_string(git_dir.join("REVERT_HEAD"))
            .ok()
            .map(|s| s.trim().chars().take(7).collect());
        return RepoOperationState {
            kind: "revert".to_string(),
            onto_or_head: rv,
        };
    }
    if git_dir.join("BISECT_LOG").exists() {
        return RepoOperationState {
            kind: "bisect".to_string(),
            onto_or_head: None,
        };
    }

    RepoOperationState {
        kind: "none".to_string(),
        onto_or_head: None,
    }
}

pub async fn get_repo_status(repo_path: &str) -> Result<RepoStatus, String> {
    let op = detect_operation_state(repo_path).await;
    let out = run_git_raw(
        Some(repo_path),
        &["status", "--porcelain=v2", "--branch", "-z", "-uall"],
        None,
        None,
    )
    .await?;

    if out.exit_code != 0 {
        return Err(out.stderr.trim().to_string());
    }

    Ok(parse_porcelain_v2(repo_path, &out.stdout, op))
}
