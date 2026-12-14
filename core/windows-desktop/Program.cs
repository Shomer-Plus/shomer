using System.Net;
using System.Net.Sockets;
using System.Text;

namespace ShomerDesktop;

internal static class Program
{
    private static Action? _emergencyStopHook;

    internal static void RegisterCrashStopHook(Action hook) => _emergencyStopHook = hook;

    [STAThread]
    private static int Main(string[] args)
    {
        bool silent = args.Any(a => a.Equals("--silent", StringComparison.OrdinalIgnoreCase));

        if (args.Any(a => a.Equals("--self-test", StringComparison.OrdinalIgnoreCase)))
        {
            return RunDnsSelfTest();
        }

        if (args.Any(a => a.Equals("--restore-network-only", StringComparison.OrdinalIgnoreCase)))
        {
            return InstallerOps.RestoreNetworkSettings(forceElevateIfNeeded: false) ? 0 : 1;
        }

        if (args.Any(a => a.Equals("--emergency-reset", StringComparison.OrdinalIgnoreCase)))
        {
            return RunEmergencyReset(silent);
        }

        if (args.Any(a => a.Equals("--uninstall-cleanup", StringComparison.OrdinalIgnoreCase)))
        {
            return RunUninstallCleanup();
        }

        // Global crash handlers: NEVER leave the machine with broken DNS if Shomer crashes
        Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
        Application.ThreadException += (_, _) => EmergencyCrashCleanup();
        AppDomain.CurrentDomain.UnhandledException += (_, _) => EmergencyCrashCleanup();

        ApplicationConfiguration.Initialize();
        Application.Run(new MainForm(args));
        return 0;
    }

    private static void EmergencyCrashCleanup()
    {
        try { _emergencyStopHook?.Invoke(); } catch { }
        try
        {
            if (InstallerOps.IsAdministrator())
            {
                InstallerOps.RestoreNetworkSettings(forceElevateIfNeeded: false);
            }
        }
        catch { }
    }

    private static int RunEmergencyReset(bool silent)
    {
        InstallerOps.StopOtherInstances();
        bool ok = InstallerOps.RestoreNetworkSettings(forceElevateIfNeeded: true);

        if (!silent)
        {
            ApplicationConfiguration.Initialize();
            if (ok)
            {
                MessageBox.Show(
                    "Windows DNS, Firewall, and Browser DoH settings have been fully restored to automatic (DHCP).\n\nהגדרות הרשת, ה-DNS וחומת האש שוחזרו בהצלחה למצב רגיל.",
                    "Shomer — Emergency Network Reset",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Information);
            }
            else
            {
                MessageBox.Show(
                    "Administrator permission is required to reset network settings. Please re-run as Administrator or run Reset-ShomerNetwork.ps1.",
                    "Shomer — Emergency Network Reset",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Warning);
            }
        }
        return ok ? 0 : 1;
    }

    private static int RunUninstallCleanup()
    {
        InstallerOps.StopOtherInstances();
        InstallerOps.RestoreNetworkSettings(forceElevateIfNeeded: true);
        StateStore.Clear();
        return 0;
    }

    private static int RunDnsSelfTest()
    {
        var results = new List<string>();
        bool allPassed = true;
        using var dns = new DnsEngine();
        var state = new AppState
        {
            Level = "kosher",
            BlockGoogleImages = true,
            EnforceSafeSearch = true,
            AllowedAppIds = ["whatsapp", "gmail", "waze", "chase"],
            EnabledCategories = ["gaming"],
            CustomBlocklist = ["blocked-custom.example"],
            CustomAllowlist = ["reddit.com"] // Allowlist MUST override category/level blocklist!
        };
        dns.ApplyPolicy(state);
        // Safe high-port mode ONLY — never touches port 53 or OS DNS/Firewall/Registry!
        dns.Start(tryPort53: false);

        int port = dns.ListeningPort;
        if (port == 0 || port == 53)
        {
            Directory.CreateDirectory(StateStore.DataDir);
            File.WriteAllText(Path.Combine(StateStore.DataDir, "selftest.log"), $"FAIL: Invalid self-test UDP port ({port})");
            return 1;
        }

        // 0. Live VerifySelfQueryAsync check
        bool selfQueryOk = dns.VerifySelfQueryAsync(port).GetAwaiter().GetResult();
        if (!selfQueryOk) allPassed = false;
        results.Add($"{(selfQueryOk ? "PASS" : "FAIL")} [SELF-QUERY] shomer-health.local on 127.0.0.1:{port}");

        void AssertNx(string domain)
        {
            var (rcode, ip) = QueryDns(port, domain);
            bool ok = rcode == 3;
            if (!ok) allPassed = false;
            results.Add($"{(ok ? "PASS" : "FAIL")} [NXDOMAIN] {domain} -> rcode={rcode} ip={ip}");
        }

        void AssertIp(string domain, string expectedIp)
        {
            var (rcode, ip) = QueryDns(port, domain);
            bool ok = rcode == 0 && ip == expectedIp;
            if (!ok) allPassed = false;
            results.Add($"{(ok ? "PASS" : "FAIL")} [SAFESEARCH] {domain} -> rcode={rcode} ip={ip} (expected {expectedIp})");
        }

        void AssertAllowed(string domain)
        {
            var (rcode, ip) = QueryDns(port, domain);
            bool ok = rcode == 0 && !string.IsNullOrEmpty(ip);
            if (!ok) allPassed = false;
            results.Add($"{(ok ? "PASS" : "FAIL")} [ALLOWED] {domain} -> rcode={rcode} ip={ip}");
        }

        // 1. Adult & subdomains
        AssertNx("pornhub.com");
        AssertNx("www.xvideos.com");
        // 2. Anti-bypass DoH canaries & Private Relay
        AssertNx("use-application-dns.net");
        AssertNx("mask.icloud.com");
        AssertNx("dns.google");
        // 3. Anti-bypass VPN & web proxy
        AssertNx("croxyproxy.com");
        AssertNx("nordvpn.com");
        // 4. Google Images thumbnail CDN blocked
        AssertNx("encrypted-tbn0.gstatic.com");
        // 5. SafeSearch VIP enforcement
        AssertIp("www.google.com", "216.239.38.120");
        AssertIp("www.google.co.il", "216.239.38.120");
        AssertIp("www.bing.com", "204.79.197.220");
        // 6. Custom blocklist & enabledCategories enforcement
        AssertNx("blocked-custom.example");
        AssertNx("sub.blocked-custom.example");
        AssertNx("roblox.com");
        // 7. Custom allowlist overrides blocklist (reddit.com is blocked in kosher, but explicitly in CustomAllowlist)
        AssertAllowed("reddit.com");
        // 8. Per-app dynamic enforcement: spotify NOT in allowedAppIds -> blocked
        AssertNx("spotify.com");
        // Now allow spotify in policy -> immediately allowed!
        state.AllowedAppIds.Add("spotify");
        dns.ApplyPolicy(state);
        AssertAllowed("spotify.com");
        // 9. Legitimate essential sites allowed via DoH
        AssertAllowed("sefaria.org");
        AssertAllowed("chase.com");

        Directory.CreateDirectory(StateStore.DataDir);
        File.WriteAllLines(Path.Combine(StateStore.DataDir, "selftest.log"), results);
        return allPassed ? 0 : 1;
    }

    private static (int rcode, string ip) QueryDns(int port, string domain)
    {
        using var udp = new UdpClient();
        udp.Client.ReceiveTimeout = 5000;
        var q = DnsEngine.BuildDnsAQuery(domain);
        udp.Send(q, q.Length, new IPEndPoint(IPAddress.Loopback, port));
        var remote = new IPEndPoint(IPAddress.Any, 0);
        var resp = udp.Receive(ref remote);
        int rcode = resp.Length >= 4 ? (resp[3] & 0x0F) : -1;
        string ip = "";
        if (rcode == 0 && resp.Length >= 16)
        {
            int ancount = (resp[6] << 8) | resp[7];
            if (ancount > 0 && resp.Length >= q.Length + 16)
            {
                int idx = resp.Length - 4;
                ip = $"{resp[idx]}.{resp[idx + 1]}.{resp[idx + 2]}.{resp[idx + 3]}";
            }
        }
        return (rcode, ip);
    }
}
