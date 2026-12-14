mod config;
mod dns;
mod filter;
mod lock;
mod os_enforce;
mod sync;

use chrono::Utc;
use clap::{Parser, Subcommand, ValueEnum};
use config::{LockState, ProtectionLevel, ShomerConfig};
use filter::FilterEngine;
use lock::{check_can_modify, hash_pin, UnlockCheck};
use std::path::PathBuf;
use std::sync::Arc;

#[derive(Parser)]
#[command(name = "shomer", version, about = "Shomer (שומר) — Free on-device content protection")]
struct Cli {
    #[arg(long, global = true)]
    config: Option<PathBuf>,

    #[arg(long, global = true)]
    lists: Option<PathBuf>,

    #[command(subcommand)]
    command: Commands,
}

#[derive(Copy, Clone, PartialEq, Eq, ValueEnum)]
enum LevelArg {
    Basic,
    Family,
    Strict,
    Kosher,
    Custom,
}

impl From<LevelArg> for ProtectionLevel {
    fn from(v: LevelArg) -> Self {
        match v {
            LevelArg::Basic => ProtectionLevel::Basic,
            LevelArg::Family => ProtectionLevel::Family,
            LevelArg::Strict => ProtectionLevel::Strict,
            LevelArg::Kosher => ProtectionLevel::Kosher,
            LevelArg::Custom => ProtectionLevel::Custom,
        }
    }
}

#[derive(Subcommand)]
enum Commands {
    Start,
    Status,
    SetLevel {
        level: LevelArg,
        #[arg(long)]
        pin: Option<String>,
    },
    LockPin {
        #[arg(long)]
        pin: String,
    },
    LockDelay {
        #[arg(long, default_value_t = 24)]
        hours: u64,
    },
    Unlock {
        #[arg(long)]
        pin: Option<String>,
    },
    ApplyPolicies,
    Uninstall {
        #[arg(long)]
        pin: Option<String>,
    },
}

#[tokio::main]
async fn main() {
    let cli = Cli::parse();
    let cfg_path = cli.config.unwrap_or_else(ShomerConfig::default_path);
    let mut cfg = ShomerConfig::load_or_default(&cfg_path);

    match cli.command {
        Commands::Start => {
            let engine = Arc::new(FilterEngine::new(&cfg, cli.lists.as_deref()));
            if let Err(e) = dns::run_dns_server(&cfg.listen_addr, &cfg.upstream_dns, engine).await {
                eprintln!("[Shomer] Error: {e}");
                std::process::exit(1);
            }
        }
        Commands::Status => {
            println!("Shomer Status:");
            println!("  Level:        {:?}", cfg.level);
            println!("  Categories:   {:?}", cfg.enabled_categories);
            println!("  SafeSearch:   {}", cfg.enforce_safe_search);
            println!("  Listen Addr:  {}", cfg.listen_addr);
            println!("  Lock State:   {:?}", cfg.lock);
        }
        Commands::SetLevel { level, pin } => {
            if let UnlockCheck::Denied(reason) = check_can_modify(&cfg.lock, pin.as_deref()) {
                eprintln!("[Shomer] Blocked: {reason}");
                std::process::exit(1);
            }
            let existing_lock = cfg.lock.clone();
            cfg = ShomerConfig::for_level(level.into());
            cfg.lock = existing_lock;
            if let Err(e) = cfg.save(&cfg_path) {
                eprintln!("[Shomer] Failed to save config: {e}");
                std::process::exit(1);
            }
            println!("[Shomer] Protection level updated to {:?}", cfg.level);
        }
        Commands::LockPin { pin } => {
            cfg.lock = LockState::GuardianPin {
                pin_hash: hash_pin(&pin),
            };
            if let Err(e) = cfg.save(&cfg_path) {
                eprintln!("[Shomer] Failed to save lock: {e}");
                std::process::exit(1);
            }
            println!("[Shomer] Guardian PIN lock enabled.");
        }
        Commands::LockDelay { hours } => {
            cfg.lock = LockState::TimeDelay {
                delay_hours: hours.max(1),
                unlock_requested_at: None,
            };
            if let Err(e) = cfg.save(&cfg_path) {
                eprintln!("[Shomer] Failed to save lock: {e}");
                std::process::exit(1);
            }
            println!("[Shomer] Time-Delay lock enabled ({hours} hours).");
        }
        Commands::Unlock { pin } => match &mut cfg.lock {
            LockState::Unlocked => println!("[Shomer] Already unlocked."),
            LockState::GuardianPin { .. } => {
                match check_can_modify(&cfg.lock, pin.as_deref()) {
                    UnlockCheck::Allowed => {
                        cfg.lock = LockState::Unlocked;
                        let _ = cfg.save(&cfg_path);
                        println!("[Shomer] Unlocked successfully with Guardian PIN.");
                    }
                    UnlockCheck::Denied(reason) => {
                        eprintln!("[Shomer] {reason}");
                        std::process::exit(1);
                    }
                }
            }
            LockState::TimeDelay {
                delay_hours,
                unlock_requested_at,
            } => {
                if unlock_requested_at.is_none() {
                    let now = Utc::now().to_rfc3339();
                    *unlock_requested_at = Some(now);
                    let _ = cfg.save(&cfg_path);
                    println!(
                        "[Shomer] Cooldown started. Run `shomer unlock` again after {delay_hours} hours."
                    );
                } else {
                    match check_can_modify(&cfg.lock, None) {
                        UnlockCheck::Allowed => {
                            cfg.lock = LockState::Unlocked;
                            let _ = cfg.save(&cfg_path);
                            println!("[Shomer] Cooldown complete. Shomer is now unlocked.");
                        }
                        UnlockCheck::Denied(reason) => {
                            eprintln!("[Shomer] {reason}");
                            std::process::exit(1);
                        }
                    }
                }
            }
        },
        Commands::ApplyPolicies => match os_enforce::apply_anti_bypass_policies() {
            Ok(items) => {
                for item in items {
                    println!("[Shomer] {item}");
                }
            }
            Err(e) => {
                eprintln!("[Shomer] Policy error: {e}");
                std::process::exit(1);
            }
        },
        Commands::Uninstall { pin } => {
            if let UnlockCheck::Denied(reason) = check_can_modify(&cfg.lock, pin.as_deref()) {
                eprintln!("[Shomer] Uninstall blocked: {reason}");
                std::process::exit(1);
            }
            let _ = os_enforce::remove_anti_bypass_policies();
            println!("[Shomer] Policies removed. Safe to uninstall binary.");
        }
    }
}
