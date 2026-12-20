using System.Net;
using System.Text;
using Xunit;

namespace ShomerDesktop.Tests;

public sealed class DnsSecurityInspectorTests
{
    private static byte[] EncodeLabels(string domain)
    {
        var list = new List<byte>();
        foreach (var label in domain.Split('.'))
        {
            var bytes = Encoding.ASCII.GetBytes(label);
            list.Add((byte)bytes.Length);
            list.AddRange(bytes);
        }
        list.Add(0);
        return list.ToArray();
    }

    private static byte[] BuildSyntheticResponse(string qname, string? cnameTarget, byte[]? ipv4)
    {
        var q = EncodeLabels(qname);
        int anCount = (cnameTarget is not null ? 1 : 0) + (ipv4 is not null ? 1 : 0);
        var pkt = new List<byte>
        {
            0x12, 0x34, 0x81, 0x80, 0x00, 0x01, 0x00, (byte)anCount, 0x00, 0x00, 0x00, 0x00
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

    [Fact]
    public void BlocksCnameCloakingWhenTargetHitsBlocklist()
    {
        var wire = BuildSyntheticResponse("metrics.news.co.il", "tracker.blocked-adult.example", [104, 21, 10, 2]);
        var records = DnsSecurityInspector.ExtractResponseRecords(wire);
        var verdict = DnsSecurityInspector.EvaluateResponse(
            "metrics.news.co.il",
            records,
            d => d.EndsWith("blocked-adult.example", StringComparison.OrdinalIgnoreCase));

        Assert.True(verdict.Blocked);
        Assert.Equal("cname_cloaking", verdict.Reason);
    }

    [Fact]
    public void BlocksDnsRebindingForPublicDomainsResolvingToRfc1918()
    {
        var wire = BuildSyntheticResponse("rebind.example", null, [192, 168, 1, 1]);
        var records = DnsSecurityInspector.ExtractResponseRecords(wire);
        var verdict = DnsSecurityInspector.EvaluateResponse("rebind.example", records, _ => false);

        Assert.True(verdict.Blocked);
        Assert.Equal("dns_rebinding", verdict.Reason);
    }

    [Fact]
    public void AllowsCleanIsraeliEssentialsAndFlagsIdnHomographs()
    {
        var wire = BuildSyntheticResponse("dirshu.co.il", null, [104, 21, 55, 10]);
        var records = DnsSecurityInspector.ExtractResponseRecords(wire);
        var verdict = DnsSecurityInspector.EvaluateResponse("dirshu.co.il", records, _ => false);

        Assert.False(verdict.Blocked);
        Assert.True(DnsSecurityInspector.IsSuspiciousIdnHomograph("xn--pple-43d.google-login.com"));
        Assert.False(DnsSecurityInspector.IsSuspiciousIdnHomograph("dirshu.co.il"));
    }

    private static byte[] BuildSyntheticAaaaResponse(string qname, string ipv6)
    {
        var q = EncodeLabels(qname);
        var ipBytes = IPAddress.Parse(ipv6).GetAddressBytes();
        var pkt = new List<byte>
        {
            0x12, 0x34, 0x81, 0x80, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00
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
    [InlineData("fd12:3456:789a::1")]
    [InlineData("fe80::1")]
    [InlineData("::ffff:127.0.0.1")]
    [InlineData("::ffff:10.0.0.1")]
    [InlineData("::ffff:192.168.1.1")]
    public void BlocksIpv6DnsRebindingForPublicDomains(string privateIpv6)
    {
        var wire = BuildSyntheticAaaaResponse("rebind6.example", privateIpv6);
        var records = DnsSecurityInspector.ExtractResponseRecords(wire);
        var verdict = DnsSecurityInspector.EvaluateResponse("rebind6.example", records, _ => false);

        Assert.Single(records.Ipv6s);
        Assert.True(verdict.Blocked);
        Assert.Equal("dns_rebinding", verdict.Reason);
    }

    [Fact]
    public void AllowsPublicIpv6AndUnspecifiedSinkhole()
    {
        var publicWire = BuildSyntheticAaaaResponse("cloudflare.com", "2606:4700:4700::1111");
        var publicRecords = DnsSecurityInspector.ExtractResponseRecords(publicWire);
        var publicVerdict = DnsSecurityInspector.EvaluateResponse("cloudflare.com", publicRecords, _ => false);

        Assert.Single(publicRecords.Ipv6s);
        Assert.False(publicVerdict.Blocked);
        Assert.False(DnsSecurityInspector.IsPrivateOrReservedIpv6("2606:4700:4700::1111"));

        var sinkholeWire = BuildSyntheticAaaaResponse("sinkholed.example", "::");
        var sinkholeRecords = DnsSecurityInspector.ExtractResponseRecords(sinkholeWire);
        var sinkholeVerdict = DnsSecurityInspector.EvaluateResponse("sinkholed.example", sinkholeRecords, _ => false);

        Assert.False(sinkholeVerdict.Blocked);
    }

    [Fact]
    public void DecodesRfc3492PunycodeLabelsAccurately()
    {
        Assert.True(DnsSecurityInspector.TryDecodePunycodeLabel("xn--80ak6aa92e", out var spoofedApple));
        Assert.Equal("аррӏе", spoofedApple);

        Assert.True(DnsSecurityInspector.TryDecodePunycodeLabel("xn--9dbdkw", out var hebrewChanoch));
        Assert.Equal("חנוך", hebrewChanoch);

        string shalomAscii = new System.Globalization.IdnMapping().GetAscii("שלום");
        Assert.True(DnsSecurityInspector.TryDecodePunycodeLabel(shalomAscii, out var hebrewShalom));
        Assert.Equal("שלום", hebrewShalom);
        Assert.False(DnsSecurityInspector.IsSuspiciousIdnHomograph($"{shalomAscii}.co.il"));

        Assert.True(DnsSecurityInspector.TryDecodePunycodeLabel("xn--4dbrk0ce", out var hebrewIsrael));
        Assert.Equal("ישראל", hebrewIsrael);

        Assert.False(DnsSecurityInspector.TryDecodePunycodeLabel("xn--!!!invalid!!!", out _));
    }

    [Theory]
    [InlineData("xn--80ak6aa92e.com")]              // Whole-script Cyrillic confusable spoofing ("аррӏе.com")
    [InlineData("xn--pple-43d.com")]                // Mixed-script Cyrillic 'а' + Latin "pple"
    [InlineData("xn--pple-43d.google-login.com")]   // Mixed-script label in subdomain
    [InlineData("xn--ggle-35da.com")]               // Mixed-script confusable
    [InlineData("xn--mxa.com")]                     // Whole-script Greek confusable ('α')
    [InlineData("xn--!!!bad.com")]                  // Malformed Punycode
    public void BlocksPunycodeIdnHomographSpoofing(string suspiciousDomain)
    {
        Assert.True(DnsSecurityInspector.IsSuspiciousIdnHomograph(suspiciousDomain));
    }

    [Theory]
    [InlineData("xn--9dbdkw.co.il")]                // Legitimate Hebrew IDN ("שלום.co.il")
    [InlineData("xn--5dbhl7b.xn--4dbrk0ce")]        // Legitimate Hebrew IDN ("שומר.ישראל")
    [InlineData("xn--mgbh0fb.com")]                 // Legitimate Arabic IDN ("مثال.com")
    [InlineData("xn--fsqu00a.com")]                 // Legitimate CJK IDN ("例子.com")
    [InlineData("xn--d1acpjx3f.xn--p1ai")]          // Legitimate non-confusable Cyrillic IDN ("яндекс.рф")
    [InlineData("dirshu.co.il")]                    // Plain ASCII domain
    public void AllowsLegitimateSingleScriptIdnsAndAsciiDomains(string legitimateDomain)
    {
        Assert.False(DnsSecurityInspector.IsSuspiciousIdnHomograph(legitimateDomain));
    }
}
