use crate::git::runner::{run_git, run_git_raw};
use crate::models::{ConflictBlock, ConflictFileData};
use std::path::Path;

pub fn parse_conflict_blocks(content: &str) -> Vec<ConflictBlock> {
    let lines: Vec<&str> = content.lines().collect();
    let mut blocks = Vec::new();
    let mut i = 0;

    while i < lines.len() {
        if let Some(ours_lbl) = lines[i].strip_prefix("<<<<<<< ") {
            let start_line = i;
            let ours_label = ours_lbl.trim().to_string();
            let mut ours_lines = Vec::new();
            let mut base_lines = Vec::new();
            let mut theirs_lines = Vec::new();

            enum Section {
                Ours,
                Base,
                Theirs,
            }
            let mut section = Section::Ours;
            i += 1;

            while i < lines.len() {
                let l = lines[i];
                if l.starts_with("|||||||") {
                    section = Section::Base;
                    i += 1;
                    continue;
                }
                if l.starts_with("=======") {
                    section = Section::Theirs;
                    i += 1;
                    continue;
                }
                if let Some(th_lbl) = l.strip_prefix(">>>>>>> ") {
                    let theirs_label = th_lbl.trim().to_string();
                    blocks.push(ConflictBlock {
                        index: blocks.len(),
                        start_line,
                        end_line: i,
                        ours_label,
                        theirs_label,
                        ours_lines,
                        base_lines,
                        theirs_lines,
                    });
                    break;
                }
                match section {
                    Section::Ours => ours_lines.push(l.to_string()),
                    Section::Base => base_lines.push(l.to_string()),
                    Section::Theirs => theirs_lines.push(l.to_string()),
                }
                i += 1;
            }
        }
        i += 1;
    }

    blocks
}

pub async fn get_conflict_file(
    repo_path: &str,
    file_path: &str,
) -> Result<ConflictFileData, String> {
    let full = Path::new(repo_path).join(file_path);
    let working_content = std::fs::read_to_string(&full).map_err(|e| e.to_string())?;

    let base_out = run_git_raw(
        Some(repo_path),
        &["show", &format!(":1:{}", file_path)],
        None,
        None,
    )
    .await
    .ok()
    .filter(|o| o.exit_code == 0)
    .map(|o| o.stdout)
    .unwrap_or_default();

    let ours_out = run_git_raw(
        Some(repo_path),
        &["show", &format!(":2:{}", file_path)],
        None,
        None,
    )
    .await
    .ok()
    .filter(|o| o.exit_code == 0)
    .map(|o| o.stdout)
    .unwrap_or_default();

    let theirs_out = run_git_raw(
        Some(repo_path),
        &["show", &format!(":3:{}", file_path)],
        None,
        None,
    )
    .await
    .ok()
    .filter(|o| o.exit_code == 0)
    .map(|o| o.stdout)
    .unwrap_or_default();

    let blocks = parse_conflict_blocks(&working_content);
    let ours_label = blocks
        .first()
        .map(|b| b.ours_label.clone())
        .unwrap_or_else(|| "HEAD (Current)".to_string());
    let theirs_label = blocks
        .first()
        .map(|b| b.theirs_label.clone())
        .unwrap_or_else(|| "Incoming".to_string());

    Ok(ConflictFileData {
        path: file_path.to_string(),
        working_content,
        base_content: base_out,
        ours_content: ours_out,
        theirs_content: theirs_out,
        ours_label,
        theirs_label,
        blocks,
    })
}

pub async fn resolve_conflict_file(
    repo_path: &str,
    file_path: &str,
    resolved_content: &str,
) -> Result<(), String> {
    let full = Path::new(repo_path).join(file_path);
    std::fs::write(&full, resolved_content).map_err(|e| e.to_string())?;
    run_git(repo_path, &["add", "--", file_path], None).await?;
    Ok(())
}

pub async fn abort_repo_operation(repo_path: &str, kind: &str) -> Result<String, String> {
    match kind {
        "merge" => run_git(repo_path, &["merge", "--abort"], None).await,
        "rebase" => run_git(repo_path, &["rebase", "--abort"], None).await,
        "cherry-pick" => run_git(repo_path, &["cherry-pick", "--abort"], None).await,
        "revert" => run_git(repo_path, &["revert", "--abort"], None).await,
        "bisect" => run_git(repo_path, &["bisect", "reset"], None).await,
        _ => Err("No active operation to abort".to_string()),
    }
}

pub async fn continue_repo_operation(repo_path: &str, kind: &str) -> Result<String, String> {
    let mut env = std::collections::HashMap::new();
    env.insert("GIT_EDITOR".to_string(), "true".to_string());

    let args: Vec<&str> = match kind {
        "merge" => vec!["commit", "--no-edit"],
        "rebase" => vec!["rebase", "--continue"],
        "cherry-pick" => vec!["cherry-pick", "--continue"],
        "revert" => vec!["revert", "--continue"],
        _ => return Err("No active operation to continue".to_string()),
    };

    let out = run_git_raw(Some(repo_path), &args, None, Some(&env)).await?;
    if out.exit_code == 0 {
        Ok(out.stdout)
    } else if out.stdout.contains("CONFLICT") || out.stderr.contains("CONFLICT") {
        Ok("CONFLICT: Additional conflicts remain.".to_string())
    } else {
        Err(if !out.stderr.trim().is_empty() {
            out.stderr.trim().to_string()
        } else {
            out.stdout.trim().to_string()
        })
    }
}
