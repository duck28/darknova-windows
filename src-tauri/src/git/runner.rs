use crate::models::ProfileConfig;
use std::collections::HashMap;
use std::path::Path;
use std::process::Stdio;
use tokio::io::AsyncWriteExt;
use tokio::process::Command;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Debug, Clone)]
pub struct GitOutput {
    pub stdout: String,
    pub stderr: String,
    pub exit_code: i32,
}

fn configure_git_cmd(
    cmd: &mut Command,
    repo_path: Option<&str>,
    profile: Option<&ProfileConfig>,
    extra_env: Option<&HashMap<String, String>>,
) {
    if let Some(dir) = repo_path {
        cmd.current_dir(dir);
    }
    cmd.env("GIT_TERMINAL_PROMPT", "0");
    cmd.env("LC_ALL", "C");

    if let Some(p) = profile {
        if !p.git_name.trim().is_empty() {
            cmd.env("GIT_AUTHOR_NAME", p.git_name.trim());
            cmd.env("GIT_COMMITTER_NAME", p.git_name.trim());
        }
        if !p.git_email.trim().is_empty() {
            cmd.env("GIT_AUTHOR_EMAIL", p.git_email.trim());
            cmd.env("GIT_COMMITTER_EMAIL", p.git_email.trim());
        }
        if !p.ssh_key_path.trim().is_empty() {
            let escaped = p.ssh_key_path.trim().replace('\\', "/");
            cmd.env(
                "GIT_SSH_COMMAND",
                format!("ssh -i \"{}\" -o IdentitiesOnly=yes", escaped),
            );
        }
    }

    if let Some(envs) = extra_env {
        for (k, v) in envs {
            cmd.env(k, v);
        }
    }

    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);
}

pub async fn run_git_raw(
    repo_path: Option<&str>,
    args: &[&str],
    profile: Option<&ProfileConfig>,
    extra_env: Option<&HashMap<String, String>>,
) -> Result<GitOutput, String> {
    let mut cmd = Command::new("git");
    cmd.args(args)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    configure_git_cmd(&mut cmd, repo_path, profile, extra_env);

    let out = cmd
        .output()
        .await
        .map_err(|e| format!("Failed to spawn git: {}", e))?;

    Ok(GitOutput {
        stdout: String::from_utf8_lossy(&out.stdout).to_string(),
        stderr: String::from_utf8_lossy(&out.stderr).to_string(),
        exit_code: out.status.code().unwrap_or(-1),
    })
}

pub async fn run_git(
    repo_path: &str,
    args: &[&str],
    profile: Option<&ProfileConfig>,
) -> Result<String, String> {
    let out = run_git_raw(Some(repo_path), args, profile, None).await?;
    if out.exit_code == 0 {
        Ok(out.stdout)
    } else {
        let msg = if !out.stderr.trim().is_empty() {
            out.stderr.trim().to_string()
        } else if !out.stdout.trim().is_empty() {
            out.stdout.trim().to_string()
        } else {
            format!("git exited with code {}", out.exit_code)
        };
        Err(msg)
    }
}

pub async fn run_git_with_stdin(
    repo_path: &str,
    args: &[&str],
    stdin_data: &str,
    profile: Option<&ProfileConfig>,
) -> Result<String, String> {
    let mut cmd = Command::new("git");
    cmd.args(args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    configure_git_cmd(&mut cmd, Some(repo_path), profile, None);

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Failed to spawn git: {}", e))?;

    if let Some(mut stdin) = child.stdin.take() {
        stdin
            .write_all(stdin_data.as_bytes())
            .await
            .map_err(|e| format!("Failed writing stdin to git: {}", e))?;
        drop(stdin);
    }

    let out = child
        .wait_with_output()
        .await
        .map_err(|e| format!("Failed waiting for git: {}", e))?;

    let stdout = String::from_utf8_lossy(&out.stdout).to_string();
    let stderr = String::from_utf8_lossy(&out.stderr).to_string();
    if out.status.success() {
        Ok(stdout)
    } else {
        Err(if !stderr.trim().is_empty() {
            stderr.trim().to_string()
        } else {
            stdout.trim().to_string()
        })
    }
}

pub async fn find_repo_root(path: &str) -> Result<String, String> {
    if !Path::new(path).exists() {
        return Err(format!("Path does not exist: {}", path));
    }
    let out = run_git(path, &["rev-parse", "--show-toplevel"], None).await?;
    let root = out.trim().to_string();
    if root.is_empty() {
        Err("Not a Git repository".to_string())
    } else {
        Ok(root)
    }
}

pub async fn init_repo(path: &str, initial_branch: Option<&str>) -> Result<String, String> {
    std::fs::create_dir_all(path).map_err(|e| e.to_string())?;
    let mut args = vec!["init"];
    if let Some(b) = initial_branch {
        if !b.trim().is_empty() {
            args.push("-b");
            args.push(b.trim());
        }
    }
    run_git(path, &args, None).await?;
    find_repo_root(path).await
}

pub async fn clone_repo(
    url: &str,
    destination: &str,
    profile: Option<&ProfileConfig>,
) -> Result<String, String> {
    let out = run_git_raw(None, &["clone", url, destination], profile, None).await?;
    if out.exit_code == 0 {
        find_repo_root(destination).await
    } else {
        Err(if !out.stderr.trim().is_empty() {
            out.stderr.trim().to_string()
        } else {
            format!("Clone failed with code {}", out.exit_code)
        })
    }
}
