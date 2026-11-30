use crate::git::runner::{run_git, run_git_raw};
use crate::models::{BlameLine, CommitFileChange, CommitInfo, RefLabel};
use std::collections::HashMap;

const REC_SEP: char = '\x1e';
const FLD_SEP: char = '\x1f';

fn parse_ref_token(raw: &str, head_branch: Option<&str>) -> Option<RefLabel> {
    let token = raw.trim();
    if token.is_empty() {
        return None;
    }

    if let Some(rest) = token.strip_prefix("HEAD -> ") {
        let clean = rest.strip_prefix("refs/heads/").unwrap_or(rest);
        return Some(RefLabel {
            name: clean.to_string(),
            full_name: format!("refs/heads/{}", clean),
            kind: "local".to_string(),
            is_head: true,
            remote: None,
        });
    }

    if token == "HEAD" {
        return Some(RefLabel {
            name: "HEAD".to_string(),
            full_name: "HEAD".to_string(),
            kind: "head".to_string(),
            is_head: true,
            remote: None,
        });
    }

    if let Some(tag) = token.strip_prefix("tag: ") {
        let clean = tag.strip_prefix("refs/tags/").unwrap_or(tag);
        return Some(RefLabel {
            name: clean.to_string(),
            full_name: format!("refs/tags/{}", clean),
            kind: "tag".to_string(),
            is_head: false,
            remote: None,
        });
    }

    if let Some(clean) = token.strip_prefix("refs/heads/") {
        return Some(RefLabel {
            name: clean.to_string(),
            full_name: token.to_string(),
            kind: "local".to_string(),
            is_head: head_branch.map(|h| h == clean).unwrap_or(false),
            remote: None,
        });
    }

    if let Some(clean) = token.strip_prefix("refs/remotes/") {
        if clean.ends_with("/HEAD") {
            return None;
        }
        let remote = clean.split('/').next().map(|s| s.to_string());
        return Some(RefLabel {
            name: clean.to_string(),
            full_name: token.to_string(),
            kind: "remote".to_string(),
            is_head: false,
            remote,
        });
    }

    if let Some(clean) = token.strip_prefix("refs/tags/") {
        return Some(RefLabel {
            name: clean.to_string(),
            full_name: token.to_string(),
            kind: "tag".to_string(),
            is_head: false,
            remote: None,
        });
    }

    if token == "refs/stash" {
        return None;
    }

    None
}

pub fn parse_decorations(raw: &str, head_branch: Option<&str>) -> Vec<RefLabel> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Vec::new();
    }
    trimmed
        .split(',')
        .filter_map(|part| parse_ref_token(part, head_branch))
        .collect()
}

pub fn parse_git_log_records(raw: &str, head_branch: Option<&str>) -> Vec<CommitInfo> {
    let mut commits = Vec::new();
    for rec in raw.split(REC_SEP) {
        let trimmed = rec.trim_matches(|c| c == '\n' || c == '\r');
        if trimmed.is_empty() {
            continue;
        }
        let fields: Vec<&str> = trimmed.split(FLD_SEP).collect();
        if fields.len() < 11 {
            continue;
        }
        let sha = fields[0].trim().to_string();
        if sha.is_empty() {
            continue;
        }
        let short_sha = sha.chars().take(7).collect::<String>();
        let parents = fields[1]
            .split_whitespace()
            .filter(|s| !s.is_empty())
            .map(|s| s.to_string())
            .collect();
        let author_name = fields[2].to_string();
        let author_email = fields[3].to_string();
        let author_timestamp = fields[4].trim().parse::<i64>().unwrap_or(0);
        let committer_name = fields[5].to_string();
        let committer_email = fields[6].to_string();
        let committer_timestamp = fields[7].trim().parse::<i64>().unwrap_or(0);
        let refs = parse_decorations(fields[8], head_branch);
        let gpg_status = fields[9].trim().to_string();
        let gpg_signer = fields[10].trim().to_string();
        let subject = fields.get(11).unwrap_or(&"").to_string();
        let body = fields.get(12).unwrap_or(&"").trim().to_string();

        commits.push(CommitInfo {
            sha,
            short_sha,
            parents,
            author_name,
            author_email,
            author_timestamp,
            committer_name,
            committer_email,
            committer_timestamp,
            subject,
            body,
            refs,
            gpg_status,
            gpg_signer,
            is_stash: false,
            stash_index: None,
        });
    }
    commits
}

pub async fn get_commit_graph(
    repo_path: &str,
    limit: usize,
    skip: usize,
    search: Option<&str>,
    branch_filter: Option<&str>,
) -> Result<Vec<CommitInfo>, String> {
    let head_out = run_git_raw(Some(repo_path), &["symbolic-ref", "--short", "HEAD"], None, None).await;
    let head_branch = head_out
        .ok()
        .filter(|o| o.exit_code == 0)
        .map(|o| o.stdout.trim().to_string());

    let fmt = "%x1e%H%x1f%P%x1f%an%x1f%ae%x1f%at%x1f%cn%x1f%ce%x1f%ct%x1f%D%x1f%G?%x1f%GS%x1f%s%x1f%b";
    let format_arg = format!("--format={}", fmt);
    let max_count_arg = format!("--max-count={}", limit);
    let skip_arg = format!("--skip={}", skip);

    let mut args: Vec<String> = vec![
        "log".to_string(),
        "--topo-order".to_string(),
        "--date-order".to_string(),
        "--decorate=full".to_string(),
        format_arg,
        max_count_arg,
        skip_arg,
    ];

    if let Some(bf) = branch_filter {
        if !bf.trim().is_empty() {
            args.push(bf.trim().to_string());
        } else {
            args.push("--all".to_string());
        }
    } else {
        args.push("--all".to_string());
    }

    if let Some(q) = search {
        let qt = q.trim();
        if !qt.is_empty() {
            args.push("--regexp-ignore-case".to_string());
            args.push(format!("--grep={}", qt));
        }
    }

    let arg_refs: Vec<&str> = args.iter().map(|s| s.as_str()).collect();
    let out = run_git_raw(Some(repo_path), &arg_refs, None, None).await?;
    if out.exit_code != 0 {
        // Empty repo with no commits yet is valid
        if out.stderr.contains("does not have any commits yet")
            || out.stderr.contains("bad default revision 'HEAD'")
        {
            return Ok(Vec::new());
        }
        return Err(out.stderr.trim().to_string());
    }

    let mut commits = parse_git_log_records(&out.stdout, head_branch.as_deref());

    // Mark stashes if skip == 0 and no search filter
    if skip == 0 && search.map(|s| s.trim().is_empty()).unwrap_or(true) {
        let stash_out = run_git_raw(
            Some(repo_path),
            &["stash", "list", "--format=%H%x1f%gd%x1f%gs%x1f%at%x1f%P"],
            None,
            None,
        )
        .await;
        if let Ok(so) = stash_out {
            if so.exit_code == 0 {
                let mut stash_map: HashMap<String, (usize, String, String, i64, Vec<String>)> =
                    HashMap::new();
                for (idx, line) in so.stdout.lines().enumerate() {
                    let parts: Vec<&str> = line.split('\x1f').collect();
                    if parts.len() >= 5 {
                        let sha = parts[0].trim().to_string();
                        let gd = parts[1].trim().to_string();
                        let gs = parts[2].trim().to_string();
                        let ts = parts[3].trim().parse::<i64>().unwrap_or(0);
                        let parents: Vec<String> = parts[4]
                            .split_whitespace()
                            .map(|s| s.to_string())
                            .collect();
                        stash_map.insert(sha, (idx, gd, gs, ts, parents));
                    }
                }
                for c in &mut commits {
                    if let Some((idx, gd, _gs, _ts, _parents)) = stash_map.remove(&c.sha) {
                        c.is_stash = true;
                        c.stash_index = Some(idx);
                        c.refs.push(RefLabel {
                            name: gd.clone(),
                            full_name: gd,
                            kind: "stash".to_string(),
                            is_head: false,
                            remote: None,
                        });
                        // Keep only first parent so stash hangs neatly off its base commit
                        if c.parents.len() > 1 {
                            c.parents.truncate(1);
                        }
                    }
                }
            }
        }
    }

    Ok(commits)
}

pub async fn get_commit_files(
    repo_path: &str,
    sha: &str,
) -> Result<Vec<CommitFileChange>, String> {
    let status_out = run_git(
        repo_path,
        &[
            "diff-tree",
            "--no-commit-id",
            "--name-status",
            "-r",
            "-M",
            "--root",
            sha,
        ],
        None,
    )
    .await?;

    let numstat_out = run_git(
        repo_path,
        &[
            "diff-tree",
            "--no-commit-id",
            "--numstat",
            "-r",
            "-M",
            "--root",
            sha,
        ],
        None,
    )
    .await
    .unwrap_or_default();

    let mut stats: HashMap<String, (u32, u32)> = HashMap::new();
    for line in numstat_out.lines() {
        let parts: Vec<&str> = line.split('\t').collect();
        if parts.len() >= 3 {
            let add = parts[0].parse::<u32>().unwrap_or(0);
            let del = parts[1].parse::<u32>().unwrap_or(0);
            let file_path = parts.last().unwrap_or(&"").to_string();
            stats.insert(file_path, (add, del));
        }
    }

    let mut files = Vec::new();
    for line in status_out.lines() {
        let parts: Vec<&str> = line.split('\t').collect();
        if parts.is_empty() {
            continue;
        }
        let code = parts[0].trim();
        if code.is_empty() {
            continue;
        }
        let status = code.chars().next().unwrap_or('M').to_string();
        let (old_path, path) = if (status == "R" || status == "C") && parts.len() >= 3 {
            (Some(parts[1].to_string()), parts[2].to_string())
        } else if parts.len() >= 2 {
            (None, parts[1].to_string())
        } else {
            continue;
        };
        let (additions, deletions) = stats.get(&path).copied().unwrap_or((0, 0));
        files.push(CommitFileChange {
            path,
            old_path,
            status,
            additions,
            deletions,
        });
    }

    Ok(files)
}

pub async fn get_file_history(
    repo_path: &str,
    file_path: &str,
    limit: usize,
) -> Result<Vec<CommitInfo>, String> {
    let fmt = "%x1e%H%x1f%P%x1f%an%x1f%ae%x1f%at%x1f%cn%x1f%ce%x1f%ct%x1f%D%x1f%G?%x1f%GS%x1f%s%x1f%b";
    let format_arg = format!("--format={}", fmt);
    let max_count_arg = format!("--max-count={}", limit);
    let out = run_git(
        repo_path,
        &[
            "log",
            "--follow",
            "--decorate=full",
            &format_arg,
            &max_count_arg,
            "--",
            file_path,
        ],
        None,
    )
    .await?;
    Ok(parse_git_log_records(&out, None))
}

pub async fn get_file_blame(
    repo_path: &str,
    file_path: &str,
    rev: Option<&str>,
) -> Result<Vec<BlameLine>, String> {
    let mut args = vec!["blame", "--line-porcelain"];
    if let Some(r) = rev {
        if !r.trim().is_empty() {
            args.push(r.trim());
        }
    }
    args.push("--");
    args.push(file_path);

    let out = run_git(repo_path, &args, None).await?;
    let mut result = Vec::new();
    let mut current_sha = String::new();
    let mut current_line_no: u32 = 0;
    let mut current_author = String::new();
    let mut current_time: i64 = 0;
    let mut current_summary = String::new();
    let mut meta_cache: HashMap<String, (String, i64, String)> = HashMap::new();

    for line in out.lines() {
        if let Some(code_line) = line.strip_prefix('\t') {
            let short_sha = current_sha.chars().take(7).collect();
            if let Some((a, t, s)) = meta_cache.get(&current_sha) {
                if current_author.is_empty() {
                    current_author = a.clone();
                }
                if current_time == 0 {
                    current_time = *t;
                }
                if current_summary.is_empty() {
                    current_summary = s.clone();
                }
            } else if !current_sha.is_empty() {
                meta_cache.insert(
                    current_sha.clone(),
                    (
                        current_author.clone(),
                        current_time,
                        current_summary.clone(),
                    ),
                );
            }
            result.push(BlameLine {
                line_number: current_line_no,
                sha: current_sha.clone(),
                short_sha,
                author: current_author.clone(),
                timestamp: current_time,
                summary: current_summary.clone(),
                content: code_line.to_string(),
            });
            continue;
        }

        if let Some(rest) = line.strip_prefix("author ") {
            current_author = rest.to_string();
        } else if let Some(rest) = line.strip_prefix("author-time ") {
            current_time = rest.trim().parse::<i64>().unwrap_or(0);
        } else if let Some(rest) = line.strip_prefix("summary ") {
            current_summary = rest.to_string();
        } else {
            let parts: Vec<&str> = line.split_whitespace().collect();
            if parts.len() >= 3 && parts[0].len() == 40 && parts[0].chars().all(|c| c.is_ascii_hexdigit()) {
                current_sha = parts[0].to_string();
                current_line_no = parts[2].parse::<u32>().unwrap_or(0);
                if let Some((a, t, s)) = meta_cache.get(&current_sha) {
                    current_author = a.clone();
                    current_time = *t;
                    current_summary = s.clone();
                } else {
                    current_author.clear();
                    current_time = 0;
                    current_summary.clear();
                }
            }
        }
    }

    Ok(result)
}
