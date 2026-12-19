using System.Net;
using System.Net.Sockets;
using System.Text;

namespace ShomerDesktop;

/// <summary>
/// Pure DNS Security Inspector for Shomer+ Windows Client (ADR-0032 / Issue #189).
/// Mirrors NextDNS / AdGuardHome cybersecurity shields cleanly in C#:
/// - CNAME Uncloaking (checks every CNAME hop against blocklists)
/// - DNS Rebinding Shield (blocks private/loopback/link-local answers for public domains)
/// - IDN Homograph Guard (flags deceptive xn-- punycode spoofing)
/// </summary>
public static class DnsSecurityInspector
{
    private const ushort TypeA = 1;
    private const ushort TypeCname = 5;
    private const ushort TypeAaaa = 28;

    private static readonly string[] LocalSuffixes = [".local", ".lan", ".home", ".internal", ".localhost"];
    private static readonly string[] SuspiciousKeywords =
        ["paypal", "google", "apple", "microsoft", "bank", "leumi", "hapoalim", "whatsapp", "login", "verify", "secure"];

    public sealed record ResponseRecords(List<string> Cnames, List<string> Ipv4s, List<string> Ipv6s);
    public sealed record SecurityVerdict(bool Blocked, string Reason, string? MatchedValue = null);

    public static bool IsPrivateOrReservedIpv4(string ip)
    {
        var parts = ip.Split('.');
        if (parts.Length != 4) return false;
        if (!byte.TryParse(parts[0], out var a) || !byte.TryParse(parts[1], out var b) ||
            !byte.TryParse(parts[2], out _) || !byte.TryParse(parts[3], out _))
        {
            return false;
        }
        if (a == 0 || a == 10 || a == 127) return true;
        if (a == 169 && b == 254) return true;
        if (a == 172 && b >= 16 && b <= 31) return true;
        if (a == 192 && b == 168) return true;
        if (a == 100 && b >= 64 && b <= 127) return true;
        return false;
    }

    public static bool IsUnspecifiedIpv6(string ip)
    {
        if (!IPAddress.TryParse(ip?.Trim(), out var addr) ||
            addr.AddressFamily != AddressFamily.InterNetworkV6)
        {
            return false;
        }
        return addr.Equals(IPAddress.IPv6None);
    }

    public static bool IsPrivateOrReservedIpv6(string ip)
    {
        if (!IPAddress.TryParse(ip?.Trim(), out var addr) ||
            addr.AddressFamily != AddressFamily.InterNetworkV6)
        {
            return false;
        }

        byte[] b = addr.GetAddressBytes();
        if (b.Length != 16) return false;

        // :: (unspecified) and ::1 (loopback)
        bool first15Zero = true;
        for (int i = 0; i < 15; i++)
        {
            if (b[i] != 0)
            {
                first15Zero = false;
                break;
            }
        }
        if (first15Zero && (b[15] == 0 || b[15] == 1)) return true;

        // fc00::/7 (Unique Local Address — fc00:: through fdff::)
        if ((b[0] & 0xFE) == 0xFC) return true;

        // fe80::/10 (Link-local unicast — fe80:: through febf::)
        if (b[0] == 0xFE && (b[1] & 0xC0) == 0x80) return true;

        // ::ffff:0:0/96 (IPv4-mapped IPv6 — e.g. ::ffff:127.0.0.1, ::ffff:10.0.0.1, ::ffff:192.168.1.1)
        bool isIpv4Mapped = true;
        for (int i = 0; i < 10; i++)
        {
            if (b[i] != 0)
            {
                isIpv4Mapped = false;
                break;
            }
        }
        if (isIpv4Mapped && b[10] == 0xFF && b[11] == 0xFF)
        {
            string mappedIpv4 = $"{b[12]}.{b[13]}.{b[14]}.{b[15]}";
            return IsPrivateOrReservedIpv4(mappedIpv4);
        }

        return false;
    }

    public static bool IsSuspiciousIdnHomograph(string domain)
    {
        var cleaned = domain.Trim().TrimEnd('.').ToLowerInvariant();
        var labels = cleaned.Split('.');
        if (labels.Length < 2) return false;
        if (!labels.Any(l => l.StartsWith("xn--", StringComparison.Ordinal))) return false;
        return SuspiciousKeywords.Any(kw => cleaned.Contains(kw, StringComparison.Ordinal));
    }

    public static ResponseRecords ExtractResponseRecords(byte[] buf)
    {
        var cnames = new List<string>();
        var ipv4s = new List<string>();
        var ipv6s = new List<string>();

        if (buf.Length < 12 || (buf[2] & 0x80) == 0)
            return new ResponseRecords(cnames, ipv4s, ipv6s);

        int qdCount = (buf[4] << 8) | buf[5];
        int anCount = (buf[6] << 8) | buf[7];
        if (anCount == 0) return new ResponseRecords(cnames, ipv4s, ipv6s);

        int offset = 12;
        for (int i = 0; i < qdCount; i++)
        {
            if (!TryReadName(buf, offset, out _, out int next) || next + 4 > buf.Length)
                return new ResponseRecords(cnames, ipv4s, ipv6s);
            offset = next + 4;
        }

        for (int i = 0; i < anCount && offset < buf.Length; i++)
        {
            if (!TryReadName(buf, offset, out _, out int hdr) || hdr + 10 > buf.Length)
                break;
            ushort rtype = (ushort)((buf[hdr] << 8) | buf[hdr + 1]);
            int rdLen = (buf[hdr + 8] << 8) | buf[hdr + 9];
            int rdataStart = hdr + 10;
            int rdataEnd = rdataStart + rdLen;
            if (rdataEnd > buf.Length) break;

            if (rtype == TypeCname && TryReadName(buf, rdataStart, out var cname, out _) && !string.IsNullOrEmpty(cname))
            {
                cnames.Add(cname);
            }
            else if (rtype == TypeA && rdLen == 4)
            {
                ipv4s.Add($"{buf[rdataStart]}.{buf[rdataStart + 1]}.{buf[rdataStart + 2]}.{buf[rdataStart + 3]}");
            }
            else if (rtype == TypeAaaa && rdLen == 16)
            {
                var sb = new StringBuilder();
                for (int h = 0; h < 16; h += 2)
                {
                    if (h > 0) sb.Append(':');
                    sb.Append(((buf[rdataStart + h] << 8) | buf[rdataStart + h + 1]).ToString("x"));
                }
                ipv6s.Add(sb.ToString());
            }

            offset = rdataEnd;
        }

        return new ResponseRecords(cnames, ipv4s, ipv6s);
    }

    public static SecurityVerdict EvaluateResponse(
        string queryDomain,
        ResponseRecords records,
        Func<string, bool> isDomainBlocked)
    {
        foreach (var cname in records.Cnames)
        {
            if (isDomainBlocked(cname))
            {
                return new SecurityVerdict(true, "cname_cloaking", cname);
            }
        }

        var d = queryDomain.Trim().TrimEnd('.').ToLowerInvariant();
        bool isLocal = string.IsNullOrEmpty(d) || d == "localhost" || !d.Contains('.') ||
                       LocalSuffixes.Any(s => d.EndsWith(s, StringComparison.Ordinal));

        if (!isLocal)
        {
            foreach (var ip in records.Ipv4s)
            {
                if (ip != "0.0.0.0" && IsPrivateOrReservedIpv4(ip))
                {
                    return new SecurityVerdict(true, "dns_rebinding", ip);
                }
            }

            foreach (var ip in records.Ipv6s)
            {
                if (!IsUnspecifiedIpv6(ip) && IsPrivateOrReservedIpv6(ip))
                {
                    return new SecurityVerdict(true, "dns_rebinding", ip);
                }
            }
        }

        return new SecurityVerdict(false, "ok");
    }

    private static bool TryReadName(byte[] buf, int start, out string name, out int nextOffset)
    {
        var labels = new List<string>();
        int pos = start;
        bool jumped = false;
        nextOffset = start;
        int guard = 0;

        while (pos < buf.Length && guard++ < 128)
        {
            byte len = buf[pos];
            if (len == 0)
            {
                if (!jumped) nextOffset = pos + 1;
                name = string.Join('.', labels).ToLowerInvariant();
                return true;
            }
            if ((len & 0xC0) == 0xC0)
            {
                if (pos + 1 >= buf.Length) break;
                int ptr = ((len & 0x3F) << 8) | buf[pos + 1];
                if (ptr >= buf.Length) break;
                if (!jumped)
                {
                    nextOffset = pos + 2;
                    jumped = true;
                }
                pos = ptr;
                continue;
            }
            if (pos + 1 + len > buf.Length) break;
            labels.Add(Encoding.ASCII.GetString(buf, pos + 1, len));
            pos += 1 + len;
        }

        name = string.Empty;
        return false;
    }
}
