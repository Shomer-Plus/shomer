using System.Net;
using System.Net.Sockets;
using System.Text;
using ShomerDesktop;
using Xunit;

namespace ShomerDesktop.Tests;

/**
 * Host-Safe Loopback UDP Tests (AGENTS.md compliant):
 * Strictly binds ephemeral high loopback ports (15360+) and NEVER touches port 53,
 * host DNS settings, Windows Firewall, or Registry.
 */
public class DnsEngineLoopbackTests
{
    private static int _nextPort = 15360;
    private static int NextSafeHighPort() => Interlocked.Increment(ref _nextPort);

    private static byte[] BuildQuery(string domain, ushort qtype = 1)
    {
        using var ms = new MemoryStream();
        ms.Write([0xAB, 0xCD, 0x01, 0x00, 0x00, 0x01, 0, 0, 0, 0, 0, 0], 0, 12);
        foreach (var part in domain.Split('.', StringSplitOptions.RemoveEmptyEntries))
        {
            var b = Encoding.ASCII.GetBytes(part);
            ms.WriteByte((byte)b.Length);
            ms.Write(b, 0, b.Length);
        }
        ms.Write([0x00, (byte)(qtype >> 8), (byte)(qtype & 0xFF), 0x00, 0x01], 0, 5);
        return ms.ToArray();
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
    public async Task StartOnHighPort_SelfQueryHealthCheckReturnsTrue()
    {
        using var engine = new DnsEngine();
        int port = NextSafeHighPort();
        engine.StartOnPort(port);
        Assert.True(engine.IsRunning);
        Assert.True(engine.ListeningPort >= 15360);

        bool healthy = await engine.VerifySelfQueryAsync(engine.ListeningPort);
        Assert.True(healthy);
    }

    [Fact]
    public async Task BlockedDomain_ReturnsImmediateNxDomainOverLoopback()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "kosher" });
        engine.StartOnPort(NextSafeHighPort());

        var resp = await SendUdpQueryAsync(engine.ListeningPort, BuildQuery("tiktok.com", 1));
        Assert.Equal(0xAB, resp[0]);
        Assert.Equal(0xCD, resp[1]);
        Assert.Equal(0x80, resp[2] & 0x80); // QR=1
        Assert.Equal(3, resp[3] & 0x0F); // RCODE=3 (NXDOMAIN)
    }

    [Fact]
    public async Task GoogleSafeSearch_ARecordReturnsForceSafeSearchVip()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "family", EnforceSafeSearch = true });
        engine.StartOnPort(NextSafeHighPort());

        var resp = await SendUdpQueryAsync(engine.ListeningPort, BuildQuery("www.google.com", 1));
        Assert.Equal(0, resp[3] & 0x0F); // NOERROR
        Assert.Equal(1, resp[7]); // ANCOUNT=1
        Assert.Equal(new byte[] { 216, 239, 38, 120 }, resp[^4..]);
    }

    [Fact]
    public async Task GoogleSafeSearch_HttpsType65ReturnsNoData()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "family", EnforceSafeSearch = true });
        engine.StartOnPort(NextSafeHighPort());

        var resp = await SendUdpQueryAsync(engine.ListeningPort, BuildQuery("www.google.com", 65));
        Assert.Equal(0, resp[3] & 0x0F); // NOERROR
        Assert.Equal(0, resp[7]); // ANCOUNT=0 (NODATA)
    }

    [Fact]
    public async Task GoogleSafeSearch_AAAARecordReturnsNoData()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "family", EnforceSafeSearch = true });
        engine.StartOnPort(NextSafeHighPort());

        var resp = await SendUdpQueryAsync(engine.ListeningPort, BuildQuery("www.google.co.il", 28));
        Assert.Equal(0, resp[3] & 0x0F); // NOERROR
        Assert.Equal(0, resp[7]); // ANCOUNT=0 (NODATA)
    }

    [Fact]
    public async Task BingSafeSearch_ARecordReturnsStrictBingVip()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "family", EnforceSafeSearch = true });
        engine.StartOnPort(NextSafeHighPort());

        var resp = await SendUdpQueryAsync(engine.ListeningPort, BuildQuery("www.bing.com", 1));
        Assert.Equal(1, resp[7]);
        Assert.Equal(new byte[] { 204, 79, 197, 220 }, resp[^4..]);
    }

    [Fact]
    public async Task BlockGoogleImages_BlocksImagesGoogleComOverLoopback()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "family", BlockGoogleImages = true });
        engine.StartOnPort(NextSafeHighPort());

        var resp = await SendUdpQueryAsync(engine.ListeningPort, BuildQuery("images.google.com", 1));
        Assert.Equal(3, resp[3] & 0x0F); // NXDOMAIN
    }

    [Fact]
    public async Task DohCanaryDomain_ReturnsNxDomainOverLoopback()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "basic" });
        engine.StartOnPort(NextSafeHighPort());

        var resp = await SendUdpQueryAsync(engine.ListeningPort, BuildQuery("use-application-dns.net", 1));
        Assert.Equal(3, resp[3] & 0x0F); // NXDOMAIN
    }

    [Fact]
    public void Stop_ResetsIsRunningAndListeningPortToZero()
    {
        using var engine = new DnsEngine();
        engine.StartOnPort(NextSafeHighPort());
        Assert.True(engine.IsRunning);
        engine.Stop();
        Assert.False(engine.IsRunning);
        Assert.Equal(0, engine.ListeningPort);
    }

    [Fact]
    public async Task VerifySelfQueryAsync_ReturnsFalseOnInvalidPort()
    {
        using var engine = new DnsEngine();
        Assert.False(await engine.VerifySelfQueryAsync(0));
        Assert.False(await engine.VerifySelfQueryIpv6Async(0));
    }

    [Fact]
    public async Task Ipv6LoopbackListener_RespondsToHealthBlockedAndSafeSearchQueriesOnHighPort()
    {
        if (!Socket.OSSupportsIPv6) return;

        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "kosher", EnforceSafeSearch = true });
        int highPort = Math.Max(15370, NextSafeHighPort() + 10);
        engine.StartOnPort(highPort);

        Assert.True(engine.IsRunning);
        Assert.True(engine.ListeningPort >= 15370);
        Assert.True(engine.IsIpv6Running);

        // 1. Live self-query over [::1]
        Assert.True(await engine.VerifySelfQueryIpv6Async(engine.ListeningPort));

        // 2. Blocked domain over [::1] returns NXDOMAIN
        using var client = new UdpClient(AddressFamily.InterNetworkV6);
        var blockedQuery = BuildQuery("tiktok.com", 1);
        await client.SendAsync(blockedQuery, blockedQuery.Length, new IPEndPoint(IPAddress.IPv6Loopback, engine.ListeningPort));
        using var cts1 = new CancellationTokenSource(TimeSpan.FromSeconds(3));
        var blockedResp = (await client.ReceiveAsync(cts1.Token)).Buffer;
        Assert.Equal(3, blockedResp[3] & 0x0F); // NXDOMAIN

        // 3. SafeSearch over [::1] returns ForceSafeSearch VIP
        var googleQuery = BuildQuery("www.google.com", 1);
        await client.SendAsync(googleQuery, googleQuery.Length, new IPEndPoint(IPAddress.IPv6Loopback, engine.ListeningPort));
        using var cts2 = new CancellationTokenSource(TimeSpan.FromSeconds(3));
        var googleResp = (await client.ReceiveAsync(cts2.Token)).Buffer;
        Assert.Equal(0, googleResp[3] & 0x0F); // NOERROR
        Assert.Equal(new byte[] { 216, 239, 38, 120 }, googleResp[^4..]);

        engine.Stop();
        Assert.False(engine.IsIpv6Running);
    }
}
