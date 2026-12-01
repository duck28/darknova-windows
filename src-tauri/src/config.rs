use crate::models::{AiConfig, AppConfig, ProfileConfig};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// Settings folder under the OS config dir (`%APPDATA%` on Windows).
const CONFIG_DIR: &str = "darknova";

/// Settings folders of earlier product names, newest first.
const LEGACY_CONFIG_DIRS: [&str; 2] = ["tako", "openkraken"];

/// On first start under a new name, copy (never move) the settings file of the
/// newest earlier install so profiles, forge accounts and the AI config carry
/// over. The old file stays in place. Returns true when a file was copied.
fn migrate_legacy_config(base: &Path, target: &Path) -> bool {
    if target.exists() {
        return false;
    }
    for legacy in LEGACY_CONFIG_DIRS {
        let candidate = base.join(legacy).join("config.json");
        if candidate.is_file() {
            if let Some(parent) = target.parent() {
                let _ = fs::create_dir_all(parent);
            }
            return fs::copy(&candidate, target).is_ok();
        }
    }
    false
}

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
                avatar_color: "#7aa2f7".to_string(),
                avatar_type: "creature".to_string(),
                avatar_creature: "octopus".to_string(),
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
        let base = dirs::config_dir().unwrap_or_else(|| PathBuf::from("."));
        let dir = base.join(CONFIG_DIR);
        let _ = fs::create_dir_all(&dir);
        let path = dir.join("config.json");
        migrate_legacy_config(&base, &path);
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

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_base() -> PathBuf {
        let dir = std::env::temp_dir().join(format!("darknova-config-test-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn migrates_from_newest_legacy_folder_by_copy() {
        let base = temp_base();
        fs::create_dir_all(base.join("tako")).unwrap();
        fs::create_dir_all(base.join("openkraken")).unwrap();
        fs::write(base.join("tako").join("config.json"), "tako").unwrap();
        fs::write(base.join("openkraken").join("config.json"), "openkraken").unwrap();
        let target = base.join(CONFIG_DIR).join("config.json");

        assert!(migrate_legacy_config(&base, &target));
        assert_eq!(fs::read_to_string(&target).unwrap(), "tako");
        assert!(base.join("tako").join("config.json").exists());
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn falls_back_to_openkraken_and_never_overwrites() {
        let base = temp_base();
        fs::create_dir_all(base.join("openkraken")).unwrap();
        fs::write(base.join("openkraken").join("config.json"), "openkraken").unwrap();
        let target = base.join(CONFIG_DIR).join("config.json");

        assert!(migrate_legacy_config(&base, &target));
        assert_eq!(fs::read_to_string(&target).unwrap(), "openkraken");

        fs::write(&target, "current").unwrap();
        assert!(!migrate_legacy_config(&base, &target));
        assert_eq!(fs::read_to_string(&target).unwrap(), "current");
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn no_legacy_config_means_no_copy() {
        let base = temp_base();
        let target = base.join(CONFIG_DIR).join("config.json");
        assert!(!migrate_legacy_config(&base, &target));
        assert!(!target.exists());
        let _ = fs::remove_dir_all(&base);
    }
}
