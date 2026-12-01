use crate::git::branches::list_remotes;
use crate::git::runner::run_git;
use crate::git::status::get_repo_status;
use crate::models::{
    ForgeAccount, ForgeIssue, ForgePullRequest, ForgeRemoteInfo, LaunchpadData,
    WorkspaceRepoSummary,
};
use std::path::Path;
use tokio::process::Command;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

pub fn parse_forge_remote(remote_name: &str, url: &str) -> Option<ForgeRemoteInfo> {
    let trimmed = url.trim().trim_end_matches(".git");
    // Handle SSH: git@github.com:owner/repo or ssh://git@host:port/owner/repo
    // Handle HTTPS: https://github.com/owner/repo
    let (host, path_part) = if let Some(after_at) = trimmed.strip_prefix("git@") {
        let mut split = after_at.splitn(2, ':');
        let h = split.next()?.to_string();
        let p = split.next()?.to_string();
        (h, p)
    } else if let Some(idx) = trimmed.find("://") {
        let rest = &trimmed[idx + 3..];
        let rest = rest.split('@').last().unwrap_or(rest);
        let mut split = rest.splitn(2, '/');
        let h_with_port = split.next()?;
        let h = h_with_port.split(':').next()?.to_string();
        let p = split.next()?.to_string();
        (h, p)
    } else {
        return None;
    };

    let segs: Vec<&str> = path_part.trim_start_matches('/').split('/').collect();
    if segs.len() < 2 {
        return None;
    }
    let owner = segs[..segs.len() - 1].join("/");
    let repo = segs[segs.len() - 1].to_string();

    let host_lower = host.to_lowercase();
    let provider = if host_lower.contains("github") {
        "github"
    } else if host_lower.contains("gitlab") {
        "gitlab"
    } else {
        "gitea"
    }
    .to_string();

    Some(ForgeRemoteInfo {
        provider,
        host,
        owner,
        repo,
        remote_name: remote_name.to_string(),
    })
}

pub async fn detect_repo_forge(repo_path: &str) -> Option<ForgeRemoteInfo> {
    let remotes = list_remotes(repo_path).await.ok()?;
    let preferred = remotes
        .iter()
        .find(|r| r.name == "origin")
        .or_else(|| remotes.first())?;
    parse_forge_remote(&preferred.name, &preferred.fetch_url)
}

pub async fn detect_gh_cli_token() -> Result<String, String> {
    let mut cmd = Command::new("gh");
    cmd.args(["auth", "token"]);
    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let out = cmd
        .output()
        .await
        .map_err(|e| format!("Failed to invoke gh CLI: {}", e))?;

    if out.status.success() {
        let tok = String::from_utf8_lossy(&out.stdout).trim().to_string();
        if tok.is_empty() {
            Err("gh CLI returned an empty token".to_string())
        } else {
            Ok(tok)
        }
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

fn find_account_for_forge<'a>(
    forge: &ForgeRemoteInfo,
    accounts: &'a [ForgeAccount],
) -> Option<&'a ForgeAccount> {
    accounts
        .iter()
        .find(|a| {
            a.provider == forge.provider
                && (a.host.is_empty()
                    || a.host.eq_ignore_ascii_case(&forge.host)
                    || forge.host.to_lowercase().contains(&a.host.to_lowercase()))
        })
        .or_else(|| accounts.iter().find(|a| a.provider == forge.provider))
}

pub async fn list_pull_requests(
    repo_path: &str,
    accounts: &[ForgeAccount],
) -> Result<Vec<ForgePullRequest>, String> {
    let forge = detect_repo_forge(repo_path)
        .await
        .ok_or_else(|| "No supported GitHub/GitLab/Gitea remote found".to_string())?;
    let account = find_account_for_forge(&forge, accounts);
    let token = account.map(|a| a.token.as_str()).unwrap_or("");
    let repo_name = Path::new(repo_path)
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| forge.repo.clone());

    let client = reqwest::Client::new();
    match forge.provider.as_str() {
        "github" => {
            let api_base = if forge.host.eq_ignore_ascii_case("github.com") {
                "https://api.github.com".to_string()
            } else {
                format!("https://{}/api/v3", forge.host)
            };
            let url = format!(
                "{}/repos/{}/{}/pulls?state=open&per_page=30",
                api_base, forge.owner, forge.repo
            );
            let mut req = client
                .get(&url)
                .header("User-Agent", crate::USER_AGENT)
                .header("Accept", "application/vnd.github+json");
            if !token.is_empty() {
                req = req.bearer_auth(token);
            }
            let resp = req.send().await.map_err(|e| e.to_string())?;
            if !resp.status().is_success() {
                return Err(format!("GitHub PRs API {}", resp.status()));
            }
            let arr: Vec<serde_json::Value> = resp.json().await.map_err(|e| e.to_string())?;
            Ok(arr
                .into_iter()
                .map(|v| ForgePullRequest {
                    id: v["id"].as_u64().unwrap_or(0),
                    number: v["number"].as_u64().unwrap_or(0),
                    title: v["title"].as_str().unwrap_or("").to_string(),
                    state: v["state"].as_str().unwrap_or("open").to_string(),
                    author: v["user"]["login"].as_str().unwrap_or("").to_string(),
                    source_branch: v["head"]["ref"].as_str().unwrap_or("").to_string(),
                    target_branch: v["base"]["ref"].as_str().unwrap_or("").to_string(),
                    url: v["html_url"].as_str().unwrap_or("").to_string(),
                    is_draft: v["draft"].as_bool().unwrap_or(false),
                    updated_at: v["updated_at"].as_str().unwrap_or("").to_string(),
                    repo_name: repo_name.clone(),
                    repo_path: repo_path.to_string(),
                    provider: "github".to_string(),
                })
                .collect())
        }
        "gitlab" => {
            let project = format!("{}/{}", forge.owner, forge.repo)
                .replace('/', "%2F");
            let url = format!(
                "https://{}/api/v4/projects/{}/merge_requests?state=opened&per_page=30",
                forge.host, project
            );
            let mut req = client.get(&url).header("User-Agent", crate::USER_AGENT);
            if !token.is_empty() {
                req = req.header("PRIVATE-TOKEN", token);
            }
            let resp = req.send().await.map_err(|e| e.to_string())?;
            if !resp.status().is_success() {
                return Err(format!("GitLab MRs API {}", resp.status()));
            }
            let arr: Vec<serde_json::Value> = resp.json().await.map_err(|e| e.to_string())?;
            Ok(arr
                .into_iter()
                .map(|v| ForgePullRequest {
                    id: v["id"].as_u64().unwrap_or(0),
                    number: v["iid"].as_u64().unwrap_or(0),
                    title: v["title"].as_str().unwrap_or("").to_string(),
                    state: v["state"].as_str().unwrap_or("opened").to_string(),
                    author: v["author"]["username"].as_str().unwrap_or("").to_string(),
                    source_branch: v["source_branch"].as_str().unwrap_or("").to_string(),
                    target_branch: v["target_branch"].as_str().unwrap_or("").to_string(),
                    url: v["web_url"].as_str().unwrap_or("").to_string(),
                    is_draft: v["draft"].as_bool().unwrap_or(false),
                    updated_at: v["updated_at"].as_str().unwrap_or("").to_string(),
                    repo_name: repo_name.clone(),
                    repo_path: repo_path.to_string(),
                    provider: "gitlab".to_string(),
                })
                .collect())
        }
        _ => {
            // Gitea / Forgejo
            let host = account
                .map(|a| a.host.trim_start_matches("https://").trim_start_matches("http://"))
                .filter(|h| !h.is_empty())
                .unwrap_or(&forge.host);
            let url = format!(
                "https://{}/api/v1/repos/{}/{}/pulls?state=open&limit=30",
                host, forge.owner, forge.repo
            );
            let mut req = client.get(&url).header("User-Agent", crate::USER_AGENT);
            if !token.is_empty() {
                req = req.header("Authorization", format!("token {}", token));
            }
            let resp = req.send().await.map_err(|e| e.to_string())?;
            if !resp.status().is_success() {
                return Err(format!("Gitea PRs API {}", resp.status()));
            }
            let arr: Vec<serde_json::Value> = resp.json().await.map_err(|e| e.to_string())?;
            Ok(arr
                .into_iter()
                .map(|v| ForgePullRequest {
                    id: v["id"].as_u64().unwrap_or(0),
                    number: v["number"].as_u64().unwrap_or(0),
                    title: v["title"].as_str().unwrap_or("").to_string(),
                    state: v["state"].as_str().unwrap_or("open").to_string(),
                    author: v["user"]["login"].as_str().unwrap_or("").to_string(),
                    source_branch: v["head"]["ref"].as_str().unwrap_or("").to_string(),
                    target_branch: v["base"]["ref"].as_str().unwrap_or("").to_string(),
                    url: v["html_url"].as_str().unwrap_or("").to_string(),
                    is_draft: false,
                    updated_at: v["updated_at"].as_str().unwrap_or("").to_string(),
                    repo_name: repo_name.clone(),
                    repo_path: repo_path.to_string(),
                    provider: "gitea".to_string(),
                })
                .collect())
        }
    }
}

pub async fn list_issues(
    repo_path: &str,
    accounts: &[ForgeAccount],
) -> Result<Vec<ForgeIssue>, String> {
    let forge = detect_repo_forge(repo_path)
        .await
        .ok_or_else(|| "No supported GitHub/GitLab/Gitea remote found".to_string())?;
    let account = find_account_for_forge(&forge, accounts);
    let token = account.map(|a| a.token.as_str()).unwrap_or("");
    let repo_name = Path::new(repo_path)
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| forge.repo.clone());

    let client = reqwest::Client::new();
    match forge.provider.as_str() {
        "github" => {
            let api_base = if forge.host.eq_ignore_ascii_case("github.com") {
                "https://api.github.com".to_string()
            } else {
                format!("https://{}/api/v3", forge.host)
            };
            let url = format!(
                "{}/repos/{}/{}/issues?state=open&per_page=30",
                api_base, forge.owner, forge.repo
            );
            let mut req = client
                .get(&url)
                .header("User-Agent", crate::USER_AGENT)
                .header("Accept", "application/vnd.github+json");
            if !token.is_empty() {
                req = req.bearer_auth(token);
            }
            let resp = req.send().await.map_err(|e| e.to_string())?;
            if !resp.status().is_success() {
                return Err(format!("GitHub Issues API {}", resp.status()));
            }
            let arr: Vec<serde_json::Value> = resp.json().await.map_err(|e| e.to_string())?;
            Ok(arr
                .into_iter()
                .filter(|v| v.get("pull_request").is_none())
                .map(|v| {
                    let labels = v["labels"]
                        .as_array()
                        .map(|ls| {
                            ls.iter()
                                .filter_map(|l| l["name"].as_str().map(|s| s.to_string()))
                                .collect()
                        })
                        .unwrap_or_default();
                    ForgeIssue {
                        id: v["id"].as_u64().unwrap_or(0),
                        number: v["number"].as_u64().unwrap_or(0),
                        title: v["title"].as_str().unwrap_or("").to_string(),
                        state: v["state"].as_str().unwrap_or("open").to_string(),
                        author: v["user"]["login"].as_str().unwrap_or("").to_string(),
                        labels,
                        url: v["html_url"].as_str().unwrap_or("").to_string(),
                        updated_at: v["updated_at"].as_str().unwrap_or("").to_string(),
                        repo_name: repo_name.clone(),
                        repo_path: repo_path.to_string(),
                        provider: "github".to_string(),
                    }
                })
                .collect())
        }
        "gitlab" => {
            let project = format!("{}/{}", forge.owner, forge.repo).replace('/', "%2F");
            let url = format!(
                "https://{}/api/v4/projects/{}/issues?state=opened&per_page=30",
                forge.host, project
            );
            let mut req = client.get(&url).header("User-Agent", crate::USER_AGENT);
            if !token.is_empty() {
                req = req.header("PRIVATE-TOKEN", token);
            }
            let resp = req.send().await.map_err(|e| e.to_string())?;
            if !resp.status().is_success() {
                return Err(format!("GitLab Issues API {}", resp.status()));
            }
            let arr: Vec<serde_json::Value> = resp.json().await.map_err(|e| e.to_string())?;
            Ok(arr
                .into_iter()
                .map(|v| {
                    let labels = v["labels"]
                        .as_array()
                        .map(|ls| {
                            ls.iter()
                                .filter_map(|l| l.as_str().map(|s| s.to_string()))
                                .collect()
                        })
                        .unwrap_or_default();
                    ForgeIssue {
                        id: v["id"].as_u64().unwrap_or(0),
                        number: v["iid"].as_u64().unwrap_or(0),
                        title: v["title"].as_str().unwrap_or("").to_string(),
                        state: v["state"].as_str().unwrap_or("opened").to_string(),
                        author: v["author"]["username"].as_str().unwrap_or("").to_string(),
                        labels,
                        url: v["web_url"].as_str().unwrap_or("").to_string(),
                        updated_at: v["updated_at"].as_str().unwrap_or("").to_string(),
                        repo_name: repo_name.clone(),
                        repo_path: repo_path.to_string(),
                        provider: "gitlab".to_string(),
                    }
                })
                .collect())
        }
        _ => {
            let host = account
                .map(|a| a.host.trim_start_matches("https://").trim_start_matches("http://"))
                .filter(|h| !h.is_empty())
                .unwrap_or(&forge.host);
            let url = format!(
                "https://{}/api/v1/repos/{}/{}/issues?state=open&type=issues&limit=30",
                host, forge.owner, forge.repo
            );
            let mut req = client.get(&url).header("User-Agent", crate::USER_AGENT);
            if !token.is_empty() {
                req = req.header("Authorization", format!("token {}", token));
            }
            let resp = req.send().await.map_err(|e| e.to_string())?;
            if !resp.status().is_success() {
                return Err(format!("Gitea Issues API {}", resp.status()));
            }
            let arr: Vec<serde_json::Value> = resp.json().await.map_err(|e| e.to_string())?;
            Ok(arr
                .into_iter()
                .map(|v| {
                    let labels = v["labels"]
                        .as_array()
                        .map(|ls| {
                            ls.iter()
                                .filter_map(|l| l["name"].as_str().map(|s| s.to_string()))
                                .collect()
                        })
                        .unwrap_or_default();
                    ForgeIssue {
                        id: v["id"].as_u64().unwrap_or(0),
                        number: v["number"].as_u64().unwrap_or(0),
                        title: v["title"].as_str().unwrap_or("").to_string(),
                        state: v["state"].as_str().unwrap_or("open").to_string(),
                        author: v["user"]["login"].as_str().unwrap_or("").to_string(),
                        labels,
                        url: v["html_url"].as_str().unwrap_or("").to_string(),
                        updated_at: v["updated_at"].as_str().unwrap_or("").to_string(),
                        repo_name: repo_name.clone(),
                        repo_path: repo_path.to_string(),
                        provider: "gitea".to_string(),
                    }
                })
                .collect())
        }
    }
}

pub async fn create_pull_request(
    repo_path: &str,
    accounts: &[ForgeAccount],
    title: &str,
    body: &str,
    head: &str,
    base: &str,
    draft: bool,
) -> Result<ForgePullRequest, String> {
    let forge = detect_repo_forge(repo_path)
        .await
        .ok_or_else(|| "No supported remote found".to_string())?;
    let account = find_account_for_forge(&forge, accounts)
        .ok_or_else(|| format!("No {} account configured in Settings", forge.provider))?;
    let repo_name = Path::new(repo_path)
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| forge.repo.clone());

    let client = reqwest::Client::new();
    match forge.provider.as_str() {
        "github" => {
            let api_base = if forge.host.eq_ignore_ascii_case("github.com") {
                "https://api.github.com".to_string()
            } else {
                format!("https://{}/api/v3", forge.host)
            };
            let url = format!("{}/repos/{}/{}/pulls", api_base, forge.owner, forge.repo);
            let resp = client
                .post(&url)
                .header("User-Agent", crate::USER_AGENT)
                .header("Accept", "application/vnd.github+json")
                .bearer_auth(&account.token)
                .json(&serde_json::json!({
                    "title": title,
                    "body": body,
                    "head": head,
                    "base": base,
                    "draft": draft
                }))
                .send()
                .await
                .map_err(|e| e.to_string())?;
            if !resp.status().is_success() {
                let err_txt = resp.text().await.unwrap_or_default();
                return Err(format!("Failed creating PR: {}", err_txt));
            }
            let v: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
            Ok(ForgePullRequest {
                id: v["id"].as_u64().unwrap_or(0),
                number: v["number"].as_u64().unwrap_or(0),
                title: v["title"].as_str().unwrap_or("").to_string(),
                state: v["state"].as_str().unwrap_or("open").to_string(),
                author: v["user"]["login"].as_str().unwrap_or("").to_string(),
                source_branch: v["head"]["ref"].as_str().unwrap_or(head).to_string(),
                target_branch: v["base"]["ref"].as_str().unwrap_or(base).to_string(),
                url: v["html_url"].as_str().unwrap_or("").to_string(),
                is_draft: v["draft"].as_bool().unwrap_or(draft),
                updated_at: v["updated_at"].as_str().unwrap_or("").to_string(),
                repo_name,
                repo_path: repo_path.to_string(),
                provider: "github".to_string(),
            })
        }
        "gitlab" => {
            let project = format!("{}/{}", forge.owner, forge.repo).replace('/', "%2F");
            let url = format!("https://{}/api/v4/projects/{}/merge_requests", forge.host, project);
            let resp = client
                .post(&url)
                .header("User-Agent", crate::USER_AGENT)
                .header("PRIVATE-TOKEN", &account.token)
                .json(&serde_json::json!({
                    "title": title,
                    "description": body,
                    "source_branch": head,
                    "target_branch": base
                }))
                .send()
                .await
                .map_err(|e| e.to_string())?;
            if !resp.status().is_success() {
                let err_txt = resp.text().await.unwrap_or_default();
                return Err(format!("Failed creating MR: {}", err_txt));
            }
            let v: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
            Ok(ForgePullRequest {
                id: v["id"].as_u64().unwrap_or(0),
                number: v["iid"].as_u64().unwrap_or(0),
                title: v["title"].as_str().unwrap_or("").to_string(),
                state: v["state"].as_str().unwrap_or("opened").to_string(),
                author: v["author"]["username"].as_str().unwrap_or("").to_string(),
                source_branch: head.to_string(),
                target_branch: base.to_string(),
                url: v["web_url"].as_str().unwrap_or("").to_string(),
                is_draft: draft,
                updated_at: v["updated_at"].as_str().unwrap_or("").to_string(),
                repo_name,
                repo_path: repo_path.to_string(),
                provider: "gitlab".to_string(),
            })
        }
        _ => {
            let host = if !account.host.is_empty() {
                account.host.trim_start_matches("https://").trim_start_matches("http://")
            } else {
                &forge.host
            };
            let url = format!("https://{}/api/v1/repos/{}/{}/pulls", host, forge.owner, forge.repo);
            let resp = client
                .post(&url)
                .header("User-Agent", crate::USER_AGENT)
                .header("Authorization", format!("token {}", account.token))
                .json(&serde_json::json!({
                    "title": title,
                    "body": body,
                    "head": head,
                    "base": base
                }))
                .send()
                .await
                .map_err(|e| e.to_string())?;
            if !resp.status().is_success() {
                let err_txt = resp.text().await.unwrap_or_default();
                return Err(format!("Failed creating PR: {}", err_txt));
            }
            let v: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
            Ok(ForgePullRequest {
                id: v["id"].as_u64().unwrap_or(0),
                number: v["number"].as_u64().unwrap_or(0),
                title: v["title"].as_str().unwrap_or("").to_string(),
                state: v["state"].as_str().unwrap_or("open").to_string(),
                author: v["user"]["login"].as_str().unwrap_or("").to_string(),
                source_branch: head.to_string(),
                target_branch: base.to_string(),
                url: v["html_url"].as_str().unwrap_or("").to_string(),
                is_draft: false,
                updated_at: v["updated_at"].as_str().unwrap_or("").to_string(),
                repo_name,
                repo_path: repo_path.to_string(),
                provider: "gitea".to_string(),
            })
        }
    }
}

pub async fn checkout_pull_request(
    repo_path: &str,
    pr_number: u64,
    source_branch: &str,
) -> Result<String, String> {
    let local_name = if source_branch.trim().is_empty() {
        format!("pr-{}", pr_number)
    } else {
        source_branch.trim().to_string()
    };
    let fetch_spec = format!("pull/{}/head:{}", pr_number, local_name);
    if run_git(repo_path, &["fetch", "origin", &fetch_spec], None)
        .await
        .is_ok()
    {
        return run_git(repo_path, &["checkout", &local_name], None).await;
    }
    // Fallback for GitLab/Gitea or branch-based PRs
    run_git(repo_path, &["fetch", "origin"], None).await?;
    run_git(
        repo_path,
        &["checkout", "-B", &local_name, &format!("origin/{}", local_name)],
        None,
    )
    .await
}

pub async fn summarize_repo_for_workspace(repo_path: &str) -> WorkspaceRepoSummary {
    let name = Path::new(repo_path)
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| repo_path.to_string());

    if !Path::new(repo_path).exists() {
        return WorkspaceRepoSummary {
            path: repo_path.to_string(),
            name,
            branch: None,
            dirty_count: 0,
            ahead: 0,
            behind: 0,
            stash_count: 0,
            is_valid: false,
        };
    }

    match get_repo_status(repo_path).await {
        Ok(st) => {
            let dirty = st.staged.len() + st.unstaged.len() + st.untracked.len() + st.conflicted.len();
            let stash_count = crate::git::branches::list_stashes(repo_path)
                .await
                .map(|s| s.len())
                .unwrap_or(0);
            WorkspaceRepoSummary {
                path: repo_path.to_string(),
                name,
                branch: st.head_branch,
                dirty_count: dirty,
                ahead: st.ahead,
                behind: st.behind,
                stash_count,
                is_valid: true,
            }
        }
        Err(_) => WorkspaceRepoSummary {
            path: repo_path.to_string(),
            name,
            branch: None,
            dirty_count: 0,
            ahead: 0,
            behind: 0,
            stash_count: 0,
            is_valid: false,
        },
    }
}

pub async fn get_launchpad_summary(
    repo_paths: &[String],
    accounts: &[ForgeAccount],
) -> LaunchpadData {
    let mut pull_requests = Vec::new();
    let mut issues = Vec::new();
    let mut wip_repos = Vec::new();
    let mut errors = Vec::new();

    for path in repo_paths {
        let summary = summarize_repo_for_workspace(path).await;
        if summary.is_valid {
            if summary.dirty_count > 0 || summary.ahead > 0 || summary.behind > 0 {
                wip_repos.push(summary);
            }
            match list_pull_requests(path, accounts).await {
                Ok(mut prs) => pull_requests.append(&mut prs),
                Err(e) => errors.push(format!("{}: {}", path, e)),
            }
            if let Ok(mut iss) = list_issues(path, accounts).await {
                issues.append(&mut iss);
            }
        }
    }

    LaunchpadData {
        pull_requests,
        issues,
        wip_repos,
        errors,
    }
}
