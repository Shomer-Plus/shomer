use crate::config::{ProtectionLevel, ShomerConfig};
use serde::Deserialize;
use std::fs;
use std::path::PathBuf;
use std::time::Duration;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RemotePolicyResponse {
    policy_version: u64,
    policy: RemotePolicyBody,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RemotePolicyBody {
    level: ProtectionLevel,
    block_google_images: bool,
    enforce_safe_search: bool,
}

pub struct PolicySyncClient {
    pub sync_endpoint: String,
    pub device_token: String,
    pub cache_path: PathBuf,
    http: reqwest::Client,
}

impl PolicySyncClient {
    pub fn new(sync_endpoint: String, device_token: String, cache_path: PathBuf) -> Self {
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(10))
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        Self {
            sync_endpoint,
            device_token,
            cache_path,
            http,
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
        let mut last_version = 0u64;

        loop {
            match self.fetch_remote_policy().await {
                Ok(Some((version, new_cfg))) => {
                    backoff_secs = 5;
                    if version > last_version {
                        last_version = version;
                        if self.write_cached_policy(&new_cfg).is_ok() {
                            on_policy_updated(new_cfg);
                        }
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

    async fn fetch_remote_policy(&self) -> Result<Option<(u64, ShomerConfig)>, String> {
        let url = format!(
            "{}/api/sync/policy",
            self.sync_endpoint.trim_end_matches('/')
        );
        let resp = self
            .http
            .get(&url)
            .bearer_auth(&self.device_token)
            .send()
            .await
            .map_err(|e| format!("Sync HTTP error: {e}"))?;
        if !resp.status().is_success() {
            return Err(format!("Sync status: {}", resp.status()));
        }
        let remote = resp
            .json::<RemotePolicyResponse>()
            .await
            .map_err(|e| format!("Sync parse error: {e}"))?;

        let mut cfg = ShomerConfig::for_level(remote.policy.level);
        cfg.block_google_images = remote.policy.block_google_images;
        cfg.enforce_safe_search = remote.policy.enforce_safe_search;
        Ok(Some((remote.policy_version, cfg)))
    }
}
