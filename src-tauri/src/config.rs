use crate::models::{AiConfig, AppConfig, ProfileConfig};
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;

pub struct ConfigStore {
    pub config: Mutex<AppConfig>,
    path: PathBuf,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            theme: "dark".to_string(),
            recent_repos: Vec::new(),
            open_tabs: Vec::new(),
            active_tab: None,
            active_profile_id: Some("default".to_string()),
            profiles: vec![ProfileConfig {
                id: "default".to_string(),
                name: "Default Profile".to_string(),
                avatar_color: "#1fb59b".to_string(),
                avatar_type: "creature".to_string(),
                avatar_creature: "kraken".to_string(),
                avatar_photo: String::new(),
                git_name: String::new(),
                git_email: String::new(),
                ssh_key_path: String::new(),
                gpg_key_id: String::new(),
                sign_commits: false,
                default_theme: "dark".to_string(),
            }],
            workspaces: Vec::new(),
            forge_accounts: Vec::new(),
            ai_config: AiConfig {
                provider: "ollama".to_string(),
                base_url: "http://localhost:11434".to_string(),
                api_key: String::new(),
                model: "llama3.2".to_string(),
                system_prompt: "Write a concise, clear Conventional Commits message (50-char title + optional bullet body) summarizing the staged git diff. Output JSON with fields `title` and `body`.".to_string(),
            },
            font_size: 13,
            diff_mode: "unified".to_string(),
            auto_fetch_minutes: 0,
        }
    }
}

impl ConfigStore {
    pub fn new() -> Self {
        let dir = dirs::config_dir()
            .unwrap_or_else(|| PathBuf::from("."))
            .join("openkraken");
        let _ = fs::create_dir_all(&dir);
        let path = dir.join("config.json");
        let config = if path.exists() {
            fs::read_to_string(&path)
                .ok()
                .and_then(|s| serde_json::from_str::<AppConfig>(&s).ok())
                .unwrap_or_default()
        } else {
            AppConfig::default()
        };
        Self {
            config: Mutex::new(config),
            path,
        }
    }

    pub fn get(&self) -> AppConfig {
        self.config.lock().unwrap().clone()
    }

    pub fn save(&self, new_config: AppConfig) -> Result<AppConfig, String> {
        let serialized =
            serde_json::to_string_pretty(&new_config).map_err(|e| e.to_string())?;
        if let Some(parent) = self.path.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        fs::write(&self.path, serialized).map_err(|e| e.to_string())?;
        let mut guard = self.config.lock().unwrap();
        *guard = new_config.clone();
        Ok(new_config)
    }

    pub fn active_profile(&self) -> Option<ProfileConfig> {
        let guard = self.config.lock().unwrap();
        let active_id = guard.active_profile_id.as_deref()?;
        guard.profiles.iter().find(|p| p.id == active_id).cloned()
    }

    pub fn add_recent_repo(&self, repo_path: &str) -> Result<AppConfig, String> {
        let mut cfg = self.get();
        let normalized = repo_path.to_string();
        cfg.recent_repos.retain(|p| p != &normalized);
        cfg.recent_repos.insert(0, normalized);
        cfg.recent_repos.truncate(20);
        self.save(cfg)
    }
}
