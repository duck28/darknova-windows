use crate::git::runner::run_git_raw;
use crate::models::{ProfileConfig, RebaseCommitItem, RebaseResult, RebaseStep};
use std::collections::HashMap;
use std::path::Path;

pub async fn get_interactive_rebase_commits(
    repo_path: &str,
    onto_sha: &str,
) -> Result<Vec<RebaseCommitItem>, String> {
    let range = format!("{}..HEAD", onto_sha);
    let fmt = "%x1e%H%x1f%h%x1f%s%x1f%b%x1f%an%x1f%at";
    let format_arg = format!("--format={}", fmt);
    let out = run_git_raw(
        Some(repo_path),
        &["rev-list", "--reverse", &format_arg, &range],
        None,
        None,
    )
    .await?;

    if out.exit_code != 0 {
        return Err(out.stderr.trim().to_string());
    }

    let mut items = Vec::new();
    for rec in out.stdout.split('\x1e') {
        let trimmed = rec.trim_matches(|c| c == '\n' || c == '\r');
        if trimmed.is_empty() {
            continue;
        }
        let parts: Vec<&str> = trimmed.split('\x1f').collect();
        if parts.len() >= 6 {
            items.push(RebaseCommitItem {
                sha: parts[0].trim().to_string(),
                short_sha: parts[1].trim().to_string(),
                subject: parts[2].to_string(),
                body: parts[3].trim().to_string(),
                author_name: parts[4].to_string(),
                author_timestamp: parts[5].trim().parse().unwrap_or(0),
            });
        }
    }
    Ok(items)
}

pub fn build_todo_and_messages(steps: &[RebaseStep]) -> (String, Vec<String>) {
    let mut todo = String::new();
    let mut messages = Vec::new();

    for step in steps {
        let action = match step.action.as_str() {
            "pick" | "reword" | "edit" | "squash" | "fixup" | "drop" => step.action.as_str(),
            _ => "pick",
        };
        todo.push_str(&format!("{} {}\n", action, step.sha));
        if action == "reword" || action == "squash" {
            if let Some(ref msg) = step.message {
                if !msg.trim().is_empty() {
                    messages.push(msg.clone());
                }
            }
        }
    }

    (todo, messages)
}

pub async fn start_interactive_rebase(
    repo_path: &str,
    onto_sha: &str,
    steps: &[RebaseStep],
    profile: Option<&ProfileConfig>,
) -> Result<RebaseResult, String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    start_interactive_rebase_with_helper(repo_path, onto_sha, steps, profile, &exe).await
}

pub async fn start_interactive_rebase_with_helper(
    repo_path: &str,
    onto_sha: &str,
    steps: &[RebaseStep],
    profile: Option<&ProfileConfig>,
    helper_exe: &Path,
) -> Result<RebaseResult, String> {
    let temp_dir = std::env::temp_dir().join(format!("openkraken-rebase-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&temp_dir).map_err(|e| e.to_string())?;

    let (todo_content, messages) = build_todo_and_messages(steps);
    let todo_path = temp_dir.join("todo.txt");
    std::fs::write(&todo_path, todo_content).map_err(|e| e.to_string())?;

    let msg_queue_path = temp_dir.join("messages.json");
    let queue_json = serde_json::to_string(&messages).map_err(|e| e.to_string())?;
    std::fs::write(&msg_queue_path, queue_json).map_err(|e| e.to_string())?;

    let exe_str = helper_exe
        .to_string_lossy()
        .replace('\\', "/");
    let todo_str = todo_path.to_string_lossy().replace('\\', "/");
    let msg_str = msg_queue_path.to_string_lossy().replace('\\', "/");

    let mut env = HashMap::new();
    env.insert(
        "GIT_SEQUENCE_EDITOR".to_string(),
        format!("\"{}\" --git-seq-editor \"{}\"", exe_str, todo_str),
    );
    if messages.is_empty() {
        env.insert("GIT_EDITOR".to_string(), "true".to_string());
    } else {
        env.insert(
            "GIT_EDITOR".to_string(),
            format!("\"{}\" --git-msg-editor \"{}\"", exe_str, msg_str),
        );
    }

    let out = run_git_raw(
        Some(repo_path),
        &["rebase", "-i", onto_sha],
        profile,
        Some(&env),
    )
    .await?;

    let _ = std::fs::remove_dir_all(&temp_dir);

    if out.exit_code == 0 {
        if out.stdout.contains("Stopped at") || out.stderr.contains("Stopped at") {
            return Ok(RebaseResult {
                status: "stopped".to_string(),
                message: "Rebase stopped for editing. Make changes, stage, and click Continue."
                    .to_string(),
            });
        }
        Ok(RebaseResult {
            status: "completed".to_string(),
            message: "Interactive rebase completed successfully.".to_string(),
        })
    } else if out.stdout.contains("CONFLICT") || out.stderr.contains("CONFLICT") {
        Ok(RebaseResult {
            status: "conflicts".to_string(),
            message: "Interactive rebase paused due to conflicts. Resolve conflicts and Continue."
                .to_string(),
        })
    } else if out.stderr.contains("Stopped at") || out.stdout.contains("Stopped at") {
        Ok(RebaseResult {
            status: "stopped".to_string(),
            message: "Rebase stopped for editing. Stage changes and click Continue.".to_string(),
        })
    } else {
        Err(if !out.stderr.trim().is_empty() {
            out.stderr.trim().to_string()
        } else {
            out.stdout.trim().to_string()
        })
    }
}

/// Invoked when `openkraken` is launched by Git with `--git-seq-editor` or `--git-msg-editor`.
/// Returns `Some(exit_code)` if handled as a helper, or `None` to launch the normal GUI.
pub fn maybe_handle_git_editor_cli(args: &[String]) -> Option<i32> {
    if args.len() >= 4 && args[1] == "--git-seq-editor" {
        let src = &args[2];
        let dst = &args[3];
        return match std::fs::read_to_string(src).and_then(|c| std::fs::write(dst, c)) {
            Ok(_) => Some(0),
            Err(e) => {
                eprintln!("openkraken --git-seq-editor error: {}", e);
                Some(1)
            }
        };
    }

    if args.len() >= 4 && args[1] == "--git-msg-editor" {
        let queue_path = &args[2];
        let dst = &args[3];
        if let Ok(raw) = std::fs::read_to_string(queue_path) {
            if let Ok(mut queue) = serde_json::from_str::<Vec<String>>(&raw) {
                if !queue.is_empty() {
                    let next = queue.remove(0);
                    let _ = std::fs::write(
                        queue_path,
                        serde_json::to_string(&queue).unwrap_or_else(|_| "[]".to_string()),
                    );
                    if let Err(e) = std::fs::write(dst, next) {
                        eprintln!("openkraken --git-msg-editor write error: {}", e);
                        return Some(1);
                    }
                }
            }
        }
        return Some(0);
    }

    None
}
