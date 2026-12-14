use crate::config::ShomerConfig;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;

pub struct PolicySyncClient {
    pub sync_endpoint: String,
    pub device_token: String,
    pub cache_path: PathBuf,
}

impl PolicySyncClient {
    pub fn new(sync_endpoint: String, device_token: String, cache_path: PathBuf) -> Self {
        Self {
            sync_endpoint,
            device_token,
            cache_path,
        }
    }

    pub fn load_cached_policy(&self) -> Option<ShomerConfig> {
        let raw = fs::read_to_string(&self.cache_path).ok()?;
        serde_json::from_str(&raw).ok()
    }

    pub fn write_cached_policy(&self, cfg: &ShomerConfig) -> Result<(), String> {
        if let Some(parent) = self.cache_path.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("Cache dir error: {e}"))?;
        }
        let tmp_path = self.cache_path.with_extension("json.tmp");
        let data = serde_json::to_string_pretty(cfg).map_err(|e| format!("Serialize error: {e}"))?;
        fs::write(&tmp_path, data).map_err(|e| format!("Write temp cache error: {e}"))?;
        fs::rename(&tmp_path, &self.cache_path).map_err(|e| format!("Atomic swap error: {e}"))
    }

    pub async fn sync_loop<F>(&self, on_policy_updated: F)
    where
        F: Fn(ShomerConfig) + Send + Sync + 'static,
    {
        let mut backoff_secs = 5u64;
        let max_backoff_secs = 300u64;

        loop {
            match self.fetch_remote_policy().await {
                Ok(Some(new_cfg)) => {
                    backoff_secs = 5;
                    if self.write_cached_policy(&new_cfg).is_ok() {
                        on_policy_updated(new_cfg);
                    }
                    tokio::time::sleep(Duration::from_secs(60)).await;
                }
                Ok(None) => {
                    backoff_secs = 5;
                    tokio::time::sleep(Duration::from_secs(60)).await;
                }
                Err(_) => {
                    tokio::time::sleep(Duration::from_secs(backoff_secs)).await;
                    backoff_secs = (backoff_secs * 2).min(max_backoff_secs);
                }
            }
        }
    }

    async fn fetch_remote_policy(&self) -> Result<Option<ShomerConfig>, String> {
        let _endpoint = &self.sync_endpoint;
        let _token = &self.device_token;
        let _cache: &Path = &self.cache_path;
        Ok(None)
    }
}
