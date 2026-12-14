use crate::config::LockState;
use chrono::{DateTime, Duration, Utc};
use sha2::{Digest, Sha256};

const HASH_SALT: &str = "shomer-on-device-v1";

pub fn hash_pin(pin: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(HASH_SALT.as_bytes());
    hasher.update(b":");
    hasher.update(pin.as_bytes());
    hex::encode(hasher.finalize())
}

pub enum UnlockCheck {
    Allowed,
    Denied(String),
}

pub fn check_can_modify(lock: &LockState, provided_pin: Option<&str>) -> UnlockCheck {
    match lock {
        LockState::Unlocked => UnlockCheck::Allowed,
        LockState::GuardianPin { pin_hash } => match provided_pin {
            Some(pin) if hash_pin(pin) == *pin_hash => UnlockCheck::Allowed,
            _ => UnlockCheck::Denied(
                "Locked by Guardian PIN. Provide the valid --pin to modify or uninstall."
                    .to_string(),
            ),
        },
        LockState::TimeDelay {
            delay_hours,
            unlock_requested_at,
        } => match unlock_requested_at {
            None => UnlockCheck::Denied(format!(
                "Time-Delay lock ({delay_hours}h) is active. Run `shomer unlock` first to start the cooldown timer."
            )),
            Some(ts) => match DateTime::parse_from_rfc3339(ts) {
                Ok(requested) => {
                    let ready_at = requested.with_timezone(&Utc) + Duration::hours(*delay_hours as i64);
                    let now = Utc::now();
                    if now >= ready_at {
                        UnlockCheck::Allowed
                    } else {
                        let remaining = ready_at - now;
                        let hours = remaining.num_hours();
                        let mins = remaining.num_minutes() % 60;
                        UnlockCheck::Denied(format!(
                            "Time-Delay cooldown active. Unlock available in {hours}h {mins}m (at {}).",
                            ready_at.to_rfc3339()
                        ))
                    }
                }
                Err(_) => UnlockCheck::Denied("Invalid cooldown timestamp in config.".to_string()),
            },
        },
    }
}
