using System.Diagnostics;
using System.Security.Principal;
using Microsoft.Win32;

namespace ShomerDesktop;

public static class InstallerOps
{
    private const int CommandTimeoutMs = 20000;

    public const string FirewallRulePrefix = "Shomer-";
    public const string DoTBlockRuleName = "Shomer-Block-DoT-853";
    public const string DoTBlockUdpRuleName = "Shomer-Block-DoT-853-UDP";

    public sealed record FirewallRuleSpec(
        string DisplayName,
        string Direction,
        string Protocol,
        int RemotePort,
        string? RemoteAddress,
        string Action);

    /// <summary>
    /// Pure, unit-testable definition of all Windows Firewall rules applied during System-Wide Lock.
    /// Anti-Lockout Contract: EVERY rule DisplayName MUST start with "Shomer-" so guaranteed teardown
    /// in RemoveAllShomerFirewallRules and Reset-ShomerNetwork.ps1 removes 100% of rules cleanly.
    /// Includes Shomer-Block-DoT-853 (TCP/UDP 853) to block DNS-over-TLS and DNS-over-QUIC bypasses.
    /// </summary>
    public static IReadOnlyList<FirewallRuleSpec> GetSystemLockFirewallRules() =>
    [
        new FirewallRuleSpec(DoTBlockRuleName, "Outbound", "TCP", 853, null, "Block"),
        new FirewallRuleSpec(DoTBlockUdpRuleName, "Outbound", "UDP", 853, null, "Block"),
        new FirewallRuleSpec("Shomer-Block-External-DNS-UDP53", "Outbound", "UDP", 53, "0.0.0.1-126.255.255.255,128.0.0.0-255.255.255.255", "Block"),
        new FirewallRuleSpec("Shomer-Block-External-DNS-TCP53", "Outbound", "TCP", 53, "0.0.0.1-126.255.255.255,128.0.0.0-255.255.255.255", "Block"),
        new FirewallRuleSpec("Shomer-Block-External-DNS-IPv6-UDP53", "Outbound", "UDP", 53, "2000::/3,fc00::/7,fe80::/10", "Block"),
        new FirewallRuleSpec("Shomer-Block-External-DNS-IPv6-TCP53", "Outbound", "TCP", 53, "2000::/3,fc00::/7,fe80::/10", "Block"),
        // Block direct-IP unfiltered public DoH resolvers over TCP/UDP 443 (keeps Shomer upstreams 1.1.1.3 / 94.140.14.15 open)
        new FirewallRuleSpec("Shomer-Block-DoH-IPv4-TCP443", "Outbound", "TCP", 443, "1.1.1.1,1.0.0.1,8.8.8.8,8.8.4.4,9.9.9.9,149.112.112.112,208.67.222.222,208.67.220.220,94.140.14.14,94.140.15.15", "Block"),
        new FirewallRuleSpec("Shomer-Block-DoH-IPv4-UDP443", "Outbound", "UDP", 443, "1.1.1.1,1.0.0.1,8.8.8.8,8.8.4.4,9.9.9.9,149.112.112.112,208.67.222.222,208.67.220.220,94.140.14.14,94.140.15.15", "Block"),
        new FirewallRuleSpec("Shomer-Block-DoH-IPv6-TCP443", "Outbound", "TCP", 443, "2606:4700:4700::1111,2606:4700:4700::1001,2001:4860:4860::8888,2001:4860:4860::8844,2620:fe::fe,2620:fe::9", "Block"),
        new FirewallRuleSpec("Shomer-Block-DoH-IPv6-UDP443", "Outbound", "UDP", 443, "2606:4700:4700::1111,2606:4700:4700::1001,2001:4860:4860::8888,2001:4860:4860::8844,2620:fe::fe,2620:fe::9", "Block"),
    ];

    public static string BuildFirewallRuleCommand(FirewallRuleSpec rule)
    {
        if (!rule.DisplayName.StartsWith(FirewallRulePrefix, StringComparison.Ordinal))
        {
            throw new InvalidOperationException($"Firewall rule '{rule.DisplayName}' violates Anti-Lockout Contract: must start with '{FirewallRulePrefix}'.");
        }

        string addrArg = string.IsNullOrWhiteSpace(rule.RemoteAddress)
            ? ""
            : $" -RemoteAddress {rule.RemoteAddress}";

        return $"New-NetFirewallRule -DisplayName '{rule.DisplayName}' -Direction {rule.Direction} -Protocol {rule.Protocol} -RemotePort {rule.RemotePort}{addrArg} -Action {rule.Action} -ErrorAction SilentlyContinue | Out-Null";
    }

    public static string BuildRemoveAllShomerFirewallRulesScript() =>
        $"Get-NetFirewallRule -DisplayName '{FirewallRulePrefix}*' -ErrorAction SilentlyContinue | Remove-NetFirewallRule -ErrorAction SilentlyContinue; " +
        $"Remove-NetFirewallRule -DisplayName '{DoTBlockRuleName}*' -ErrorAction SilentlyContinue";

    public static string BuildApplyFirewallRulesScript()
    {
        var commands = new List<string> { BuildRemoveAllShomerFirewallRulesScript() };
        foreach (var rule in GetSystemLockFirewallRules())
        {
            commands.Add(BuildFirewallRuleCommand(rule));
        }
        return string.Join("; ", commands);
    }

    /// <summary>
    /// Guaranteed Teardown helper: removes every Shomer-* firewall rule (including Shomer-Block-DoT-853 TCP/UDP 853).
    /// </summary>
    public static void RemoveAllShomerFirewallRules()
    {
        if (!IsAdministrator()) return;
        RunHidden("powershell", $"-NoProfile -ExecutionPolicy Bypass -Command \"{BuildRemoveAllShomerFirewallRulesScript()}\"");
    }

    public static string ProgramDataDir =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), "Shomer");

    public static string DnsBackupPath => Path.Combine(ProgramDataDir, "dns-backup.json");

    public static bool IsAdministrator()
    {
        using var id = WindowsIdentity.GetCurrent();
        return new WindowsPrincipal(id).IsInRole(WindowsBuiltInRole.Administrator);
    }

    public static string GetCurrentExePath()
    {
        return Environment.ProcessPath ?? Application.ExecutablePath;
    }

    /// <summary>
    /// Backs up current adapter DNS settings to %ProgramData%\Shomer\dns-backup.json
    /// before Shomer modifies OS DNS settings.
    /// </summary>
    public static void BackupAdapterDns()
    {
        try
        {
            Directory.CreateDirectory(ProgramDataDir);
            string escaped = DnsBackupPath.Replace("'", "''");
            string cmd =
                "$data = Get-NetAdapter -ErrorAction SilentlyContinue | ForEach-Object { " +
                "  $v4 = (Get-DnsClientServerAddress -InterfaceIndex $_.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue).ServerAddresses; " +
                "  $v6 = (Get-DnsClientServerAddress -InterfaceIndex $_.ifIndex -AddressFamily IPv6 -ErrorAction SilentlyContinue).ServerAddresses; " +
                "  [PSCustomObject]@{ Name = $_.Name; InterfaceIndex = $_.ifIndex; Status = $_.Status.ToString(); IPv4 = @($v4); IPv6 = @($v6) } " +
                "}; " +
                $"$data | ConvertTo-Json -Depth 4 | Set-Content -Path '{escaped}' -Encoding UTF8";
            RunHidden("powershell", $"-NoProfile -ExecutionPolicy Bypass -Command \"{cmd}\"");
        }
        catch { }
    }

    /// <summary>
    /// Bind-Before-Lock invariant: MUST ONLY lock OS DNS & Firewall after local DNS is bound on port 53
    /// AND passes a live loopback self-query test.
    /// </summary>
    public static async Task<(bool Success, string Message)> EnableSystemWideLockAsync(DnsEngine dns)
    {
        if (!IsAdministrator())
        {
            return (false, "Administrator privileges are required to enable System-Wide Lock.");
        }

        if (dns.ListeningPort != 53)
        {
            return (false, $"Port 53 is unavailable (currently on port {dns.ListeningPort}). Another DNS service may be using port 53. OS DNS was NOT modified.");
        }

        bool healthy = await dns.VerifySelfQueryAsync(53);
        if (!healthy)
        {
            return (false, "Local DNS server on 127.0.0.1:53 did not pass live self-query health check. OS DNS was NOT modified.");
        }

        // Clean up any legacy broken SYSTEM scheduled task (never create one!)
        RunHidden("schtasks", "/Delete /F /TN \"ShomerProtectionService\"");

        // Back up original DNS settings before changing anything
        BackupAdapterDns();

        // Disable DoH in Chrome, Edge, Brave, Opera, Firefox & Windows 11 native Auto-DoH
        RunHidden("reg", @"add ""HKLM\SOFTWARE\Policies\Google\Chrome"" /v DnsOverHttpsMode /t REG_SZ /d off /f");
        RunHidden("reg", @"add ""HKLM\SOFTWARE\Policies\Microsoft\Edge"" /v DnsOverHttpsMode /t REG_SZ /d off /f");
        RunHidden("reg", @"add ""HKLM\SOFTWARE\Policies\BraveSoftware\Brave"" /v DnsOverHttpsMode /t REG_SZ /d off /f");
        RunHidden("reg", @"add ""HKLM\SOFTWARE\Policies\Opera Software\Opera Stable"" /v DnsOverHttpsMode /t REG_SZ /d off /f");
        RunHidden("reg", @"add ""HKLM\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHTTPS"" /v Enabled /t REG_DWORD /d 0 /f");
        RunHidden("reg", @"add ""HKLM\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHTTPS"" /v Locked /t REG_DWORD /d 1 /f");
        RunHidden("reg", @"add ""HKLM\SYSTEM\CurrentControlSet\Services\Dnscache\Parameters"" /v EnableAutoDoh /t REG_DWORD /d 0 /f");

        string dnsServersArg = dns.IsIpv6Running ? "('127.0.0.1','::1')" : "('127.0.0.1')";
        string exeEscaped = GetCurrentExePath().Replace("'", "''");
        // Allow Shomer.exe itself to reach family-safe UDP failover (1.1.1.3 / 1.0.0.3:53)
        string selfUdpAllow = $"New-NetFirewallRule -DisplayName 'Shomer-Allow-Self-UDP53' -Direction Outbound -Program '{exeEscaped}' -Protocol UDP -RemotePort 53 -RemoteAddress 1.1.1.3,1.0.0.3 -Action Allow -ErrorAction SilentlyContinue | Out-Null";

        // Pin active adapters to 127.0.0.1 (and ::1 if IPv6 listener is up), block rogue DNS/DoT/DoH, flush DNS cache
        string lockScript =
            "Get-NetAdapter | Where-Object { $_.Status -eq 'Up' } | ForEach-Object { " +
            $"  Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ServerAddresses {dnsServersArg} -ErrorAction SilentlyContinue " +
            "}; " +
            BuildApplyFirewallRulesScript() + "; " +
            selfUdpAllow + "; " +
            "ipconfig /flushdns | Out-Null";

        bool applied = RunHidden("powershell", $"-NoProfile -ExecutionPolicy Bypass -Command \"{lockScript}\"");
        if (!applied)
        {
            RestoreNetworkSettings(forceElevateIfNeeded: false);
            return (false, "Failed to apply OS DNS/Firewall lock cleanly. Network settings were rolled back.");
        }
        return (true, "System-Wide OS Lock enabled on 127.0.0.1:53.");
    }

    /// <summary>
    /// Reapplies 127.0.0.1 only when running as Admin AND local DNS is actively listening on port 53.
    /// </summary>
    public static void ReapplyAdapterDnsIfAdmin(DnsEngine dns)
    {
        if (!IsAdministrator() || dns.ListeningPort != 53 || !dns.IsRunning) return;
        string cmd =
            "Get-NetAdapter | Where-Object { $_.Status -eq 'Up' } | ForEach-Object { " +
            "  $cur = (Get-DnsClientServerAddress -InterfaceIndex $_.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue).ServerAddresses; " +
            "  if ($cur -notcontains '127.0.0.1') { " +
            "    Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ServerAddresses ('127.0.0.1') -ErrorAction SilentlyContinue; " +
            "    ipconfig /flushdns | Out-Null " +
            "  } " +
            "}";
        RunHidden("powershell", $"-NoProfile -ExecutionPolicy Bypass -Command \"{cmd}\"");
    }

    /// <summary>
    /// Guaranteed Teardown: Restores DHCP DNS on ALL network adapters (IPv4 & IPv6, Up and Down),
    /// removes all Shomer-* firewall rules, removes all 5 HKLM browser DoH policies,
    /// removes any legacy ShomerProtectionService scheduled task, and flushes DNS.
    /// If not admin and forceElevateIfNeeded is true, spawns an elevated --restore-network-only helper
    /// (without killing the parent MainForm process).
    /// </summary>
    public static bool RestoreNetworkSettings(bool forceElevateIfNeeded)
    {
        if (!IsAdministrator())
        {
            if (!forceElevateIfNeeded) return false;
            try
            {
                string exe = GetCurrentExePath();
                using var p = Process.Start(new ProcessStartInfo(exe, "--restore-network-only")
                {
                    Verb = "runas",
                    UseShellExecute = true,
                    WindowStyle = ProcessWindowStyle.Hidden
                });
                if (p is not null)
                {
                    p.WaitForExit(CommandTimeoutMs);
                    return p.HasExited && p.ExitCode == 0;
                }
            }
            catch { }
            return false;
        }

        // 1. Stop ShomerDnsService (if running) and delete legacy scheduled task
        RunHidden("sc.exe", "stop ShomerDnsService");
        RunHidden("schtasks", "/Delete /F /TN \"ShomerProtectionService\"");

        // 2. Remove all HKLM browser & Windows 11 DoH Group Policy values
        RunHidden("reg", @"delete ""HKLM\SOFTWARE\Policies\Google\Chrome"" /v DnsOverHttpsMode /f");
        RunHidden("reg", @"delete ""HKLM\SOFTWARE\Policies\Microsoft\Edge"" /v DnsOverHttpsMode /f");
        RunHidden("reg", @"delete ""HKLM\SOFTWARE\Policies\BraveSoftware\Brave"" /v DnsOverHttpsMode /f");
        RunHidden("reg", @"delete ""HKLM\SOFTWARE\Policies\Opera Software\Opera Stable"" /v DnsOverHttpsMode /f");
        RunHidden("reg", @"delete ""HKLM\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHTTPS"" /v Enabled /f");
        RunHidden("reg", @"delete ""HKLM\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHTTPS"" /v Locked /f");
        RunHidden("reg", @"delete ""HKLM\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHTTPS"" /f");
        RunHidden("reg", @"delete ""HKLM\SYSTEM\CurrentControlSet\Services\Dnscache\Parameters"" /v EnableAutoDoh /f");

        // 3. Reset DNS to DHCP on ALL network adapters (IPv4 & IPv6, Up and Down), remove all Shomer-* firewall rules, flush DNS
        string restoreScript =
            "Get-NetAdapter -ErrorAction SilentlyContinue | ForEach-Object { " +
            "  Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ResetServerAddresses -ErrorAction SilentlyContinue " +
            "}; " +
            BuildRemoveAllShomerFirewallRulesScript() + "; " +
            "ipconfig /flushdns | Out-Null";

        return RunHidden("powershell", $"-NoProfile -ExecutionPolicy Bypass -Command \"{restoreScript}\"");
    }

    public static void StopOtherInstances()
    {
        try
        {
            int currentPid = Environment.ProcessId;
            foreach (var proc in Process.GetProcessesByName("Shomer"))
            {
                if (proc.Id == currentPid) continue;
                try
                {
                    proc.Kill(entireProcessTree: true);
                    proc.WaitForExit(3000);
                }
                catch { }
                finally
                {
                    proc.Dispose();
                }
            }
        }
        catch { }
    }

    public static void PerformUninstall()
    {
        ServiceManagerOps.UninstallService();
        RestoreNetworkSettings(forceElevateIfNeeded: true);

        try { Registry.CurrentUser.DeleteSubKeyTree(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\Shomer", false); } catch { }
        try
        {
            using var run = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run", true);
            run?.DeleteValue("Shomer", false);
        }
        catch { }
        try
        {
            string desktopLnk = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "Shomer.lnk");
            if (File.Exists(desktopLnk)) File.Delete(desktopLnk);
        }
        catch { }
        try
        {
            string startDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Shomer");
            if (Directory.Exists(startDir)) Directory.Delete(startDir, true);
        }
        catch { }

        StateStore.Clear();
    }

    private static bool RunHidden(string exe, string args)
    {
        try
        {
            using var p = Process.Start(new ProcessStartInfo(exe, args)
            {
                WindowStyle = ProcessWindowStyle.Hidden,
                CreateNoWindow = true,
                UseShellExecute = false
            });
            if (p is null) return false;
            return p.WaitForExit(CommandTimeoutMs) && p.ExitCode == 0;
        }
        catch
        {
            return false;
        }
    }
}
