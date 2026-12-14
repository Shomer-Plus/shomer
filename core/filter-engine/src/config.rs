use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ProtectionLevel {
    Basic,
    Family,
    Strict,
    Kosher,
    Custom,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Category {
    Adult,
    Gambling,
    Malware,
    Violence,
    VpnBypass,
    Social,
    Gaming,
    Streaming,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "mode", rename_all = "snake_case")]
pub enum LockState {
    Unlocked,
    GuardianPin {
        pin_hash: String,
    },
    TimeDelay {
        delay_hours: u64,
        unlock_requested_at: Option<String>,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ShomerConfig {
    pub level: ProtectionLevel,
    pub enabled_categories: HashSet<Category>,
    pub enforce_safe_search: bool,
    pub block_google_images: bool,
    pub block_doh_canary: bool,
    pub listen_addr: String,
    pub upstream_dns: String,
    pub custom_blocklist: Vec<String>,
    pub custom_allowlist: Vec<String>,
    pub lock: LockState,
}

impl ShomerConfig {
    pub fn for_level(level: ProtectionLevel) -> Self {
        let mut categories = HashSet::new();
        match level {
            ProtectionLevel::Basic => {
                categories.insert(Category::Adult);
                categories.insert(Category::Gambling);
                categories.insert(Category::Malware);
            }
            ProtectionLevel::Family => {
                categories.insert(Category::Adult);
                categories.insert(Category::Gambling);
                categories.insert(Category::Malware);
                categories.insert(Category::Violence);
                categories.insert(Category::VpnBypass);
            }
            ProtectionLevel::Strict | ProtectionLevel::Kosher => {
                categories.insert(Category::Adult);
                categories.insert(Category::Gambling);
                categories.insert(Category::Malware);
                categories.insert(Category::Violence);
                categories.insert(Category::VpnBypass);
                categories.insert(Category::Social);
                categories.insert(Category::Gaming);
                categories.insert(Category::Streaming);
            }
            ProtectionLevel::Custom => {
                categories.insert(Category::Adult);
                categories.insert(Category::Malware);
            }
        }

        Self {
            level,
            enabled_categories: categories,
            enforce_safe_search: true,
            block_google_images: level == ProtectionLevel::Kosher,
            block_doh_canary: true,
            listen_addr: "127.0.0.1:53".to_string(),
            upstream_dns: "1.1.1.3:53".to_string(),
            custom_blocklist: Vec::new(),
            custom_allowlist: Vec::new(),
            lock: LockState::Unlocked,
        }
    }

    pub fn default_path() -> PathBuf {
        if cfg!(windows) {
            PathBuf::from(r"C:\ProgramData\Shomer\config.json")
        } else {
            PathBuf::from("/etc/shomer/config.json")
        }
    }

    pub fn load_or_default(path: &Path) -> Self {
        match fs::read_to_string(path) {
            Ok(raw) => serde_json::from_str(&raw).unwrap_or_else(|_| Self::for_level(ProtectionLevel::Family)),
            Err(_) => Self::for_level(ProtectionLevel::Family),
        }
    }

    pub fn save(&self, path: &Path) -> Result<(), String> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("Failed to create config dir: {e}"))?;
        }
        let data = serde_json::to_string_pretty(self).map_err(|e| format!("Serialize error: {e}"))?;
        fs::write(path, data).map_err(|e| format!("Failed to write config: {e}"))
    }
}
