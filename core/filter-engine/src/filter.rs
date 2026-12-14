use crate::config::{Category, ShomerConfig};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::net::Ipv4Addr;
use std::path::Path;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum FilterDecision {
    Allow,
    BlockNxDomain,
    BlockSinkhole,
    RewriteIpv4(Ipv4Addr),
}

pub struct FilterEngine {
    blocked_domains: HashSet<String>,
    allowed_domains: HashSet<String>,
    safe_search_map: HashMap<String, Ipv4Addr>,
    block_doh_canary: bool,
}

impl FilterEngine {
    pub fn new(config: &ShomerConfig, lists_dir: Option<&Path>) -> Self {
        let mut blocked_domains = HashSet::new();
        let mut allowed_domains = HashSet::new();

        for d in &config.custom_blocklist {
            blocked_domains.insert(normalize_domain(d));
        }
        for d in &config.custom_allowlist {
            allowed_domains.insert(normalize_domain(d));
        }

        if config.block_google_images {
            for img_host in [
                "encrypted-tbn0.gstatic.com",
                "encrypted-tbn1.gstatic.com",
                "encrypted-tbn2.gstatic.com",
                "encrypted-tbn3.gstatic.com",
                "images.google.com",
                "images.google.co.il",
                "youtube.com",
                "www.youtube.com",
                "m.youtube.com",
                "youtu.be",
                "tiktok.com",
                "instagram.com",
            ] {
                blocked_domains.insert(img_host.to_string());
            }
        }

        if let Some(dir) = lists_dir {
            for category in &config.enabled_categories {
                let filename = format!("{}.txt", category_file_name(*category));
                let file_path = dir.join(filename);
                if let Ok(content) = fs::read_to_string(file_path) {
                    for line in content.lines() {
                        let trimmed = line.trim();
                        if trimmed.is_empty() || trimmed.starts_with('#') {
                            continue;
                        }
                        blocked_domains.insert(normalize_domain(trimmed));
                    }
                }
            }
        }

        let mut safe_search_map = HashMap::new();
        if config.enforce_safe_search {
            safe_search_map.insert("www.google.com".to_string(), Ipv4Addr::new(216, 239, 38, 120));
            safe_search_map.insert("google.com".to_string(), Ipv4Addr::new(216, 239, 38, 120));
            safe_search_map.insert("www.google.co.il".to_string(), Ipv4Addr::new(216, 239, 38, 120));
            safe_search_map.insert("www.bing.com".to_string(), Ipv4Addr::new(204, 79, 197, 220));
            safe_search_map.insert("duckduckgo.com".to_string(), Ipv4Addr::new(52, 149, 246, 39));
            safe_search_map.insert("www.youtube.com".to_string(), Ipv4Addr::new(216, 239, 38, 119));
            safe_search_map.insert("m.youtube.com".to_string(), Ipv4Addr::new(216, 239, 38, 119));
        }

        Self {
            blocked_domains,
            allowed_domains,
            safe_search_map,
            block_doh_canary: config.block_doh_canary,
        }
    }

    pub fn evaluate(&self, raw_domain: &str) -> FilterDecision {
        let domain = normalize_domain(raw_domain);

        if self.block_doh_canary && domain == "use-application-dns.net" {
            return FilterDecision::BlockNxDomain;
        }

        if self.is_in_set(&domain, &self.allowed_domains) {
            return FilterDecision::Allow;
        }

        if let Some(ip) = self.safe_search_map.get(&domain) {
            return FilterDecision::RewriteIpv4(*ip);
        }

        if self.is_in_set(&domain, &self.blocked_domains) {
            return FilterDecision::BlockSinkhole;
        }

        FilterDecision::Allow
    }

    pub fn blocked_count(&self) -> usize {
        self.blocked_domains.len()
    }

    fn is_in_set(&self, domain: &str, set: &HashSet<String>) -> bool {
        if set.contains(domain) {
            return true;
        }
        let mut current = domain;
        while let Some(pos) = current.find('.') {
            current = &current[pos + 1..];
            if set.contains(current) {
                return true;
            }
        }
        false
    }
}

fn normalize_domain(raw: &str) -> String {
    raw.trim().trim_end_matches('.').to_ascii_lowercase()
}

fn category_file_name(cat: Category) -> &'static str {
    match cat {
        Category::Adult => "adult",
        Category::Gambling => "gambling",
        Category::Malware => "malware",
        Category::Violence => "violence",
        Category::VpnBypass => "vpn_bypass",
        Category::Social => "social",
        Category::Gaming => "gaming",
        Category::Streaming => "streaming",
    }
}
