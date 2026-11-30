use crate::git::runner::{run_git, run_git_raw};
use crate::models::UndoStateInfo;
use std::collections::HashMap;
use std::sync::Mutex;

#[derive(Debug, Clone)]
pub struct UndoSnapshot {
    pub label: String,
    pub pre_ref: Option<String>, // branch name if on branch, else None
    pub pre_sha: String,
    pub post_ref: Option<String>,
    pub post_sha: String,
}

#[derive(Default)]
struct RepoUndoStacks {
    undo: Vec<UndoSnapshot>,
    redo: Vec<UndoSnapshot>,
}

pub struct UndoManager {
    repos: Mutex<HashMap<String, RepoUndoStacks>>,
}

impl UndoManager {
    pub fn new() -> Self {
        Self {
            repos: Mutex::new(HashMap::new()),
        }
    }

    pub async fn capture_head(repo_path: &str) -> Option<(Option<String>, String)> {
        let sha_out = run_git_raw(Some(repo_path), &["rev-parse", "HEAD"], None, None).await.ok()?;
        if sha_out.exit_code != 0 {
            return None;
        }
        let sha = sha_out.stdout.trim().to_string();
        let branch = run_git_raw(
            Some(repo_path),
            &["symbolic-ref", "--short", "HEAD"],
            None,
            None,
        )
        .await
        .ok()
        .filter(|o| o.exit_code == 0)
        .map(|o| o.stdout.trim().to_string());
        Some((branch, sha))
    }

    pub fn record(&self, repo_path: &str, snapshot: UndoSnapshot) {
        if snapshot.pre_sha == snapshot.post_sha && snapshot.pre_ref == snapshot.post_ref {
            return;
        }
        let mut guard = self.repos.lock().unwrap();
        let stacks = guard.entry(repo_path.to_string()).or_default();
        stacks.undo.push(snapshot);
        if stacks.undo.len() > 30 {
            stacks.undo.remove(0);
        }
        stacks.redo.clear();
    }

    pub fn info(&self, repo_path: &str) -> UndoStateInfo {
        let guard = self.repos.lock().unwrap();
        if let Some(stacks) = guard.get(repo_path) {
            UndoStateInfo {
                can_undo: !stacks.undo.is_empty(),
                can_redo: !stacks.redo.is_empty(),
                undo_label: stacks.undo.last().map(|s| s.label.clone()),
                redo_label: stacks.redo.last().map(|s| s.label.clone()),
            }
        } else {
            UndoStateInfo {
                can_undo: false,
                can_redo: false,
                undo_label: None,
                redo_label: None,
            }
        }
    }

    pub async fn undo(&self, repo_path: &str) -> Result<String, String> {
        let snap = {
            let mut guard = self.repos.lock().unwrap();
            let stacks = guard
                .get_mut(repo_path)
                .ok_or_else(|| "Nothing to undo".to_string())?;
            stacks
                .undo
                .pop()
                .ok_or_else(|| "Nothing to undo".to_string())?
        };

        if let Err(e) = restore_state(repo_path, snap.pre_ref.as_deref(), &snap.pre_sha).await {
            // Put it back if restore failed
            let mut guard = self.repos.lock().unwrap();
            if let Some(stacks) = guard.get_mut(repo_path) {
                stacks.undo.push(snap);
            }
            return Err(e);
        }

        let label = snap.label.clone();
        let mut guard = self.repos.lock().unwrap();
        if let Some(stacks) = guard.get_mut(repo_path) {
            stacks.redo.push(snap);
        }
        Ok(format!("Undid: {}", label))
    }

    pub async fn redo(&self, repo_path: &str) -> Result<String, String> {
        let snap = {
            let mut guard = self.repos.lock().unwrap();
            let stacks = guard
                .get_mut(repo_path)
                .ok_or_else(|| "Nothing to redo".to_string())?;
            stacks
                .redo
                .pop()
                .ok_or_else(|| "Nothing to redo".to_string())?
        };

        if let Err(e) = restore_state(repo_path, snap.post_ref.as_deref(), &snap.post_sha).await {
            let mut guard = self.repos.lock().unwrap();
            if let Some(stacks) = guard.get_mut(repo_path) {
                stacks.redo.push(snap);
            }
            return Err(e);
        }

        let label = snap.label.clone();
        let mut guard = self.repos.lock().unwrap();
        if let Some(stacks) = guard.get_mut(repo_path) {
            stacks.undo.push(snap);
        }
        Ok(format!("Redid: {}", label))
    }
}

async fn restore_state(
    repo_path: &str,
    target_ref: Option<&str>,
    target_sha: &str,
) -> Result<(), String> {
    if let Some(branch) = target_ref {
        // Ensure branch points to target_sha and checkout
        let current = run_git_raw(Some(repo_path), &["symbolic-ref", "--short", "HEAD"], None, None)
            .await
            .ok()
            .filter(|o| o.exit_code == 0)
            .map(|o| o.stdout.trim().to_string());

        if current.as_deref() == Some(branch) {
            run_git(repo_path, &["reset", "--mixed", target_sha], None).await?;
        } else {
            run_git(repo_path, &["branch", "-f", branch, target_sha], None).await?;
            run_git(repo_path, &["checkout", branch], None).await?;
        }
    } else {
        run_git(repo_path, &["checkout", "--detach", target_sha], None).await?;
    }
    Ok(())
}
