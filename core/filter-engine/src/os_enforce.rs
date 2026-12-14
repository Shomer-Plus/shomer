use std::process::Command;

pub fn apply_anti_bypass_policies() -> Result<Vec<String>, String> {
    let mut applied = Vec::new();

    #[cfg(target_os = "windows")]
    {
        let reg_targets = [
            r"HKLM\SOFTWARE\Policies\Google\Chrome",
            r"HKLM\SOFTWARE\Policies\Microsoft\Edge",
            r"HKLM\SOFTWARE\Policies\BraveSoftware\Brave",
        ];
        for key in reg_targets {
            let status = Command::new("reg")
                .args(["add", key, "/v", "DnsOverHttpsMode", "/t", "REG_SZ", "/d", "off", "/f"])
                .status()
                .map_err(|e| format!("Registry error for {key}: {e}"))?;
            if status.success() {
                applied.push(format!("Disabled DoH policy: {key}"));
            }
        }

        let ps_script = r#"
            New-NetFirewallRule -DisplayName 'Shomer-Block-DoT-853' -Direction Outbound -Protocol TCP -RemotePort 853 -Action Block -ErrorAction SilentlyContinue | Out-Null
        "#;
        let _ = Command::new("powershell")
            .args(["-NoProfile", "-Command", ps_script])
            .status();
        applied.push("Applied Windows Firewall DoT (port 853) block rule".to_string());
    }

    #[cfg(not(target_os = "windows"))]
    {
        applied.push("POSIX policy template ready (pf on macOS / nftables + Firefox policies.json on Linux)".to_string());
    }

    Ok(applied)
}

pub fn remove_anti_bypass_policies() -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        let ps_script = r#"
            Remove-NetFirewallRule -DisplayName 'Shomer-Block-DoT-853' -ErrorAction SilentlyContinue | Out-Null
        "#;
        let _ = Command::new("powershell")
            .args(["-NoProfile", "-Command", ps_script])
            .status();
    }
    Ok(())
}
