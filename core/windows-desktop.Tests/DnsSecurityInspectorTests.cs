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
}
