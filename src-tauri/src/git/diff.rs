use crate::git::runner::{run_git, run_git_raw, run_git_with_stdin};
use crate::models::{DiffHunk, DiffLine, FileDiff};
use std::path::Path;

fn parse_hunk_header(header: &str) -> (u32, u32, u32, u32) {
    // @@ -old_start,old_lines +new_start,new_lines @@ optional context
    let mut old_start = 1;
    let mut old_lines = 0;
    let mut new_start = 1;
    let mut new_lines = 0;

    if let Some(after_at) = header.strip_prefix("@@ ") {
        if let Some(end_at) = after_at.find(" @@") {
            let range_part = &after_at[..end_at];
            let parts: Vec<&str> = range_part.split_whitespace().collect();
            if let Some(old_part) = parts.first().and_then(|s| s.strip_prefix('-')) {
                let nums: Vec<&str> = old_part.split(',').collect();
                old_start = nums.first().and_then(|n| n.parse().ok()).unwrap_or(1);
                old_lines = nums.get(1).and_then(|n| n.parse().ok()).unwrap_or(1);
            }
            if let Some(new_part) = parts.get(1).and_then(|s| s.strip_prefix('+')) {
                let nums: Vec<&str> = new_part.split(',').collect();
                new_start = nums.first().and_then(|n| n.parse().ok()).unwrap_or(1);
                new_lines = nums.get(1).and_then(|n| n.parse().ok()).unwrap_or(1);
            }
        }
    }

    (old_start, old_lines, new_start, new_lines)
}

pub fn parse_unified_diff(path: &str, raw: &str) -> FileDiff {
    let mut hunks: Vec<DiffHunk> = Vec::new();
    let mut is_binary = false;
    let mut old_path: Option<String> = None;

    let mut current_hunk: Option<DiffHunk> = None;
    let mut old_cursor: u32 = 0;
    let mut new_cursor: u32 = 0;

    for line in raw.lines() {
        if line.starts_with("Binary files ") || line == "GIT binary patch" {
            is_binary = true;
            continue;
        }
        if let Some(rest) = line.strip_prefix("rename from ") {
            old_path = Some(rest.to_string());
            continue;
        }
        if line.starts_with("@@ ") {
            if let Some(h) = current_hunk.take() {
                hunks.push(h);
            }
            let (os, ol, ns, nl) = parse_hunk_header(line);
            old_cursor = os;
            new_cursor = ns;
            current_hunk = Some(DiffHunk {
                index: hunks.len(),
                header: line.to_string(),
                old_start: os,
                old_lines: ol,
                new_start: ns,
                new_lines: nl,
                lines: Vec::new(),
            });
            continue;
        }

        if let Some(ref mut hunk) = current_hunk {
            if let Some(rest) = line.strip_prefix('+') {
                hunk.lines.push(DiffLine {
                    kind: "add".to_string(),
                    old_line: None,
                    new_line: Some(new_cursor),
                    content: rest.to_string(),
                });
                new_cursor += 1;
            } else if let Some(rest) = line.strip_prefix('-') {
                hunk.lines.push(DiffLine {
                    kind: "del".to_string(),
                    old_line: Some(old_cursor),
                    new_line: None,
                    content: rest.to_string(),
                });
                old_cursor += 1;
            } else if let Some(rest) = line.strip_prefix(' ') {
                hunk.lines.push(DiffLine {
                    kind: "context".to_string(),
                    old_line: Some(old_cursor),
                    new_line: Some(new_cursor),
                    content: rest.to_string(),
                });
                old_cursor += 1;
                new_cursor += 1;
            } else if line.starts_with('\\') {
                hunk.lines.push(DiffLine {
                    kind: "meta".to_string(),
                    old_line: None,
                    new_line: None,
                    content: line.to_string(),
                });
            }
        }
    }

    if let Some(h) = current_hunk.take() {
        hunks.push(h);
    }

    FileDiff {
        path: path.to_string(),
        old_path,
        is_binary,
        hunks,
    }
}

pub async fn get_file_diff(
    repo_path: &str,
    file_path: &str,
    mode: &str,
    sha: Option<&str>,
) -> Result<FileDiff, String> {
    if mode == "untracked" {
        let full_path = Path::new(repo_path).join(file_path);
        let bytes = std::fs::read(&full_path).map_err(|e| e.to_string())?;
        // Check binary (null byte in first 8KB)
        if bytes.iter().take(8192).any(|&b| b == 0) {
            return Ok(FileDiff {
                path: file_path.to_string(),
                old_path: None,
                is_binary: true,
                hunks: Vec::new(),
            });
        }
        let text = String::from_utf8_lossy(&bytes);
        let lines: Vec<DiffLine> = text
            .lines()
            .take(5000)
            .enumerate()
            .map(|(idx, l)| DiffLine {
                kind: "add".to_string(),
                old_line: None,
                new_line: Some((idx + 1) as u32),
                content: l.to_string(),
            })
            .collect();
        let line_count = lines.len() as u32;
        return Ok(FileDiff {
            path: file_path.to_string(),
            old_path: None,
            is_binary: false,
            hunks: if line_count > 0 {
                vec![DiffHunk {
                    index: 0,
                    header: format!("@@ -0,0 +1,{} @@ (New untracked file)", line_count),
                    old_start: 0,
                    old_lines: 0,
                    new_start: 1,
                    new_lines: line_count,
                    lines,
                }]
            } else {
                Vec::new()
            },
        });
    }

    let raw = match mode {
        "staged" => run_git(
            repo_path,
            &["diff", "--cached", "--no-color", "-U3", "--", file_path],
            None,
        )
        .await?,
        "commit" => {
            let target_sha = sha.ok_or_else(|| "Commit SHA required for commit diff".to_string())?;
            run_git(
                repo_path,
                &[
                    "show",
                    "--format=",
                    "--no-color",
                    "-U3",
                    target_sha,
                    "--",
                    file_path,
                ],
                None,
            )
            .await?
        }
        "stash" => {
            let target_sha = sha.ok_or_else(|| "Stash SHA required".to_string())?;
            run_git(
                repo_path,
                &["stash", "show", "-p", "--include-untracked", target_sha, "--", file_path],
                None,
            )
            .await?
        }
        _ => {
            let out = run_git_raw(
                Some(repo_path),
                &["diff", "--no-color", "-U3", "--", file_path],
                None,
                None,
            )
            .await?;
            if out.exit_code != 0 {
                return Err(out.stderr.trim().to_string());
            }
            if out.stdout.trim().is_empty() {
                // Maybe it is untracked
                let full_path = Path::new(repo_path).join(file_path);
                if full_path.exists() {
                    let check_untracked = run_git_raw(
                        Some(repo_path),
                        &["ls-files", "--error-unmatch", "--", file_path],
                        None,
                        None,
                    )
                    .await;
                    if let Ok(cu) = check_untracked {
                        if cu.exit_code != 0 {
                            return Box::pin(get_file_diff(repo_path, file_path, "untracked", None))
                                .await;
                        }
                    }
                }
            }
            out.stdout
        }
    };

    Ok(parse_unified_diff(file_path, &raw))
}

pub async fn stage_files(repo_path: &str, paths: &[String]) -> Result<(), String> {
    if paths.is_empty() {
        run_git(repo_path, &["add", "-A"], None).await?;
        return Ok(());
    }
    let mut args = vec!["add", "--"];
    for p in paths {
        args.push(p.as_str());
    }
    run_git(repo_path, &args, None).await?;
    Ok(())
}

pub async fn unstage_files(repo_path: &str, paths: &[String]) -> Result<(), String> {
    let has_head = run_git_raw(Some(repo_path), &["rev-parse", "--verify", "HEAD"], None, None)
        .await
        .map(|o| o.exit_code == 0)
        .unwrap_or(false);

    if paths.is_empty() {
        if has_head {
            run_git(repo_path, &["reset", "HEAD"], None).await?;
        } else {
            run_git(repo_path, &["rm", "--cached", "-r", "."], None).await?;
        }
        return Ok(());
    }

    if has_head {
        let mut args = vec!["reset", "HEAD", "--"];
        for p in paths {
            args.push(p.as_str());
        }
        run_git(repo_path, &args, None).await?;
    } else {
        let mut args = vec!["rm", "--cached", "--"];
        for p in paths {
            args.push(p.as_str());
        }
        run_git(repo_path, &args, None).await?;
    }
    Ok(())
}

pub async fn discard_files(repo_path: &str, paths: &[String]) -> Result<(), String> {
    if paths.is_empty() {
        run_git(repo_path, &["checkout", "--", "."], None).await?;
        run_git(repo_path, &["clean", "-fd"], None).await?;
        return Ok(());
    }

    for path in paths {
        let tracked = run_git_raw(
            Some(repo_path),
            &["ls-files", "--error-unmatch", "--", path],
            None,
            None,
        )
        .await
        .map(|o| o.exit_code == 0)
        .unwrap_or(false);

        if tracked {
            run_git(repo_path, &["checkout", "--", path], None).await?;
        } else {
            let full = Path::new(repo_path).join(path);
            if full.is_dir() {
                std::fs::remove_dir_all(&full).map_err(|e| e.to_string())?;
            } else if full.exists() {
                std::fs::remove_file(&full).map_err(|e| e.to_string())?;
            }
        }
    }
    Ok(())
}

fn build_hunk_patch(
    file_path: &str,
    hunk: &DiffHunk,
    selected_line_indices: Option<&[usize]>,
    reverse: bool,
) -> String {
    let mut patch = String::new();
    let norm = file_path.replace('\\', "/");
    patch.push_str(&format!("diff --git a/{} b/{}\n", norm, norm));
    patch.push_str(&format!("--- a/{}\n", norm));
    patch.push_str(&format!("+++ b/{}\n", norm));

    if let Some(selected) = selected_line_indices {
        let mut old_count = 0u32;
        let mut new_count = 0u32;
        let mut body = String::new();

        for (idx, line) in hunk.lines.iter().enumerate() {
            let is_selected = selected.contains(&idx);
            match line.kind.as_str() {
                "context" => {
                    old_count += 1;
                    new_count += 1;
                    body.push(' ');
                    body.push_str(&line.content);
                    body.push('\n');
                }
                "add" => {
                    if is_selected {
                        new_count += 1;
                        body.push('+');
                        body.push_str(&line.content);
                        body.push('\n');
                    } else if reverse {
                        // When unstaging/reverse, unselected '+' lines stay as context
                        old_count += 1;
                        new_count += 1;
                        body.push(' ');
                        body.push_str(&line.content);
                        body.push('\n');
                    }
                }
                "del" => {
                    if is_selected {
                        old_count += 1;
                        body.push('-');
                        body.push_str(&line.content);
                        body.push('\n');
                    } else if !reverse {
                        // When staging forward, unselected '-' lines remain as context
                        old_count += 1;
                        new_count += 1;
                        body.push(' ');
                        body.push_str(&line.content);
                        body.push('\n');
                    }
                }
                _ => {}
            }
        }

        patch.push_str(&format!(
            "@@ -{},{} +{},{} @@\n",
            hunk.old_start, old_count, hunk.new_start, new_count
        ));
        patch.push_str(&body);
    } else {
        patch.push_str(&hunk.header);
        patch.push('\n');
        for line in &hunk.lines {
            let prefix = match line.kind.as_str() {
                "add" => "+",
                "del" => "-",
                "meta" => "",
                _ => " ",
            };
            patch.push_str(prefix);
            patch.push_str(&line.content);
            patch.push('\n');
        }
    }

    patch
}

pub async fn apply_hunk_action(
    repo_path: &str,
    file_path: &str,
    hunk_index: usize,
    action: &str, // "stage" | "unstage" | "discard"
    line_indices: Option<Vec<usize>>,
) -> Result<(), String> {
    let diff_mode = if action == "unstage" {
        "staged"
    } else {
        "unstaged"
    };
    let diff = get_file_diff(repo_path, file_path, diff_mode, None).await?;
    let hunk = diff
        .hunks
        .get(hunk_index)
        .ok_or_else(|| format!("Hunk {} not found", hunk_index))?;

    let reverse = action == "unstage" || action == "discard";
    let patch = build_hunk_patch(
        file_path,
        hunk,
        line_indices.as_deref(),
        reverse,
    );

    let mut args = vec!["apply", "--unidiff-zero", "--whitespace=nowarn"];
    if action == "stage" {
        args.push("--cached");
    } else if action == "unstage" {
        args.push("--cached");
        args.push("--reverse");
    } else if action == "discard" {
        args.push("--reverse");
    }

    run_git_with_stdin(repo_path, &args, &patch, None).await?;
    Ok(())
}
