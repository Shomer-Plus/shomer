using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using System.Text;
using ShomerDesktop;
using Xunit;
using Xunit.Abstractions;

namespace ShomerDesktop.Tests;

/// <summary>
/// Overnight Windows Concurrent IPv4/IPv6 DNS Stress Simulation Suite (AGENTS.md Rule #1 compliant):
/// - Strictly binds high loopback ports (15385+) on 127.0.0.1 and [::1] with an in-process mock upstream responder.
/// - Zero host OS DNS, firewall, registry, service, or port-53 changes; zero external network dependencies.
/// - Verifies 200 concurrent mixed IPv4/IPv6 DNS queries + simultaneous mid-flight atomic SwapSyncedBlocklistDomains,
///   epoch cache-poisoning prevention, < 5ms p95 local block latency, and concurrent Anti-Lockout & Guardian PIN invariants.
/// </summary>
public sealed class OvernightStressSimulationTests
{
    private static int _nextPort = 15385;
    private static int NextSafeHighPort() => Interlocked.Increment(ref _nextPort);

    private readonly ITestOutputHelper _output;

    public OvernightStressSimulationTests(ITestOutputHelper output)
    {
        _output = output;
    }

    private enum QueryExpectation
    {
        BlockedNxDomain,
        AllowedPublicIp,
        SafeSearchGoogleVip,
        SafeSearchBingVip,
        SafeSearchNoData
    }

    private sealed record StressCase(
        string Domain,
        ushort QType,
        QueryExpectation Expected,
        bool IsLocalBlockPath);

    private static byte[] EncodeLabels(string domain)
    {
        var list = new List<byte>();
        foreach (var label in domain.Split('.', StringSplitOptions.RemoveEmptyEntries))
        {
            var bytes = Encoding.ASCII.GetBytes(label);
            list.Add((byte)bytes.Length);
            list.AddRange(bytes);
        }
        list.Add(0);
        return list.ToArray();
    }

    private static byte[] BuildQuery(ushort txId, string domain, ushort qtype = 1)
    {
        var pkt = new List<byte>
        {
            (byte)(txId >> 8), (byte)(txId & 0xFF),
            0x01, 0x00, // RD=1
            0x00, 0x01, // QDCOUNT=1
            0x00, 0x00, 0x00, 0x00, 0x00, 0x00
        };
        pkt.AddRange(EncodeLabels(domain));
        pkt.AddRange([(byte)(qtype >> 8), (byte)(qtype & 0xFF), 0x00, 0x01]);
        return pkt.ToArray();
    }

    private static byte[] BuildSyntheticAResponse(byte[] req, string qname, string? cnameTarget, byte[]? ipv4)
    {
        var q = EncodeLabels(qname);
        int anCount = (cnameTarget is not null ? 1 : 0) + (ipv4 is not null ? 1 : 0);
        var pkt = new List<byte>
        {
            req[0], req[1], 0x81, 0x80, 0x00, 0x01, 0x00, (byte)anCount, 0x00, 0x00, 0x00, 0x00
        };
        pkt.AddRange(q);
        pkt.AddRange([0x00, 0x01, 0x00, 0x01]);

        if (cnameTarget is not null)
        {
            var rdata = EncodeLabels(cnameTarget);
            pkt.AddRange([0xC0, 0x0C, 0x00, 0x05, 0x00, 0x01, 0x00, 0x00, 0x00, 0x3C]);
            pkt.Add((byte)((rdata.Length >> 8) & 0xFF));
            pkt.Add((byte)(rdata.Length & 0xFF));
            pkt.AddRange(rdata);
        }

        if (ipv4 is not null)
        {
            pkt.AddRange([0xC0, 0x0C, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0x00, 0x3C, 0x00, 0x04]);
            pkt.AddRange(ipv4);
        }

        return pkt.ToArray();
    }

    private static byte[] BuildSyntheticAaaaResponse(byte[] req, string qname, string ipv6)
    {
        var q = EncodeLabels(qname);
        var ipBytes = IPAddress.Parse(ipv6).GetAddressBytes();
        var pkt = new List<byte>
        {
            req[0], req[1], 0x81, 0x80, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00
        };
        pkt.AddRange(q);
        pkt.AddRange([0x00, 0x1C, 0x00, 0x01]); // QTYPE=AAAA (28), QCLASS=IN
        pkt.AddRange([0xC0, 0x0C, 0x00, 0x1C, 0x00, 0x01, 0x00, 0x00, 0x00, 0x3C, 0x00, 0x10]);
        pkt.AddRange(ipBytes);
        return pkt.ToArray();
    }

    private static byte[] MockUpstreamResponder(byte[] req)
    {
        var (domain, qtype, _) = DnsEngine.ParseQuestion(req);
        return (domain, qtype) switch
        {
            // Allowed Israeli / Kosher domains
            ("dirshu.co.il", 1) => BuildSyntheticAResponse(req, domain, null, [104, 21, 55, 10]),
            ("dirshu.co.il", 28) => BuildSyntheticAaaaResponse(req, domain, "2606:4700:4700::1111"),
            ("gov.il", 1) => BuildSyntheticAResponse(req, domain, null, [147, 237, 72, 100]),
            ("gov.il", 28) => BuildSyntheticAaaaResponse(req, domain, "2606:4700:4700::1001"),

            // Legitimate Hebrew IDNs
            ("xn--9dbdkw.co.il", 1) => BuildSyntheticAResponse(req, domain, null, [104, 21, 55, 20]),
            ("xn--5dbhl7b.xn--4dbrk0ce", 1) => BuildSyntheticAResponse(req, domain, null, [104, 21, 55, 21]),

            // CNAME cloaking response -> points to blocked tiktok.com
            ("metrics.news.co.il", 1) => BuildSyntheticAResponse(req, domain, "tracker.tiktok.com", [104, 21, 10, 2]),

            // IPv4 DNS rebinding responses
            ("rebind-192.example", 1) => BuildSyntheticAResponse(req, domain, null, [192, 168, 1, 1]),
            ("rebind-10.example", 1) => BuildSyntheticAResponse(req, domain, null, [10, 0, 0, 5]),

            // IPv6 DNS rebinding responses
            ("rebind6-loopback.example", 28) => BuildSyntheticAaaaResponse(req, domain, "::1"),
            ("rebind6-ula.example", 28) => BuildSyntheticAaaaResponse(req, domain, "fc00::1"),
            ("rebind6-linklocal.example", 28) => BuildSyntheticAaaaResponse(req, domain, "fe80::1"),

            // Critical recovery domain
            ("shomer.app", 1) => BuildSyntheticAResponse(req, domain, null, [216, 24, 57, 1]),

            // Default clean public response
            (_, 28) => BuildSyntheticAaaaResponse(req, domain, "2606:4700:4700::1111"),
            _ => BuildSyntheticAResponse(req, domain, null, [93, 184, 216, 34])
        };
    }

    private static async Task<(byte[] Response, double ElapsedMs)> SendUdpQueryAsync(
        int port,
        byte[] query,
        bool useIpv6)
    {
        using var client = useIpv6 ? new UdpClient(AddressFamily.InterNetworkV6) : new UdpClient(AddressFamily.InterNetwork);
        var endpoint = useIpv6
            ? new IPEndPoint(IPAddress.IPv6Loopback, port)
            : new IPEndPoint(IPAddress.Loopback, port);

        var sw = Stopwatch.StartNew();
        await client.SendAsync(query, query.Length, endpoint);
        using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(5));
        var recv = await client.ReceiveAsync(cts.Token);
        sw.Stop();
        return (recv.Buffer, sw.Elapsed.TotalMilliseconds);
    }

    private static double Percentile(List<double> sortedValues, double percentile)
    {
        if (sortedValues.Count == 0) return 0;
        int idx = (int)Math.Ceiling(percentile * sortedValues.Count) - 1;
        idx = Math.Clamp(idx, 0, sortedValues.Count - 1);
        return sortedValues[idx];
    }

    [Fact]
    public async Task ConcurrentIpv4AndIpv6_200QueryStressWithMidFlightAtomicBlocklistSwaps()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState
        {
            Level = "kosher",
            EnforceSafeSearch = true
        });
        engine.SwapSyncedBlocklistDomains(["porn-test.example", "swap-init-0.example", "swap-init-1.example"]);

        engine.UpstreamForwarderOverride = (req, _, _) =>
            Task.FromResult<byte[]?>(MockUpstreamResponder(req));

        var logEvents = new ConcurrentBag<string>();
        engine.OnLog += (_, msg) => logEvents.Add(msg);

        int port = NextSafeHighPort();
        engine.StartOnPort(port);

        Assert.True(engine.IsRunning);
        Assert.True(engine.ListeningPort >= 15385);
        Assert.True(await engine.VerifySelfQueryAsync(engine.ListeningPort));

        bool ipv6Available = Socket.OSSupportsIPv6 && engine.IsIpv6Running;
        if (ipv6Available)
        {
            Assert.True(await engine.VerifySelfQueryIpv6Async(engine.ListeningPort));
        }

        // Warmup JIT & socket paths before measuring latency
        _ = await SendUdpQueryAsync(engine.ListeningPort, BuildQuery(0x0001, "tiktok.com", 1), false);
        _ = await SendUdpQueryAsync(engine.ListeningPort, BuildQuery(0x0002, "dirshu.co.il", 1), false);
        if (ipv6Available)
        {
            _ = await SendUdpQueryAsync(engine.ListeningPort, BuildQuery(0x0003, "tiktok.com", 1), true);
        }

        // Build 200 mixed DNS queries covering every required security & policy vector
        var templateCases = new StressCase[]
        {
            // Blocked domains (local fast path)
            new("tiktok.com", 1, QueryExpectation.BlockedNxDomain, true),
            new("instagram.com", 1, QueryExpectation.BlockedNxDomain, true),
            new("porn-test.example", 1, QueryExpectation.BlockedNxDomain, true),

            // Allowed Israeli / Kosher domains
            new("dirshu.co.il", 1, QueryExpectation.AllowedPublicIp, false),
            new("gov.il", 1, QueryExpectation.AllowedPublicIp, false),

            // CNAME cloaking response
            new("metrics.news.co.il", 1, QueryExpectation.BlockedNxDomain, false),

            // IPv4 DNS rebinding responses
            new("rebind-192.example", 1, QueryExpectation.BlockedNxDomain, false),
            new("rebind-10.example", 1, QueryExpectation.BlockedNxDomain, false),

            // IPv6 DNS rebinding responses
            new("rebind6-loopback.example", 28, QueryExpectation.BlockedNxDomain, false),
            new("rebind6-ula.example", 28, QueryExpectation.BlockedNxDomain, false),
            new("rebind6-linklocal.example", 28, QueryExpectation.BlockedNxDomain, false),

            // RFC 3492 Punycode homograph (blocked) + legitimate Hebrew IDNs (allowed)
            new("xn--80ak6aa92e.com", 1, QueryExpectation.BlockedNxDomain, true),
            new("xn--9dbdkw.co.il", 1, QueryExpectation.AllowedPublicIp, false),
            new("xn--5dbhl7b.xn--4dbrk0ce", 1, QueryExpectation.AllowedPublicIp, false),

            // SafeSearch VIP + Type 64/65 NODATA
            new("www.google.com", 1, QueryExpectation.SafeSearchGoogleVip, false),
            new("www.bing.com", 1, QueryExpectation.SafeSearchBingVip, false),
            new("www.google.com", 64, QueryExpectation.SafeSearchNoData, false),
            new("www.google.com", 65, QueryExpectation.SafeSearchNoData, false),
            new("www.bing.com", 65, QueryExpectation.SafeSearchNoData, false),

            // Critical recovery host (never blockable even during adversarial blocklist swaps)
            new("shomer.app", 1, QueryExpectation.AllowedPublicIp, false),
        };

        const int totalQueries = 200;
        var swapStopCts = new CancellationTokenSource();
        int swapCount = 0;

        // Simultaneous mid-flight SwapSyncedBlocklistDomains(...) running continuously during the 200-query burst
        var swapperTask = Task.Run(() =>
        {
            int iter = 0;
            while (!swapStopCts.IsCancellationRequested && iter < 200)
            {
                var domains = new List<string>(105)
                {
                    "porn-test.example",
                    "shomer.app", // Must ALWAYS be stripped by CriticalRecoveryDomains guard
                    "shomer-plus.onrender.com"
                };
                for (int d = 0; d < 100; d++)
                {
                    domains.Add($"pack-{iter % 5}-{d}.blocked-sim.example");
                }
                int count = engine.SwapSyncedBlocklistDomains(domains);
                Assert.Equal(101, count); // porn-test.example + 100 pack domains; 2 critical recovery hosts stripped
                Interlocked.Increment(ref swapCount);
                iter++;
            }
        });

        var concurrentLocalBlockLatencies = new ConcurrentBag<double>();
        var queryTasks = new Task[totalQueries];

        for (int i = 0; i < totalQueries; i++)
        {
            int idx = i;
            var testCase = templateCases[idx % templateCases.Length];
            bool useIpv6 = ipv6Available && (idx % 2 == 1);
            ushort txId = (ushort)(0x1000 + idx);

            queryTasks[idx] = Task.Run(async () =>
            {
                var query = BuildQuery(txId, testCase.Domain, testCase.QType);
                var (resp, elapsedMs) = await SendUdpQueryAsync(engine.ListeningPort, query, useIpv6);

                Assert.True(resp.Length >= 12, $"Short DNS response for {testCase.Domain}");
                Assert.Equal((byte)(txId >> 8), resp[0]);
                Assert.Equal((byte)(txId & 0xFF), resp[1]);
                Assert.Equal(0x80, resp[2] & 0x80); // QR=1

                int rcode = resp[3] & 0x0F;
                int anCount = (resp[6] << 8) | resp[7];

                switch (testCase.Expected)
                {
                    case QueryExpectation.BlockedNxDomain:
                        Assert.Equal(3, rcode); // NXDOMAIN
                        if (testCase.IsLocalBlockPath)
                        {
                            concurrentLocalBlockLatencies.Add(elapsedMs);
                        }
                        break;

                    case QueryExpectation.AllowedPublicIp:
                        Assert.Equal(0, rcode); // NOERROR
                        Assert.True(anCount >= 1, $"Expected answer record for allowed domain {testCase.Domain}");
                        break;

                    case QueryExpectation.SafeSearchGoogleVip:
                        Assert.Equal(0, rcode);
                        Assert.Equal(1, anCount);
                        Assert.Equal(new byte[] { 216, 239, 38, 120 }, resp[^4..]);
                        break;

                    case QueryExpectation.SafeSearchBingVip:
                        Assert.Equal(0, rcode);
                        Assert.Equal(1, anCount);
                        Assert.Equal(new byte[] { 204, 79, 197, 220 }, resp[^4..]);
                        break;

                    case QueryExpectation.SafeSearchNoData:
                        Assert.Equal(0, rcode);
                        Assert.Equal(0, anCount);
                        break;
                }
            });
        }

        await Task.WhenAll(queryTasks);
        swapStopCts.Cancel();
        await swapperTask;

        Assert.True(swapCount > 0, "Expected at least one mid-flight SwapSyncedBlocklistDomains execution.");

        // Measure steady-state local block latency (IPv4 + IPv6) across 100 queries -> assert p95 < 5ms
        string[] localBlockedDomains = ["tiktok.com", "instagram.com", "porn-test.example", "xn--80ak6aa92e.com"];
        var steadyBlockLatencies = new List<double>(100);
        for (int i = 0; i < 100; i++)
        {
            string dom = localBlockedDomains[i % localBlockedDomains.Length];
            bool useIpv6 = ipv6Available && (i % 2 == 1);
            ushort txId = (ushort)(0x5000 + i);
            var (resp, elapsedMs) = await SendUdpQueryAsync(engine.ListeningPort, BuildQuery(txId, dom, 1), useIpv6);
            Assert.Equal(3, resp[3] & 0x0F);
            steadyBlockLatencies.Add(elapsedMs);
        }

        steadyBlockLatencies.Sort();
        double steadyP50 = Percentile(steadyBlockLatencies, 0.50);
        double steadyP95 = Percentile(steadyBlockLatencies, 0.95);
        double steadyP99 = Percentile(steadyBlockLatencies, 0.99);

        var burstSorted = concurrentLocalBlockLatencies.ToList();
        burstSorted.Sort();
        double burstP50 = Percentile(burstSorted, 0.50);
        double burstP95 = Percentile(burstSorted, 0.95);

        _output.WriteLine(
            $"[StressSim] 200 concurrent queries (IPv6={ipv6Available}), {swapCount} mid-flight atomic swaps, {logEvents.Count} log events");
        _output.WriteLine(
            $"[Latency] Steady local block (n=100): p50={steadyP50:F3}ms, p95={steadyP95:F3}ms, p99={steadyP99:F3}ms");
        _output.WriteLine(
            $"[Latency] 200-way burst local block (n={burstSorted.Count}): p50={burstP50:F3}ms, p95={burstP95:F3}ms");

        Assert.True(steadyP95 < 5.0, $"Expected local block p95 < 5.0ms, got {steadyP95:F3}ms");
    }

    [Fact]
    public async Task MidFlightBlocklistSwap_DoesNotAllowOrPoisonCacheForNewlyBlockedDomain()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "basic" });
        engine.SwapSyncedBlocklistDomains(["initial-blocked.example"]);

        var upstreamEntered = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var allowUpstreamFinish = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);

        engine.UpstreamForwarderOverride = async (req, _, _) =>
        {
            upstreamEntered.TrySetResult();
            await allowUpstreamFinish.Task;
            return BuildSyntheticAResponse(req, "race-target.example", null, [93, 184, 216, 34]);
        };

        engine.StartOnPort(NextSafeHighPort());

        // Start query BEFORE race-target.example is blocked
        var firstQueryTask = SendUdpQueryAsync(engine.ListeningPort, BuildQuery(0x3101, "race-target.example", 1), false);
        await upstreamEntered.Task.WaitAsync(TimeSpan.FromSeconds(3));

        // Mid-flight atomic swap adds race-target.example to the synced blocklist
        engine.SwapSyncedBlocklistDomains(["race-target.example"]);
        allowUpstreamFinish.TrySetResult();

        var (firstResp, _) = await firstQueryTask;
        Assert.Equal(3, firstResp[3] & 0x0F); // Post-swap epoch re-check blocks it immediately!

        // Subsequent query must also return NXDOMAIN (never poisoned cache)
        var (secondResp, _) = await SendUdpQueryAsync(engine.ListeningPort, BuildQuery(0x3102, "race-target.example", 1), false);
        Assert.Equal(3, secondResp[3] & 0x0F);
    }

    [Fact]
    public async Task MidFlightBlocklistSwap_DoesNotPoisonCacheForNewlyBlockedCnameTarget()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "basic" });
        engine.SwapSyncedBlocklistDomains(["other-domain.example"]);

        var upstreamEntered = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var allowUpstreamFinish = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        int upstreamCalls = 0;

        engine.UpstreamForwarderOverride = async (req, _, _) =>
        {
            int call = Interlocked.Increment(ref upstreamCalls);
            if (call == 1)
            {
                upstreamEntered.TrySetResult();
                await allowUpstreamFinish.Task;
            }
            return BuildSyntheticAResponse(req, "cloaked-race.example", "newly-blocked-tracker.example", [104, 21, 10, 2]);
        };

        engine.StartOnPort(NextSafeHighPort());

        var firstQueryTask = SendUdpQueryAsync(engine.ListeningPort, BuildQuery(0x3201, "cloaked-race.example", 1), false);
        await upstreamEntered.Task.WaitAsync(TimeSpan.FromSeconds(3));

        // Mid-flight swap blocks the CNAME target
        engine.SwapSyncedBlocklistDomains(["newly-blocked-tracker.example"]);
        allowUpstreamFinish.TrySetResult();

        var (firstResp, _) = await firstQueryTask;
        Assert.Equal(3, firstResp[3] & 0x0F); // CNAME uncloaking sees swapped blocklist

        // Second query must ALSO return NXDOMAIN (never served from a stale cache entry)
        var (secondResp, _) = await SendUdpQueryAsync(engine.ListeningPort, BuildQuery(0x3202, "cloaked-race.example", 1), false);
        Assert.Equal(3, secondResp[3] & 0x0F);
    }

    [Fact]
    public async Task ConcurrentAntiLockoutAndGuardianPinInvariants_ZeroRacesAndZeroHostImpact()
    {
        string precomputedHash = GuardianPinGate.HashPin("613770");
        var lockedState = new AppState
        {
            LockMode = GuardianPinGate.GuardianPinLockMode,
            GuardianPinHash = precomputedHash
        };

        const int workers = 32;
        var generatedHashes = new ConcurrentBag<string>();
        var tasks = new Task[workers];

        for (int i = 0; i < workers; i++)
        {
            int idx = i;
            tasks[idx] = Task.Run(() =>
            {
                // 1. GuardianPinGate concurrent invariants
                Assert.True(GuardianPinGate.VerifyPin("613770", precomputedHash));
                Assert.False(GuardianPinGate.VerifyPin($"999{idx:D3}", precomputedHash));
                Assert.True(GuardianPinGate.IsProtectedActionGated(lockedState, GuardianPinGate.ProtectedAction.DisableProtection));
                Assert.True(GuardianPinGate.IsProtectedActionGated(lockedState, GuardianPinGate.ProtectedAction.ExitApplication));
                // Anti-Lockout Contract: Emergency Network Reset is NEVER gated
                Assert.False(GuardianPinGate.IsProtectedActionGated(lockedState, GuardianPinGate.ProtectedAction.EmergencyNetworkReset));

                if (idx < 8)
                {
                    string h = GuardianPinGate.HashPin($"4829{idx}");
                    generatedHashes.Add(h);
                    Assert.True(GuardianPinGate.VerifyPin($"4829{idx}", h));
                }

                // 2. ServiceManagerOps concurrent pure command-spec invariants
                var installCmds = ServiceManagerOps.BuildInstallCommands(@"C:\Program Files\Shomer\Shomer.exe");
                Assert.Equal(5, installCmds.Count);
                Assert.All(installCmds, c => Assert.Equal("sc.exe", c.FileName));

                var uninstallCmds = ServiceManagerOps.BuildUninstallCommands();
                Assert.Equal(2, uninstallCmds.Count);
                Assert.Equal($"stop {ServiceManagerOps.ServiceName}", uninstallCmds[0].Arguments);
                Assert.Equal($"delete {ServiceManagerOps.ServiceName}", uninstallCmds[1].Arguments);

                Assert.Equal($"query {ServiceManagerOps.ServiceName}", ServiceManagerOps.BuildQueryCommand().Arguments);
                Assert.Throws<ArgumentException>(() => ServiceManagerOps.ValidateExePath(@"C:\Shomer\Shomer.exe & whoami"));

                // 3. InstallerOps concurrent firewall & Anti-Lockout teardown invariants
                var rules = InstallerOps.GetSystemLockFirewallRules();
                Assert.True(rules.Count >= 6);
                Assert.All(rules, r => Assert.StartsWith(InstallerOps.FirewallRulePrefix, r.DisplayName, StringComparison.Ordinal));
                Assert.Contains(rules, r => r.DisplayName == InstallerOps.DoTBlockRuleName && r.Protocol == "TCP" && r.RemotePort == 853);
                Assert.Contains(rules, r => r.DisplayName == InstallerOps.DoTBlockUdpRuleName && r.Protocol == "UDP" && r.RemotePort == 853);

                string applyScript = InstallerOps.BuildApplyFirewallRulesScript();
                string removeScript = InstallerOps.BuildRemoveAllShomerFirewallRulesScript();
                Assert.Contains("Remove-NetFirewallRule", removeScript, StringComparison.Ordinal);
                Assert.Contains("Shomer-*", removeScript, StringComparison.Ordinal);
                Assert.Contains("Shomer-Block-DoT-853", applyScript, StringComparison.Ordinal);

                Assert.Throws<InvalidOperationException>(() =>
                    InstallerOps.BuildFirewallRuleCommand(
                        new InstallerOps.FirewallRuleSpec("RogueRule", "Outbound", "TCP", 853, null, "Block")));
            });
        }

        await Task.WhenAll(tasks);

        // Verify all 8 concurrently generated PBKDF2 hashes have distinct random salts
        Assert.Equal(8, generatedHashes.Distinct(StringComparer.Ordinal).Count());
    }
}
