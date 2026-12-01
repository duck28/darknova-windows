use crate::git::runner::{run_git, run_git_with_stdin};
use crate::models::{GistShareResult, PatchBundle};
use serde_json::json;

pub async fn create_patch(
    repo_path: &str,
    source: &str, // "unstaged" | "staged" | "all" | "commit" | "range"
    target: Option<&str>,
) -> Result<PatchBundle, String> {
    let content = match source {
        "staged" => run_git(repo_path, &["diff", "--cached", "--binary"], None).await?,
        "all" => run_git(repo_path, &["diff", "HEAD", "--binary"], None).await?,
        "commit" => {
            let sha = target.ok_or_else(|| "Commit SHA required".to_string())?;
            run_git(repo_path, &["format-patch", "-1", "--stdout", sha], None).await?
        }
        "range" => {
            let range = target.ok_or_else(|| "Commit range required".to_string())?;
            run_git(repo_path, &["diff", "--binary", range], None).await?
        }
        _ => run_git(repo_path, &["diff", "--binary"], None).await?,
    };

    let file_count = content
        .lines()
        .filter(|l| l.starts_with("diff --git "))
        .count();
    let summary = format!(
        "{} file(s) changed, {} bytes",
        file_count,
        content.len()
    );

    Ok(PatchBundle {
        content,
        file_count,
        summary,
    })
}

pub async fn apply_patch(
    repo_path: &str,
    patch_content: &str,
    three_way: bool,
) -> Result<String, String> {
    if patch_content.trim().is_empty() {
        return Err("Patch content is empty".to_string());
    }
    let mut args = vec!["apply", "--whitespace=nowarn"];
    if three_way {
        args.push("--3way");
    }
    run_git_with_stdin(repo_path, &args, patch_content, None).await?;
    Ok("Patch applied successfully".to_string())
}

pub async fn share_patch_gist(
    token: &str,
    description: &str,
    filename: &str,
    content: &str,
    public: bool,
) -> Result<GistShareResult, String> {
    if token.trim().is_empty() {
        return Err("A GitHub token is required to share a patch as a Gist".to_string());
    }
    let client = reqwest::Client::new();
    let body = json!({
        "description": if description.trim().is_empty() { "Darknova Patch" } else { description.trim() },
        "public": public,
        "files": {
            filename: {
                "content": content
            }
        }
    });

    let resp = client
        .post("https://api.github.com/gists")
        .header("User-Agent", crate::USER_AGENT)
        .header("Accept", "application/vnd.github+json")
        .bearer_auth(token.trim())
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Failed to reach GitHub Gists API: {}", e))?;

    if !resp.status().is_success() {
        let status = resp.status();
        let text = resp.text().await.unwrap_or_default();
        return Err(format!("GitHub API error {}: {}", status, text));
    }

    let val: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
    let url = val["html_url"].as_str().unwrap_or_default().to_string();
    let id = val["id"].as_str().unwrap_or_default().to_string();
    let raw_url = val["files"][filename]["raw_url"]
        .as_str()
        .unwrap_or(&url)
        .to_string();

    Ok(GistShareResult { url, raw_url, id })
}

pub async fn fetch_patch_from_url(url: &str, token: Option<&str>) -> Result<String, String> {
    let client = reqwest::Client::new();
    let trimmed = url.trim();

    // If user pasted a GitHub Gist web URL (https://gist.github.com/user/id), query Gist API to extract first file
    if trimmed.starts_with("https://gist.github.com/") && !trimmed.contains("/raw") {
        if let Some(gist_id) = trimmed.trim_end_matches('/').split('/').last() {
            let api_url = format!("https://api.github.com/gists/{}", gist_id);
            let mut req = client
                .get(&api_url)
                .header("User-Agent", crate::USER_AGENT)
                .header("Accept", "application/vnd.github+json");
            if let Some(t) = token {
                if !t.trim().is_empty() {
                    req = req.bearer_auth(t.trim());
                }
            }
            if let Ok(resp) = req.send().await {
                if resp.status().is_success() {
                    if let Ok(val) = resp.json::<serde_json::Value>().await {
                        if let Some(files) = val["files"].as_object() {
                            if let Some((_k, f)) = files.iter().next() {
                                if let Some(c) = f["content"].as_str() {
                                    return Ok(c.to_string());
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    let mut req = client.get(trimmed).header("User-Agent", crate::USER_AGENT);
    if let Some(t) = token {
        if !t.trim().is_empty() {
            req = req.bearer_auth(t.trim());
        }
    }
    let resp = req
        .send()
        .await
        .map_err(|e| format!("Failed to fetch patch URL: {}", e))?;
    if !resp.status().is_success() {
        return Err(format!("HTTP {} fetching patch", resp.status()));
    }
    resp.text().await.map_err(|e| e.to_string())
}
