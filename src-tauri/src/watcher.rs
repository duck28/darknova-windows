use notify::{Event, RecommendedWatcher, RecursiveMode, Watcher};
use serde::Serialize;
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct RepoChangedPayload {
    repo_path: String,
}

pub struct RepoWatcher {
    watcher: Mutex<Option<RecommendedWatcher>>,
    watched_path: Mutex<Option<String>>,
}

impl RepoWatcher {
    pub fn new() -> Self {
        Self {
            watcher: Mutex::new(None),
            watched_path: Mutex::new(None),
        }
    }

    pub fn watch(&self, app: AppHandle, repo_path: &str) -> Result<(), String> {
        {
            let current = self.watched_path.lock().unwrap();
            if current.as_deref() == Some(repo_path) {
                return Ok(());
            }
        }

        // Drop previous watcher
        {
            let mut w = self.watcher.lock().unwrap();
            *w = None;
        }

        let target = repo_path.to_string();
        let last_emit = Arc::new(Mutex::new(Instant::now() - Duration::from_secs(5)));
        let pending = Arc::new(Mutex::new(false));

        let target_clone = target.clone();
        let app_clone = app.clone();
        let last_emit_clone = Arc::clone(&last_emit);
        let pending_clone = Arc::clone(&pending);

        let mut watcher = notify::recommended_watcher(move |res: Result<Event, notify::Error>| {
            if let Ok(ev) = res {
                let relevant = ev.paths.iter().any(|p| {
                    let s = p.to_string_lossy().replace('\\', "/");
                    if s.contains("/node_modules/") || s.contains("/target/") || s.contains("/.git/objects/") {
                        return false;
                    }
                    if s.contains("/.git/") {
                        return s.ends_with("/HEAD")
                            || s.ends_with("/index")
                            || s.contains("/refs/")
                            || s.ends_with("MERGE_HEAD")
                            || s.ends_with("REBASE_HEAD")
                            || s.ends_with("CHERRY_PICK_HEAD");
                    }
                    true
                });

                if !relevant {
                    return;
                }

                let should_spawn = {
                    let mut pend = pending_clone.lock().unwrap();
                    if *pend {
                        false
                    } else {
                        *pend = true;
                        true
                    }
                };

                if should_spawn {
                    let app_t = app_clone.clone();
                    let repo_t = target_clone.clone();
                    let pend_t = Arc::clone(&pending_clone);
                    let last_t = Arc::clone(&last_emit_clone);
                    std::thread::spawn(move || {
                        std::thread::sleep(Duration::from_millis(350));
                        {
                            let mut pend = pend_t.lock().unwrap();
                            *pend = false;
                        }
                        {
                            let mut last = last_t.lock().unwrap();
                            if last.elapsed() < Duration::from_millis(250) {
                                return;
                            }
                            *last = Instant::now();
                        }
                        let _ = app_t.emit(
                            "repo-changed",
                            RepoChangedPayload { repo_path: repo_t },
                        );
                    });
                }
            }
        })
        .map_err(|e| format!("Failed to create file watcher: {}", e))?;

        watcher
            .watch(Path::new(repo_path), RecursiveMode::Recursive)
            .map_err(|e| format!("Failed to watch {}: {}", repo_path, e))?;

        *self.watcher.lock().unwrap() = Some(watcher);
        *self.watched_path.lock().unwrap() = Some(target);
        Ok(())
    }
}
