using System.Text;
using ShomerDesktop;
using Xunit;

namespace ShomerDesktop.Tests;

public class DnsEnginePacketTests
{
    private static byte[] BuildQuery(string domain, ushort qtype = 1, byte flagsHigh = 0x01, ushort qdCount = 1)
    {
        using var ms = new MemoryStream();
        ms.Write([0x53, 0x48, flagsHigh, 0x00, (byte)(qdCount >> 8), (byte)(qdCount & 0xFF), 0, 0, 0, 0, 0, 0], 0, 12);
        foreach (var part in domain.Split('.', StringSplitOptions.RemoveEmptyEntries))
        {
            var b = Encoding.ASCII.GetBytes(part);
            ms.WriteByte((byte)b.Length);
            ms.Write(b, 0, b.Length);
        }
        ms.Write([0x00, (byte)(qtype >> 8), (byte)(qtype & 0xFF), 0x00, 0x01], 0, 5);
        return ms.ToArray();
    }

    [Fact]
    public void ParseQuestion_ValidARecord_ExtractsLowercaseDomainAndQType()
    {
        var pkt = BuildQuery("WWW.TikTok.COM", 1);
        var (domain, qtype, end) = DnsEngine.ParseQuestion(pkt);
        Assert.Equal("www.tiktok.com", domain);
        Assert.Equal((ushort)1, qtype);
        Assert.Equal(pkt.Length, end);
    }

    [Fact]
    public void ParseQuestion_ValidAAAARecord_ExtractsQType28()
    {
        var pkt = BuildQuery("google.co.il", 28);
        var (domain, qtype, _) = DnsEngine.ParseQuestion(pkt);
        Assert.Equal("google.co.il", domain);
        Assert.Equal((ushort)28, qtype);
    }

    [Fact]
    public void ParseQuestion_ValidHttpsType65_ExtractsQType65()
    {
        var pkt = BuildQuery("www.google.com", 65);
        var (domain, qtype, _) = DnsEngine.ParseQuestion(pkt);
        Assert.Equal("www.google.com", domain);
        Assert.Equal((ushort)65, qtype);
    }

    [Fact]
    public void ParseQuestion_RejectsDnsResponseWithQrBitSet()
    {
        var pkt = BuildQuery("example.com", 1, flagsHigh: 0x81);
        var (domain, qtype, _) = DnsEngine.ParseQuestion(pkt);
        Assert.Equal("", domain);
        Assert.Equal((ushort)0, qtype);
    }

    [Fact]
    public void ParseQuestion_RejectsZeroQdCount()
    {
        var pkt = BuildQuery("example.com", 1, qdCount: 0);
        var (domain, qtype, _) = DnsEngine.ParseQuestion(pkt);
        Assert.Equal("", domain);
        Assert.Equal((ushort)0, qtype);
    }

    [Fact]
    public void ParseQuestion_RejectsCompressionPointerInQuestion()
    {
        byte[] bad = [0x12, 0x34, 0x01, 0x00, 0x00, 0x01, 0, 0, 0, 0, 0, 0, 0xC0, 0x0C, 0, 1, 0, 1];
        var (domain, qtype, _) = DnsEngine.ParseQuestion(bad);
        Assert.Equal("", domain);
        Assert.Equal((ushort)0, qtype);
    }

    [Fact]
    public void ParseQuestion_RejectsShortBufferUnder17Bytes()
    {
        var (domain, qtype, _) = DnsEngine.ParseQuestion(new byte[12]);
        Assert.Equal("", domain);
        Assert.Equal((ushort)0, qtype);
    }

    [Fact]
    public void ParseQuestion_RejectsTruncatedQTypeOrQClass()
    {
        var full = BuildQuery("a.b", 1);
        var truncated = full[..^2]; // missing QCLASS
        var (domain, qtype, _) = DnsEngine.ParseQuestion(truncated);
        Assert.Equal("", domain);
        Assert.Equal((ushort)0, qtype);
    }

    [Fact]
    public void ParseQuestion_RejectsOversizedLabelLengthBeyondBuffer()
    {
        byte[] bad = [0x12, 0x34, 0x01, 0x00, 0x00, 0x01, 0, 0, 0, 0, 0, 0, 50, (byte)'a', (byte)'b', 0, 0, 1, 0, 1];
        var (domain, _, _) = DnsEngine.ParseQuestion(bad);
        Assert.Equal("", domain);
    }

    [Fact]
    public void BuildNxDomain_SetsQrRaRcode3AndTrimsTrailingEdnsOpt()
    {
        var query = BuildQuery("tiktok.com", 1);
        var withOpt = new byte[query.Length + 11];
        Array.Copy(query, withOpt, query.Length);
        withOpt[11] = 1; // ARCOUNT=1 (EDNS0 OPT)
        var (_, _, qEnd) = DnsEngine.ParseQuestion(withOpt);
        var nx = DnsEngine.BuildNxDomain(withOpt, qEnd);

        Assert.Equal(query.Length, nx.Length); // OPT trimmed cleanly
        Assert.Equal(0x80, nx[2] & 0x80); // QR=1
        Assert.Equal(3, nx[3] & 0x0F); // RCODE=3 (NXDOMAIN)
        Assert.Equal(0, nx[11]); // ARCOUNT=0
    }

    [Fact]
    public void BuildServFail_SetsQrAndRcode2()
    {
        var query = BuildQuery("example.com", 1);
        var sf = DnsEngine.BuildServFail(query);
        Assert.Equal(0x80, sf[2] & 0x80);
        Assert.Equal(2, sf[3] & 0x0F); // SERVFAIL
    }

    [Fact]
    public void BuildARecordResponse_EmbedsExactIpv4AndAnCount1()
    {
        var query = BuildQuery("www.google.com", 1);
        var (_, _, qEnd) = DnsEngine.ParseQuestion(query);
        byte[] vip = [216, 239, 38, 120];
        var resp = DnsEngine.BuildARecordResponse(query, qEnd, vip);
        Assert.Equal(1, resp[7]); // ANCOUNT=1
        Assert.Equal(vip, resp[^4..]);
    }

    [Fact]
    public void BuildDnsAQuery_ProducesParseableStandardQuery()
    {
        var q = DnsEngine.BuildDnsAQuery("shomer-health.local");
        var (domain, qtype, end) = DnsEngine.ParseQuestion(q);
        Assert.Equal("shomer-health.local", domain);
        Assert.Equal((ushort)1, qtype);
        Assert.Equal(q.Length, end);
    }

    [Theory]
    [InlineData("https://www.TikTok.com/video/123", "www.tiktok.com")]
    [InlineData("http://instagram.com:443/reels", "instagram.com")]
    [InlineData("*.youtube.com.", "youtube.com")]
    [InlineData("  SHOMER-PLUS.ONRENDER.COM.  ", "shomer-plus.onrender.com")]
    public void NormalizeDomain_StripsSchemePortWildcardAndTrailingDot(string input, string expected)
    {
        Assert.Equal(expected, DnsEngine.NormalizeDomain(input));
    }
}
