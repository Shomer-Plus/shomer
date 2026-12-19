using System.Net;
using System.Net.Sockets;
using System.Text;
using ShomerDesktop;
using Xunit;

namespace ShomerDesktop.Tests;

/// <summary>
/// Pure + Host-Safe Loopback tests verifying DnsSecurityInspector wiring inside DnsEngine (Issue #189).
/// Strictly uses ephemeral high loopback ports (15420+) and an injected upstream delegate —
/// NEVER touches port 53, host DNS, Windows Firewall, or Registry.
/// </summary>
public sealed class DnsEngineSecurityWiringTests
{
    private static int _nextPort = 15420;
    private static int NextSafeHighPort() => Interlocked.Increment(ref _nextPort);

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

    private static byte[] BuildQuery(string domain, ushort qtype = 1)
    {
        var pkt = new List<byte>
        {
            0x42, 0x24, 0x01, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00
        };
        pkt.AddRange(EncodeLabels(domain));
        pkt.AddRange([(byte)(qtype >> 8), (byte)(qtype & 0xFF), 0x00, 0x01]);
        return pkt.ToArray();
    }

    private static byte[] BuildSyntheticResponse(byte[] req, string qname, string? cnameTarget, byte[]? ipv4)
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

    private static async Task<byte[]> SendUdpQueryAsync(int port, byte[] query)
    {
        using var client = new UdpClient();
        await client.SendAsync(query, query.Length, new IPEndPoint(IPAddress.Loopback, port));
        using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(3));
        var recv = await client.ReceiveAsync(cts.Token);
        return recv.Buffer;
    }

    [Fact]
    public async Task Loopback_CnameCloakingTargetInBlocklist_ReturnsNxDomain()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "kosher" });
        engine.UpstreamForwarderOverride = (req, _, _) =>
            Task.FromResult<byte[]?>(BuildSyntheticResponse(req, "metrics.news.co.il", "tracker.tiktok.com", [104, 21, 10, 2]));

        var logs = new List<string>();
        engine.OnLog += (_, msg) => logs.Add(msg);
        engine.StartOnPort(NextSafeHighPort());

        var resp = await SendUdpQueryAsync(engine.ListeningPort, BuildQuery("metrics.news.co.il"));
        Assert.Equal(3, resp[3] & 0x0F); // NXDOMAIN
        Assert.Contains(logs, m => m.Contains("cname_cloaking", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task Loopback_DnsRebindingRfc1918AnswerForPublicDomain_ReturnsNxDomain()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "basic" });
        engine.UpstreamForwarderOverride = (req, _, _) =>
            Task.FromResult<byte[]?>(BuildSyntheticResponse(req, "rebind.example", null, [192, 168, 1, 1]));

        var logs = new List<string>();
        engine.OnLog += (_, msg) => logs.Add(msg);
        engine.StartOnPort(NextSafeHighPort());

        var resp = await SendUdpQueryAsync(engine.ListeningPort, BuildQuery("rebind.example"));
        Assert.Equal(3, resp[3] & 0x0F); // NXDOMAIN
        Assert.Contains(logs, m => m.Contains("dns_rebinding", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task Loopback_IdnHomographSpoof_ReturnsNxDomainWithoutCallingUpstream()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "basic" });
        bool upstreamCalled = false;
        engine.UpstreamForwarderOverride = (req, _, _) =>
        {
            upstreamCalled = true;
            return Task.FromResult<byte[]?>(BuildSyntheticResponse(req, "xn--pple-43d.google-login.com", null, [1, 2, 3, 4]));
        };

        var logs = new List<string>();
        engine.OnLog += (_, msg) => logs.Add(msg);
        engine.StartOnPort(NextSafeHighPort());

        var resp = await SendUdpQueryAsync(engine.ListeningPort, BuildQuery("xn--pple-43d.google-login.com"));
        Assert.Equal(3, resp[3] & 0x0F); // NXDOMAIN
        Assert.False(upstreamCalled);
        Assert.Contains(logs, m => m.Contains("idn_homograph", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task Loopback_CleanPublicDomainWithPublicIp_PassesThrough()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "kosher" });
        engine.UpstreamForwarderOverride = (req, _, _) =>
            Task.FromResult<byte[]?>(BuildSyntheticResponse(req, "dirshu.co.il", null, [104, 21, 55, 10]));
        engine.StartOnPort(NextSafeHighPort());

        var resp = await SendUdpQueryAsync(engine.ListeningPort, BuildQuery("dirshu.co.il"));
        Assert.Equal(0, resp[3] & 0x0F); // NOERROR
        Assert.Equal(1, resp[7]); // ANCOUNT=1
        Assert.Equal(new byte[] { 104, 21, 55, 10 }, resp[^4..]);
    }

    [Fact]
    public async Task Loopback_CustomAllowlistOverridesIdnHomographGuard()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState
        {
            Level = "kosher",
            CustomAllowlist = ["xn--pple-43d.google-login.com"]
        });
        engine.UpstreamForwarderOverride = (req, _, _) =>
            Task.FromResult<byte[]?>(BuildSyntheticResponse(req, "xn--pple-43d.google-login.com", null, [104, 21, 55, 10]));
        engine.StartOnPort(NextSafeHighPort());

        var resp = await SendUdpQueryAsync(engine.ListeningPort, BuildQuery("xn--pple-43d.google-login.com"));
        Assert.Equal(0, resp[3] & 0x0F); // NOERROR
        Assert.Equal(new byte[] { 104, 21, 55, 10 }, resp[^4..]);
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

    [Theory]
    [InlineData("::1")]
    [InlineData("fc00::1")]
    [InlineData("fe80::1")]
    [InlineData("::ffff:192.168.1.1")]
    public async Task Loopback_DnsRebindingIpv6AnswerForPublicDomain_ReturnsNxDomain(string privateIpv6)
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "basic" });
        engine.UpstreamForwarderOverride = (req, _, _) =>
            Task.FromResult<byte[]?>(BuildSyntheticAaaaResponse(req, "rebind6.example", privateIpv6));

        var logs = new List<string>();
        engine.OnLog += (_, msg) => logs.Add(msg);
        engine.StartOnPort(NextSafeHighPort());

        var resp = await SendUdpQueryAsync(engine.ListeningPort, BuildQuery("rebind6.example", qtype: 28));
        Assert.Equal(3, resp[3] & 0x0F); // NXDOMAIN
        Assert.Contains(logs, m => m.Contains("dns_rebinding", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task Loopback_CleanPublicDomainWithPublicIpv6_PassesThrough()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "kosher" });
        const string cloudflareIpv6 = "2606:4700:4700::1111";
        engine.UpstreamForwarderOverride = (req, _, _) =>
            Task.FromResult<byte[]?>(BuildSyntheticAaaaResponse(req, "dirshu.co.il", cloudflareIpv6));
        engine.StartOnPort(NextSafeHighPort());

        var resp = await SendUdpQueryAsync(engine.ListeningPort, BuildQuery("dirshu.co.il", qtype: 28));
        Assert.Equal(0, resp[3] & 0x0F); // NOERROR
        Assert.Equal(1, resp[7]); // ANCOUNT=1
        Assert.Equal(IPAddress.Parse(cloudflareIpv6).GetAddressBytes(), resp[^16..]);
    }
}
