using System.Net;
using System.Net.Http.Headers;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;

namespace ShomerDesktop;

internal static class Program
{
    private static Action? _emergencyStopHook;

    internal static void RegisterCrashStopHook(Action hook) => _emergencyStopHook = hook;

    [STAThread]
    private static int Main(string[] args)
    {
        bool silent = args.Any(a => a.Equals("--silent", StringComparison.OrdinalIgnoreCase));

        if (args.Any(a => a.Equals("--service", StringComparison.OrdinalIgnoreCase)))
        {
            return RunHeadlessServiceAsync().GetAwaiter().GetResult();
        }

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
        ServiceManagerOps.UninstallService();
        InstallerOps.StopOtherInstances();
        InstallerOps.RestoreNetworkSettings(forceElevateIfNeeded: true);
        StateStore.Clear();
        return 0;
    }

    /// <summary>
    /// Headless Windows LocalSystem service runner (--service).
    /// Runs DnsEngine, BlocklistSyncManager, and periodic policy sync without WinForms UI,
    /// and guarantees Anti-Lockout network teardown on stop, signal, or crash.
    /// </summary>
    private static async Task<int> RunHeadlessServiceAsync()
    {
        using var cts = new CancellationTokenSource();
        using var dns = new DnsEngine();
        var blocklistSync = new BlocklistSyncManager(
            cacheDir: Path.Combine(StateStore.DataDir, "blocklists"));
        using var apiHttp = new HttpClient { Timeout = TimeSpan.FromSeconds(8) };

        int teardownExecuted = 0;
        void GuaranteedTeardown()
        {
            if (Interlocked.Exchange(ref teardownExecuted, 1) != 0) return;
            try { cts.Cancel(); } catch { }
            try { dns.Stop(); } catch { }
            try
            {
                if (InstallerOps.IsAdministrator())
                {
                    InstallerOps.RestoreNetworkSettings(forceElevateIfNeeded: false);
                }
            }
            catch { }
        }

        RegisterCrashStopHook(GuaranteedTeardown);
        AppDomain.CurrentDomain.ProcessExit += (_, _) => GuaranteedTeardown();
        AppDomain.CurrentDomain.UnhandledException += (_, _) => GuaranteedTeardown();
        Console.CancelKeyPress += (_, e) =>
        {
            e.Cancel = true;
            cts.Cancel();
        };

        try
        {
            AppState state = StateStore.Load();
            dns.ApplyPolicy(state);
            bool isAdmin = InstallerOps.IsAdministrator();
            dns.Start(tryPort53: isAdmin);

            // Anti-Lockout Contract: only lock OS DNS in interactive/user-initiated sessions
            // (never under raw SCM without ServiceBase handshake, where Error 1053 TerminateProcess skips teardown!)
            if (Environment.UserInteractive && isAdmin && dns.ListeningPort == 53 && !state.IsPaused)
            {
                var (lockOk, _) = await InstallerOps.EnableSystemWideLockAsync(dns);
                if (lockOk)
                {
                    state.SystemLockActive = true;
                    state.DnsEndpoint = "127.0.0.1:53";
                    StateStore.Save(state);
                }
            }

            DateTime lastBlocklistAttemptUtc = DateTime.MinValue;
            TimeSpan blocklistRefreshInterval = TimeSpan.FromHours(6);
            TimeSpan blocklistRetryInterval = TimeSpan.FromMinutes(15);

            // Initial sync on startup (non-fatal if offline)
            await SyncHeadlessPolicyOnceAsync(apiHttp, dns, state, cts.Token);
            try
            {
                lastBlocklistAttemptUtc = DateTime.UtcNow;
                await blocklistSync.SyncAsync(dns, state.Level, state.EnabledCategories, cts.Token);
            }
            catch { }

            using var timer = new PeriodicTimer(TimeSpan.FromSeconds(15));
            while (await timer.WaitForNextTickAsync(cts.Token))
            {
                await SyncHeadlessPolicyOnceAsync(apiHttp, dns, state, cts.Token);

                if (InstallerOps.IsAdministrator() && !state.IsPaused && state.SystemLockActive && dns.ListeningPort == 53)
                {
                    InstallerOps.ReapplyAdapterDnsIfAdmin(dns);
                }

                var elapsed = DateTime.UtcNow - lastBlocklistAttemptUtc;
                var minInterval = dns.SyncedPackDomainCount > 0 ? blocklistRefreshInterval : blocklistRetryInterval;
                if (!state.IsPaused && elapsed >= minInterval)
                {
                    lastBlocklistAttemptUtc = DateTime.UtcNow;
                    try
                    {
                        await blocklistSync.SyncAsync(dns, state.Level, state.EnabledCategories, cts.Token);
                    }
                    catch { }
                }
            }

            return 0;
        }
        catch (OperationCanceledException)
        {
            return 0;
        }
        finally
        {
            GuaranteedTeardown();
        }
    }

    private static async Task SyncHeadlessPolicyOnceAsync(
        HttpClient apiHttp,
        DnsEngine dns,
        AppState state,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(state.DeviceToken) || string.IsNullOrWhiteSpace(state.ServerUrl))
        {
            return;
        }

        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, $"{state.ServerUrl.TrimEnd('/')}/api/sync/policy");
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", state.DeviceToken);
            using var resp = await apiHttp.SendAsync(req, ct);
            if (!resp.IsSuccessStatusCode) return;

            using var jdoc = JsonDocument.Parse(await resp.Content.ReadAsStringAsync(ct));
            var root = jdoc.RootElement;
            if (root.TryGetProperty("policyVersion", out var pv)) state.PolicyVersion = pv.GetInt32();
            if (root.TryGetProperty("policy", out var pol))
            {
                if (pol.TryGetProperty("level", out var lv)) state.Level = lv.GetString() ?? "kosher";
                if (pol.TryGetProperty("blockGoogleImages", out var bi)) state.BlockGoogleImages = bi.GetBoolean();
                if (pol.TryGetProperty("enforceSafeSearch", out var ss)) state.EnforceSafeSearch = ss.GetBoolean();
                if (pol.TryGetProperty("allowRemoteUninstall", out var ru)) state.AllowRemoteUninstall = ru.GetBoolean();
                if (pol.TryGetProperty("lockMode", out var lm) && !string.IsNullOrWhiteSpace(lm.GetString()))
                    state.LockMode = lm.GetString()!.Trim();
                if (pol.TryGetProperty("guardianPinHash", out var ph))
                    state.GuardianPinHash = ph.GetString() ?? "";
                if (pol.TryGetProperty("hasGuardianPin", out var hp) && hp.ValueKind is JsonValueKind.True or JsonValueKind.False)
                    state.HasGuardianPin = hp.GetBoolean();

                if (TryReadPolicyStringList(pol, "allowedAppIds", out var apps)) state.AllowedAppIds = apps;
                if (TryReadPolicyStringList(pol, "enabledCategories", out var cats)) state.EnabledCategories = cats;
                if (TryReadPolicyStringList(pol, "customBlocklist", out var blk)) state.CustomBlocklist = blk;
                if (TryReadPolicyStringList(pol, "customAllowlist", out var alw)) state.CustomAllowlist = alw;
            }
            if (root.TryGetProperty("effectiveDnsFilter", out var eff))
            {
                if (TryReadPolicyStringList(eff, "blockedDomains", out var effBlk)) state.EffectiveBlockedDomains = effBlk;
                if (TryReadPolicyStringList(eff, "allowedDomains", out var effAlw)) state.EffectiveAllowedDomains = effAlw;
                if (TryReadPolicyStringList(eff, "explicitAllowedDomains", out var effExp)) state.EffectiveExplicitAllowedDomains = effExp;
                if (eff.TryGetProperty("allowlistOnly", out var effOnly) && effOnly.ValueKind is JsonValueKind.True or JsonValueKind.False)
                    state.EffectiveAllowlistOnly = effOnly.GetBoolean();
            }

            StateStore.Save(state);
            dns.ApplyPolicy(state);
        }
        catch { }
    }

    private static bool TryReadPolicyStringList(JsonElement obj, string propName, out List<string> result)
    {
        result = [];
        if (!obj.TryGetProperty(propName, out var arr) || arr.ValueKind != JsonValueKind.Array)
            return false;
        foreach (var item in arr.EnumerateArray())
        {
            var s = item.GetString();
            if (!string.IsNullOrWhiteSpace(s)) result.Add(s.Trim());
        }
        return true;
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
