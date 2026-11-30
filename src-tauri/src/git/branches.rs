use crate::git::runner::{run_git, run_git_raw};
use crate::models::{BranchInfo, ProfileConfig, RemoteInfo, StashEntry, TagInfo};
use std::collections::HashMap;

pub async fn list_branches(repo_path: &str) -> Result<Vec<BranchInfo>, String> {
    let out = run_git_raw(
        Some(repo_path),
        &[
            "for-each-ref",
            "--format=%(refname:short)%1f%(refname)%1f%(HEAD)%1f%(objectname)%1f%(upstream:short)%1f%(upstream:track)%1f%(contents:subject)",
            "refs/heads",
            "refs/remotes",
        ],
        None,
        None,
    )
    .await?;

    if out.exit_code != 0 {
        return Err(out.stderr.trim().to_string());
    }

    let mut branches = Vec::new();
    for line in out.stdout.lines() {
        let parts: Vec<&str> = line.split('\x1f').collect();
        if parts.len() < 7 {
            continue;
        }
        let name = parts[0].to_string();
        let full_name = parts[1].to_string();
        if full_name.ends_with("/HEAD") {
            continue;
        }
        let is_head = parts[2].trim() == "*";
        let sha = parts[3].to_string();
        let upstream = if parts[4].trim().is_empty() {
            None
        } else {
            Some(parts[4].trim().to_string())
        };
        let track = parts[5];
        let mut ahead: u32 = 0;
        let mut behind: u32 = 0;
        if let Some(a_idx) = track.find("ahead ") {
            let rest = &track[a_idx + 6..];
            let num_str: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
            ahead = num_str.parse().unwrap_or(0);
        }
        if let Some(b_idx) = track.find("behind ") {
            let rest = &track[b_idx + 7..];
            let num_str: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
            behind = num_str.parse().unwrap_or(0);
        }
        let is_remote = full_name.starts_with("refs/remotes/");
        let remote_name = if is_remote {
            name.split('/').next().map(|s| s.to_string())
        } else {
            None
        };

        branches.push(BranchInfo {
            name,
            full_name,
            is_remote,
            remote_name,
            is_head,
            sha,
            upstream,
            ahead,
            behind,
            last_commit_subject: parts[6].to_string(),
        });
    }

    Ok(branches)
}

pub async fn checkout_target(repo_path: &str, target: &str) -> Result<String, String> {
    // If target is a remote branch like origin/foo and local foo doesn't exist, git checkout --track or smart checkout works
    if let Some(local_candidate) = target.strip_prefix("origin/") {
        let local_exists = run_git_raw(
            Some(repo_path),
            &["show-ref", "--verify", "--quiet", &format!("refs/heads/{}", local_candidate)],
            None,
            None,
        )
        .await
        .map(|o| o.exit_code == 0)
        .unwrap_or(false);
        if !local_exists {
            return run_git(repo_path, &["checkout", "--track", target], None).await;
        }
    }
    run_git(repo_path, &["checkout", target], None).await
}

pub async fn create_branch(
    repo_path: &str,
    name: &str,
    start_point: Option<&str>,
    checkout: bool,
) -> Result<String, String> {
    let mut args = if checkout {
        vec!["checkout", "-b", name]
    } else {
        vec!["branch", name]
    };
    if let Some(sp) = start_point {
        if !sp.trim().is_empty() {
            args.push(sp.trim());
        }
    }
    run_git(repo_path, &args, None).await
}

pub async fn delete_branch(repo_path: &str, name: &str, force: bool) -> Result<String, String> {
    let flag = if force { "-D" } else { "-d" };
    run_git(repo_path, &["branch", flag, name], None).await
}

pub async fn rename_branch(
    repo_path: &str,
    old_name: &str,
    new_name: &str,
) -> Result<String, String> {
    run_git(repo_path, &["branch", "-m", old_name, new_name], None).await
}

pub async fn commit_changes(
    repo_path: &str,
    summary: &str,
    description: &str,
    amend: bool,
    sign: bool,
    profile: Option<&ProfileConfig>,
) -> Result<String, String> {
    let mut msg = summary.trim().to_string();
    if !description.trim().is_empty() {
        msg.push_str("\n\n");
        msg.push_str(description.trim());
    }
    if msg.is_empty() {
        return Err("Commit message cannot be empty".to_string());
    }

    let mut args = vec!["commit", "-m", &msg];
    if amend {
        args.push("--amend");
    }
    let sign_flag;
    if sign {
        if let Some(p) = profile {
            if !p.gpg_key_id.trim().is_empty() {
                sign_flag = format!("-S{}", p.gpg_key_id.trim());
                args.push(&sign_flag);
            } else {
                args.push("-S");
            }
        } else {
            args.push("-S");
        }
    }

    run_git(repo_path, &args, profile).await
}

pub async fn merge_branch(
    repo_path: &str,
    source: &str,
    mode: &str, // "default" | "no-ff" | "squash"
    profile: Option<&ProfileConfig>,
) -> Result<String, String> {
    let mut args = vec!["merge"];
    match mode {
        "no-ff" => args.push("--no-ff"),
        "squash" => args.push("--squash"),
        _ => {}
    }
    args.push(source);
    let out = run_git_raw(Some(repo_path), &args, profile, None).await?;
    if out.exit_code == 0 {
        Ok(out.stdout)
    } else if out.stdout.contains("CONFLICT") || out.stderr.contains("CONFLICT") {
        Ok("CONFLICT: Merge produced conflicts. Resolve them in the 3-way conflict editor.".to_string())
    } else {
        Err(if !out.stderr.trim().is_empty() {
            out.stderr.trim().to_string()
        } else {
            out.stdout.trim().to_string()
        })
    }
}

pub async fn rebase_branch(
    repo_path: &str,
    onto: &str,
    profile: Option<&ProfileConfig>,
) -> Result<String, String> {
    let out = run_git_raw(Some(repo_path), &["rebase", onto], profile, None).await?;
    if out.exit_code == 0 {
        Ok(out.stdout)
    } else if out.stdout.contains("CONFLICT") || out.stderr.contains("CONFLICT") {
        Ok("CONFLICT: Rebase paused with conflicts.".to_string())
    } else {
        Err(if !out.stderr.trim().is_empty() {
            out.stderr.trim().to_string()
        } else {
            out.stdout.trim().to_string()
        })
    }
}

pub async fn cherry_pick_commit(
    repo_path: &str,
    sha: &str,
    profile: Option<&ProfileConfig>,
) -> Result<String, String> {
    let out = run_git_raw(Some(repo_path), &["cherry-pick", sha], profile, None).await?;
    if out.exit_code == 0 {
        Ok(out.stdout)
    } else if out.stdout.contains("CONFLICT") || out.stderr.contains("CONFLICT") {
        Ok("CONFLICT: Cherry-pick paused with conflicts.".to_string())
    } else {
        Err(out.stderr.trim().to_string())
    }
}

pub async fn revert_commit(
    repo_path: &str,
    sha: &str,
    profile: Option<&ProfileConfig>,
) -> Result<String, String> {
    let out = run_git_raw(
        Some(repo_path),
        &["revert", "--no-edit", sha],
        profile,
        None,
    )
    .await?;
    if out.exit_code == 0 {
        Ok(out.stdout)
    } else if out.stdout.contains("CONFLICT") || out.stderr.contains("CONFLICT") {
        Ok("CONFLICT: Revert paused with conflicts.".to_string())
    } else {
        Err(out.stderr.trim().to_string())
    }
}

pub async fn reset_to_commit(
    repo_path: &str,
    sha: &str,
    mode: &str, // "soft" | "mixed" | "hard"
) -> Result<String, String> {
    let flag = match mode {
        "soft" => "--soft",
        "hard" => "--hard",
        _ => "--mixed",
    };
    run_git(repo_path, &["reset", flag, sha], None).await
}

pub async fn fetch_all(
    repo_path: &str,
    profile: Option<&ProfileConfig>,
) -> Result<String, String> {
    run_git(repo_path, &["fetch", "--all", "--prune", "--tags"], profile).await
}

pub async fn pull_repo(
    repo_path: &str,
    mode: &str, // "default" | "ff-only" | "rebase"
    profile: Option<&ProfileConfig>,
) -> Result<String, String> {
    let mut args = vec!["pull"];
    match mode {
        "ff-only" => args.push("--ff-only"),
        "rebase" => args.push("--rebase"),
        _ => {}
    }
    let out = run_git_raw(Some(repo_path), &args, profile, None).await?;
    if out.exit_code == 0 {
        Ok(out.stdout)
    } else if out.stdout.contains("CONFLICT") || out.stderr.contains("CONFLICT") {
        Ok("CONFLICT: Pull produced conflicts.".to_string())
    } else {
        Err(if !out.stderr.trim().is_empty() {
            out.stderr.trim().to_string()
        } else {
            out.stdout.trim().to_string()
        })
    }
}

pub async fn push_repo(
    repo_path: &str,
    force_with_lease: bool,
    include_tags: bool,
    profile: Option<&ProfileConfig>,
) -> Result<String, String> {
    let branch_out = run_git_raw(
        Some(repo_path),
        &["symbolic-ref", "--short", "HEAD"],
        None,
        None,
    )
    .await?;
    let branch = branch_out.stdout.trim().to_string();

    let has_upstream = run_git_raw(
        Some(repo_path),
        &["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"],
        None,
        None,
    )
    .await
    .map(|o| o.exit_code == 0)
    .unwrap_or(false);

    let mut args = vec!["push"];
    if force_with_lease {
        args.push("--force-with-lease");
    }
    if include_tags {
        args.push("--tags");
    }
    if !has_upstream && !branch.is_empty() {
        args.push("-u");
        args.push("origin");
        args.push(&branch);
    }

    run_git(repo_path, &args, profile).await
}

pub async fn list_remotes(repo_path: &str) -> Result<Vec<RemoteInfo>, String> {
    let out = run_git(repo_path, &["remote", "-v"], None).await?;
    let mut map: HashMap<String, RemoteInfo> = HashMap::new();
    for line in out.lines() {
        let parts: Vec<&str> = line.split_whitespace().collect();
        if parts.len() >= 3 {
            let name = parts[0].to_string();
            let url = parts[1].to_string();
            let kind = parts[2];
            let entry = map.entry(name.clone()).or_insert_with(|| RemoteInfo {
                name,
                fetch_url: url.clone(),
                push_url: url.clone(),
            });
            if kind.contains("fetch") {
                entry.fetch_url = url;
            } else if kind.contains("push") {
                entry.push_url = url;
            }
        }
    }
    let mut list: Vec<RemoteInfo> = map.into_values().collect();
    list.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(list)
}

pub async fn add_remote(repo_path: &str, name: &str, url: &str) -> Result<String, String> {
    run_git(repo_path, &["remote", "add", name, url], None).await
}

pub async fn remove_remote(repo_path: &str, name: &str) -> Result<String, String> {
    run_git(repo_path, &["remote", "remove", name], None).await
}

pub async fn list_tags(repo_path: &str) -> Result<Vec<TagInfo>, String> {
    let out = run_git_raw(
        Some(repo_path),
        &[
            "for-each-ref",
            "--sort=-creatordate",
            "--format=%(refname:short)%1f%(objectname)%1f%(contents:subject)%1f%(taggername)%1f%(creatordate:unix)",
            "refs/tags",
        ],
        None,
        None,
    )
    .await?;

    if out.exit_code != 0 {
        return Err(out.stderr.trim().to_string());
    }

    let mut tags = Vec::new();
    for line in out.stdout.lines() {
        let parts: Vec<&str> = line.split('\x1f').collect();
        if parts.len() >= 5 {
            tags.push(TagInfo {
                name: parts[0].to_string(),
                sha: parts[1].to_string(),
                message: parts[2].to_string(),
                tagger: parts[3].to_string(),
                date_timestamp: parts[4].trim().parse().unwrap_or(0),
            });
        }
    }
    Ok(tags)
}

pub async fn create_tag(
    repo_path: &str,
    name: &str,
    target: Option<&str>,
    message: Option<&str>,
    profile: Option<&ProfileConfig>,
) -> Result<String, String> {
    let mut args = vec!["tag"];
    if let Some(msg) = message {
        if !msg.trim().is_empty() {
            args.push("-a");
            args.push(name);
            args.push("-m");
            args.push(msg.trim());
        } else {
            args.push(name);
        }
    } else {
        args.push(name);
    }
    if let Some(t) = target {
        if !t.trim().is_empty() {
            args.push(t.trim());
        }
    }
    run_git(repo_path, &args, profile).await
}

pub async fn delete_tag(repo_path: &str, name: &str) -> Result<String, String> {
    run_git(repo_path, &["tag", "-d", name], None).await
}

pub async fn push_tag(
    repo_path: &str,
    remote: &str,
    name: &str,
    profile: Option<&ProfileConfig>,
) -> Result<String, String> {
    run_git(repo_path, &["push", remote, &format!("refs/tags/{}", name)], profile).await
}

pub async fn list_stashes(repo_path: &str) -> Result<Vec<StashEntry>, String> {
    let out = run_git_raw(
        Some(repo_path),
        &["stash", "list", "--format=%gd%x1f%H%x1f%gs%x1f%at"],
        None,
        None,
    )
    .await?;

    if out.exit_code != 0 {
        return Ok(Vec::new());
    }

    let mut stashes = Vec::new();
    for (idx, line) in out.stdout.lines().enumerate() {
        let parts: Vec<&str> = line.split('\x1f').collect();
        if parts.len() >= 4 {
            let gs = parts[2];
            let branch = gs
                .strip_prefix("WIP on ")
                .or_else(|| gs.strip_prefix("On "))
                .and_then(|s| s.split(':').next())
                .unwrap_or("")
                .trim()
                .to_string();

            stashes.push(StashEntry {
                index: idx,
                name: parts[0].to_string(),
                sha: parts[1].to_string(),
                branch,
                message: gs.to_string(),
                timestamp: parts[3].trim().parse().unwrap_or(0),
            });
        }
    }
    Ok(stashes)
}

pub async fn create_stash(
    repo_path: &str,
    message: Option<&str>,
    include_untracked: bool,
    profile: Option<&ProfileConfig>,
) -> Result<String, String> {
    let mut args = vec!["stash", "push"];
    if include_untracked {
        args.push("-u");
    }
    if let Some(m) = message {
        if !m.trim().is_empty() {
            args.push("-m");
            args.push(m.trim());
        }
    }
    run_git(repo_path, &args, profile).await
}

pub async fn apply_stash(repo_path: &str, index: usize) -> Result<String, String> {
    let ref_name = format!("stash@{{{}}}", index);
    run_git(repo_path, &["stash", "apply", &ref_name], None).await
}

pub async fn pop_stash(repo_path: &str, index: usize) -> Result<String, String> {
    let ref_name = format!("stash@{{{}}}", index);
    run_git(repo_path, &["stash", "pop", &ref_name], None).await
}

pub async fn drop_stash(repo_path: &str, index: usize) -> Result<String, String> {
    let ref_name = format!("stash@{{{}}}", index);
    run_git(repo_path, &["stash", "drop", &ref_name], None).await
}
