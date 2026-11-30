use crate::git::runner::run_git_raw;
use crate::models::{AiConfig, GeneratedCommitMessage};
use serde_json::json;

fn parse_ai_json_or_text(raw: &str) -> GeneratedCommitMessage {
    let trimmed = raw.trim();
    // Try extracting JSON object even if wrapped in markdown fences
    let json_candidate = if let (Some(start), Some(end)) = (trimmed.find('{'), trimmed.rfind('}')) {
        &trimmed[start..=end]
    } else {
        trimmed
    };

    if let Ok(val) = serde_json::from_str::<serde_json::Value>(json_candidate) {
        let title = val["title"]
            .as_str()
            .or_else(|| val["summary"].as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        let body = val["body"]
            .as_str()
            .or_else(|| val["description"].as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        if !title.is_empty() {
            return GeneratedCommitMessage { title, body };
        }
    }

    let mut lines = trimmed.lines();
    let title = lines
        .next()
        .unwrap_or("chore: update files")
        .trim_start_matches('#')
        .trim()
        .chars()
        .take(72)
        .collect();
    let body = lines.collect::<Vec<_>>().join("\n").trim().to_string();
    GeneratedCommitMessage { title, body }
}

async fn call_ai(ai: &AiConfig, prompt_text: &str) -> Result<String, String> {
    let client = reqwest::Client::new();
    let base = ai.base_url.trim_end_matches('/');

    match ai.provider.as_str() {
        "ollama" => {
            let url = format!("{}/api/chat", base);
            let resp = client
                .post(&url)
                .json(&json!({
                    "model": ai.model,
                    "stream": false,
                    "messages": [
                        { "role": "system", "content": ai.system_prompt },
                        { "role": "user", "content": prompt_text }
                    ]
                }))
                .send()
                .await
                .map_err(|e| format!("Ollama request failed: {}", e))?;

            if !resp.status().is_success() {
                let txt = resp.text().await.unwrap_or_default();
                return Err(format!("Ollama error: {}", txt));
            }
            let val: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
            Ok(val["message"]["content"]
                .as_str()
                .unwrap_or("")
                .to_string())
        }
        "anthropic" => {
            let api_base = if base.is_empty() {
                "https://api.anthropic.com"
            } else {
                base
            };
            let url = format!("{}/v1/messages", api_base);
            let resp = client
                .post(&url)
                .header("x-api-key", ai.api_key.trim())
                .header("anthropic-version", "2023-06-01")
                .json(&json!({
                    "model": ai.model,
                    "max_tokens": 512,
                    "system": ai.system_prompt,
                    "messages": [
                        { "role": "user", "content": prompt_text }
                    ]
                }))
                .send()
                .await
                .map_err(|e| format!("Anthropic request failed: {}", e))?;

            if !resp.status().is_success() {
                let txt = resp.text().await.unwrap_or_default();
                return Err(format!("Anthropic error: {}", txt));
            }
            let val: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
            Ok(val["content"][0]["text"]
                .as_str()
                .unwrap_or("")
                .to_string())
        }
        "gemini" => {
            let api_base = if base.is_empty() {
                "https://generativelanguage.googleapis.com"
            } else {
                base
            };
            let url = format!(
                "{}/v1beta/models/{}:generateContent?key={}",
                api_base,
                ai.model.trim(),
                ai.api_key.trim()
            );
            let resp = client
                .post(&url)
                .json(&json!({
                    "systemInstruction": {
                        "parts": [{ "text": ai.system_prompt }]
                    },
                    "contents": [{
                        "parts": [{ "text": prompt_text }]
                    }]
                }))
                .send()
                .await
                .map_err(|e| format!("Gemini request failed: {}", e))?;

            if !resp.status().is_success() {
                let txt = resp.text().await.unwrap_or_default();
                return Err(format!("Gemini error: {}", txt));
            }
            let val: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
            Ok(val["candidates"][0]["content"]["parts"][0]["text"]
                .as_str()
                .unwrap_or("")
                .to_string())
        }
        _ => {
            // OpenAI & Custom OpenAI-compatible
            let api_base = if base.is_empty() {
                "https://api.openai.com/v1"
            } else {
                base
            };
            let url = if api_base.ends_with("/v1") {
                format!("{}/chat/completions", api_base)
            } else {
                format!("{}/v1/chat/completions", api_base)
            };
            let mut req = client.post(&url).json(&json!({
                "model": ai.model,
                "messages": [
                    { "role": "system", "content": ai.system_prompt },
                    { "role": "user", "content": prompt_text }
                ]
            }));
            if !ai.api_key.trim().is_empty() {
                req = req.bearer_auth(ai.api_key.trim());
            }
            let resp = req
                .send()
                .await
                .map_err(|e| format!("AI request failed: {}", e))?;

            if !resp.status().is_success() {
                let txt = resp.text().await.unwrap_or_default();
                return Err(format!("AI error: {}", txt));
            }
            let val: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
            Ok(val["choices"][0]["message"]["content"]
                .as_str()
                .unwrap_or("")
                .to_string())
        }
    }
}

pub async fn generate_commit_message(
    repo_path: &str,
    ai: &AiConfig,
) -> Result<GeneratedCommitMessage, String> {
    let staged = run_git_raw(Some(repo_path), &["diff", "--cached"], None, None).await?;
    let diff_text = if !staged.stdout.trim().is_empty() {
        staged.stdout
    } else {
        let unstaged = run_git_raw(Some(repo_path), &["diff"], None, None).await?;
        unstaged.stdout
    };

    if diff_text.trim().is_empty() {
        return Err("No staged or unstaged diff available to summarize".to_string());
    }

    let truncated: String = diff_text.chars().take(16_000).collect();
    let prompt = format!("Generate a commit message for this git diff:\n\n{}", truncated);
    let raw = call_ai(ai, &prompt).await?;
    Ok(parse_ai_json_or_text(&raw))
}

pub async fn test_ai_connection(ai: &AiConfig) -> Result<String, String> {
    let raw = call_ai(
        ai,
        "Reply with JSON: {\"title\": \"chore: connection ok\", \"body\": \"Verified\"}",
    )
    .await?;
    let parsed = parse_ai_json_or_text(&raw);
    Ok(format!("Connected! Sample response: {}", parsed.title))
}
