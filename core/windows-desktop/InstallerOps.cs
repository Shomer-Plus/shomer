using System.Diagnostics;
using System.Security.Principal;
using Microsoft.Win32;

namespace ShomerDesktop;

public static class InstallerOps
{
    private const int CommandTimeoutMs = 20000;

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

        // Disable DoH in Chrome, Edge, Brave, and Firefox
        RunHidden("reg", @"add ""HKLM\SOFTWARE\Policies\Google\Chrome"" /v DnsOverHttpsMode /t REG_SZ /d off /f");
        RunHidden("reg", @"add ""HKLM\SOFTWARE\Policies\Microsoft\Edge"" /v DnsOverHttpsMode /t REG_SZ /d off /f");
        RunHidden("reg", @"add ""HKLM\SOFTWARE\Policies\BraveSoftware\Brave"" /v DnsOverHttpsMode /t REG_SZ /d off /f");
        RunHidden("reg", @"add ""HKLM\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHTTPS"" /v Enabled /t REG_DWORD /d 0 /f");
        RunHidden("reg", @"add ""HKLM\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHTTPS"" /v Locked /t REG_DWORD /d 1 /f");

        // Pin active adapters to 127.0.0.1, block outbound DoT (853) & rogue external DNS (53), flush DNS cache
        string lockScript =
            "Get-NetAdapter | Where-Object { $_.Status -eq 'Up' } | ForEach-Object { " +
            "  Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ServerAddresses ('127.0.0.1') -ErrorAction SilentlyContinue " +
            "}; " +
            "Get-NetFirewallRule -DisplayName 'Shomer-*' -ErrorAction SilentlyContinue | Remove-NetFirewallRule -ErrorAction SilentlyContinue; " +
            "New-NetFirewallRule -DisplayName 'Shomer-Block-DoT-853' -Direction Outbound -Protocol TCP -RemotePort 853 -Action Block -ErrorAction SilentlyContinue | Out-Null; " +
            "New-NetFirewallRule -DisplayName 'Shomer-Block-DoQ-UDP853' -Direction Outbound -Protocol UDP -RemotePort 853 -Action Block -ErrorAction SilentlyContinue | Out-Null; " +
            "New-NetFirewallRule -DisplayName 'Shomer-Block-External-DNS-UDP53' -Direction Outbound -Protocol UDP -RemotePort 53 -RemoteAddress 0.0.0.1-126.255.255.255,128.0.0.0-255.255.255.255 -Action Block -ErrorAction SilentlyContinue | Out-Null; " +
            "New-NetFirewallRule -DisplayName 'Shomer-Block-External-DNS-TCP53' -Direction Outbound -Protocol TCP -RemotePort 53 -RemoteAddress 0.0.0.1-126.255.255.255,128.0.0.0-255.255.255.255 -Action Block -ErrorAction SilentlyContinue | Out-Null; " +
            "New-NetFirewallRule -DisplayName 'Shomer-Block-External-DNS-IPv6-UDP53' -Direction Outbound -Protocol UDP -RemotePort 53 -RemoteAddress 2000::/3,fc00::/7,fe80::/10 -Action Block -ErrorAction SilentlyContinue | Out-Null; " +
            "New-NetFirewallRule -DisplayName 'Shomer-Block-External-DNS-IPv6-TCP53' -Direction Outbound -Protocol TCP -RemotePort 53 -RemoteAddress 2000::/3,fc00::/7,fe80::/10 -Action Block -ErrorAction SilentlyContinue | Out-Null; " +
            "ipconfig /flushdns | Out-Null";

        RunHidden("powershell", $"-NoProfile -ExecutionPolicy Bypass -Command \"{lockScript}\"");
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

        // 1. Delete legacy scheduled task if present
        RunHidden("schtasks", "/Delete /F /TN \"ShomerProtectionService\"");

        // 2. Remove all 5 HKLM browser DoH Group Policy values
        RunHidden("reg", @"delete ""HKLM\SOFTWARE\Policies\Google\Chrome"" /v DnsOverHttpsMode /f");
        RunHidden("reg", @"delete ""HKLM\SOFTWARE\Policies\Microsoft\Edge"" /v DnsOverHttpsMode /f");
        RunHidden("reg", @"delete ""HKLM\SOFTWARE\Policies\BraveSoftware\Brave"" /v DnsOverHttpsMode /f");
        RunHidden("reg", @"delete ""HKLM\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHTTPS"" /v Enabled /f");
        RunHidden("reg", @"delete ""HKLM\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHTTPS"" /v Locked /f");
        RunHidden("reg", @"delete ""HKLM\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHTTPS"" /f");

        // 3. Reset DNS to DHCP on ALL network adapters (IPv4 & IPv6, Up and Down), remove all Shomer-* firewall rules, flush DNS
        string restoreScript =
            "Get-NetAdapter -ErrorAction SilentlyContinue | ForEach-Object { " +
            "  Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ResetServerAddresses -ErrorAction SilentlyContinue " +
            "}; " +
            "Get-NetFirewallRule -DisplayName 'Shomer-*' -ErrorAction SilentlyContinue | Remove-NetFirewallRule -ErrorAction SilentlyContinue; " +
            "ipconfig /flushdns | Out-Null";

        RunHidden("powershell", $"-NoProfile -ExecutionPolicy Bypass -Command \"{restoreScript}\"");
        return true;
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

    private static void RunHidden(string exe, string args)
    {
        try
        {
            using var p = Process.Start(new ProcessStartInfo(exe, args)
            {
                WindowStyle = ProcessWindowStyle.Hidden,
                CreateNoWindow = true,
                UseShellExecute = false
            });
            p?.WaitForExit(CommandTimeoutMs);
        }
        catch { }
    }
}
