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

    // RFC 3492 Bootstring / Punycode parameters
    private const int PunycodeBase = 36;
    private const int PunycodeTMin = 1;
    private const int PunycodeTMax = 26;
    private const int PunycodeSkew = 38;
    private const int PunycodeDamp = 700;
    private const int PunycodeInitialBias = 72;
    private const int PunycodeInitialN = 128;

    // Cyrillic letters that visually spoof Latin characters (e.g. xn--80ak6aa92e.com -> аррӏе.com)
    private static readonly HashSet<int> CyrillicLatinConfusables =
    [
        0x0430, // а -> a
        0x0432, // в -> b
        0x0435, // е -> e
        0x043A, // к -> k
        0x043C, // м -> m
        0x043D, // н -> h
        0x043E, // о -> o
        0x043F, // п -> n
        0x0440, // р -> p
        0x0441, // с -> c
        0x0442, // т -> t
        0x0443, // у -> y
        0x0445, // х -> x
        0x0455, // ѕ -> s
        0x0456, // і -> i
        0x0458, // ј -> j
        0x04BB, // һ -> h
        0x04CF, // ӏ -> l (palochka, used in xn--80ak6aa92e)
        0x04C0, // Ӏ -> I
        0x04AE, // Ү -> Y
        0x04AF, // ү -> y
        0x0475, // ѵ -> v
        0x0501, // ԁ -> d
        0x051B, // ԛ -> q
        0x051D, // ԝ -> w
    ];

    // Greek letters that visually spoof Latin characters
    private static readonly HashSet<int> GreekLatinConfusables =
    [
        0x03B1, // α -> a
        0x03B2, // β -> b
        0x03B5, // ε -> e
        0x03B7, // η -> n
        0x03B9, // ι -> i
        0x03BA, // κ -> k
        0x03BD, // ν -> v
        0x03BF, // ο -> o
        0x03C1, // ρ -> p
        0x03C2, // ς -> c
        0x03C4, // τ -> t
        0x03C5, // υ -> u
        0x03C7, // χ -> x
    ];

    private enum LabelScript
    {
        Common,
        Latin,
        Cyrillic,
        Greek,
        Hebrew,
        Arabic,
        Cjk,
        Other
    }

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
        if (a >= 224) return true; // Multicast (224.0.0.0/4) & Reserved (240.0.0.0/4)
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

        // fe80::/10 (Link-local unicast) & fec0::/10 (Deprecated site-local) & ff00::/8 (Multicast)
        if (b[0] == 0xFE && ((b[1] & 0xC0) == 0x80 || (b[1] & 0xC0) == 0xC0)) return true;
        if (b[0] == 0xFF) return true;

        // 64:ff9b::/96 (RFC 6052 NAT64 well-known prefix embedding private IPv4)
        if (b[0] == 0x00 && b[1] == 0x64 && b[2] == 0xFF && b[3] == 0x9B &&
            b[4] == 0 && b[5] == 0 && b[6] == 0 && b[7] == 0 &&
            b[8] == 0 && b[9] == 0 && b[10] == 0 && b[11] == 0)
        {
            string nat64Ipv4 = $"{b[12]}.{b[13]}.{b[14]}.{b[15]}";
            return IsPrivateOrReservedIpv4(nat64Ipv4);
        }

        // ::/96 (IPv4-compatible IPv6, e.g. ::127.0.0.1) & ::ffff:0:0/96 (IPv4-mapped IPv6)
        bool first10Zero = true;
        for (int i = 0; i < 10; i++)
        {
            if (b[i] != 0)
            {
                first10Zero = false;
                break;
            }
        }
        if (first10Zero && ((b[10] == 0xFF && b[11] == 0xFF) || (b[10] == 0x00 && b[11] == 0x00)))
        {
            string mappedIpv4 = $"{b[12]}.{b[13]}.{b[14]}.{b[15]}";
            return IsPrivateOrReservedIpv4(mappedIpv4);
        }

        return false;
    }

    /// <summary>
    /// Decodes a single DNS label using RFC 3492 Punycode if it begins with "xn--".
    /// Returns true for valid ASCII or valid Punycode labels; returns false for malformed Punycode.
    /// </summary>
    public static bool TryDecodePunycodeLabel(string label, out string decoded)
    {
        decoded = string.Empty;
        if (string.IsNullOrEmpty(label))
        {
            return false;
        }

        string lower = label.ToLowerInvariant();
        if (!lower.StartsWith("xn--", StringComparison.Ordinal))
        {
            decoded = lower;
            return true;
        }

        string input = lower[4..];
        if (input.Length == 0)
        {
            return false;
        }

        var output = new List<int>();
        int delimIdx = input.LastIndexOf('-');
        int pos = 0;

        if (delimIdx >= 0)
        {
            for (int j = 0; j < delimIdx; j++)
            {
                char ch = input[j];
                if (ch >= 0x80) return false;
                output.Add(ch);
            }
            pos = delimIdx + 1;
        }

        int n = PunycodeInitialN;
        int i = 0;
        int bias = PunycodeInitialBias;

        while (pos < input.Length)
        {
            int oldi = i;
            int w = 1;

            for (int k = PunycodeBase; ; k += PunycodeBase)
            {
                if (pos >= input.Length) return false;
                int digit = DecodePunycodeDigit(input[pos++]);
                if (digit < 0) return false;

                if (digit > (int.MaxValue - i) / w) return false;
                i += digit * w;

                int t = k <= bias ? PunycodeTMin : (k >= bias + PunycodeTMax ? PunycodeTMax : k - bias);
                if (digit < t) break;

                int factor = PunycodeBase - t;
                if (w > int.MaxValue / factor) return false;
                w *= factor;
            }

            int outLenPlus1 = output.Count + 1;
            bias = AdaptPunycodeBias(i - oldi, outLenPlus1, oldi == 0);

            int deltaN = i / outLenPlus1;
            if (deltaN > int.MaxValue - n) return false;
            n += deltaN;
            i %= outLenPlus1;

            if (n < 0x80 || n > 0x10FFFF || (n >= 0xD800 && n <= 0xDFFF))
            {
                return false;
            }

            output.Insert(i, n);
            i++;
        }

        var sb = new StringBuilder(output.Count);
        foreach (int cp in output)
        {
            sb.Append(new Rune(cp).ToString());
        }

        decoded = sb.ToString();
        return true;
    }

    private static int DecodePunycodeDigit(char c) => c switch
    {
        >= 'a' and <= 'z' => c - 'a',
        >= 'A' and <= 'Z' => c - 'A',
        >= '0' and <= '9' => c - '0' + 26,
        _ => -1
    };

    private static int AdaptPunycodeBias(int delta, int numPoints, bool firstTime)
    {
        delta = firstTime ? delta / PunycodeDamp : delta / 2;
        delta += delta / numPoints;

        int k = 0;
        int threshold = ((PunycodeBase - PunycodeTMin) * PunycodeTMax) / 2;
        while (delta > threshold)
        {
            delta /= PunycodeBase - PunycodeTMin;
            k += PunycodeBase;
        }

        return k + (((PunycodeBase - PunycodeTMin + 1) * delta) / (delta + PunycodeSkew));
    }

    private static LabelScript ClassifyRune(Rune r)
    {
        int cp = r.Value;
        if ((cp >= '0' && cp <= '9') || cp == '-')
            return LabelScript.Common;

        if ((cp >= 'a' && cp <= 'z') || (cp >= 'A' && cp <= 'Z') ||
            (cp >= 0x00C0 && cp <= 0x024F) || (cp >= 0x1E00 && cp <= 0x1EFF))
            return LabelScript.Latin;

        if ((cp >= 0x0400 && cp <= 0x052F) || (cp >= 0x2DE0 && cp <= 0x2DFF) || (cp >= 0xA640 && cp <= 0xA69F))
            return LabelScript.Cyrillic;

        if ((cp >= 0x0370 && cp <= 0x03FF) || (cp >= 0x1F00 && cp <= 0x1FFF))
            return LabelScript.Greek;

        if (cp >= 0x0590 && cp <= 0x05FF)
            return LabelScript.Hebrew;

        if ((cp >= 0x0600 && cp <= 0x06FF) || (cp >= 0x0750 && cp <= 0x077F) || (cp >= 0x08A0 && cp <= 0x08FF))
            return LabelScript.Arabic;

        if ((cp >= 0x4E00 && cp <= 0x9FFF) || (cp >= 0x3400 && cp <= 0x4DBF) ||
            (cp >= 0x3040 && cp <= 0x30FF) || (cp >= 0xAC00 && cp <= 0xD7AF))
            return LabelScript.Cjk;

        return LabelScript.Other;
    }

    private static bool IsInvisibleOrBidiControl(int cp) =>
        (cp >= 0x200B && cp <= 0x200F) ||
        (cp >= 0x202A && cp <= 0x202E) ||
        (cp >= 0x2066 && cp <= 0x2069) ||
        cp == 0xFEFF ||
        cp == 0x00AD;

    /// <summary>
    /// Full RFC 3492 Punycode IDN Homograph Guard (#56):
    /// Decodes xn-- labels and detects:
    /// 1. Malformed Punycode labels or invisible/bidi spoofing characters.
    /// 2. Mixed-script labels (e.g. Cyrillic/Greek/Hebrew mixed with Latin in the same label).
    /// 3. Whole-script Cyrillic or Greek confusable spoofing (e.g. xn--80ak6aa92e.com -> аррӏе.com).
    /// Allows legitimate single-script Hebrew, Arabic, and CJK IDNs (e.g. שלום.co.il).
    /// </summary>
    public static bool IsSuspiciousIdnHomograph(string domain)
    {
        if (string.IsNullOrWhiteSpace(domain)) return false;

        var cleaned = domain.Trim().TrimEnd('.').ToLowerInvariant();
        var labels = cleaned.Split('.', StringSplitOptions.RemoveEmptyEntries);
        if (labels.Length < 2) return false;

        foreach (var label in labels)
        {
            if (!label.StartsWith("xn--", StringComparison.Ordinal))
            {
                continue;
            }

            if (!TryDecodePunycodeLabel(label, out var decoded) || string.IsNullOrEmpty(decoded))
            {
                // Malformed xn-- label is suspicious
                return true;
            }

            var scripts = new HashSet<LabelScript>();
            int cyrillicCount = 0;
            int cyrillicConfusableCount = 0;
            int greekCount = 0;
            int greekConfusableCount = 0;

            foreach (var rune in decoded.EnumerateRunes())
            {
                if (IsInvisibleOrBidiControl(rune.Value))
                {
                    return true;
                }

                var script = ClassifyRune(rune);
                if (script != LabelScript.Common)
                {
                    scripts.Add(script);
                }

                if (script == LabelScript.Cyrillic)
                {
                    cyrillicCount++;
                    if (CyrillicLatinConfusables.Contains(rune.Value))
                    {
                        cyrillicConfusableCount++;
                    }
                }
                else if (script == LabelScript.Greek)
                {
                    greekCount++;
                    if (GreekLatinConfusables.Contains(rune.Value))
                    {
                        greekConfusableCount++;
                    }
                }
            }

            // Mixed scripts within a single IDN label (e.g. Cyrillic 'а' + Latin 'pple') -> homograph attack
            if (scripts.Count > 1)
            {
                return true;
            }

            // Whole-script Cyrillic confusable spoofing (e.g. аррӏе.com = xn--80ak6aa92e.com)
            if (cyrillicCount > 0 && cyrillicConfusableCount == cyrillicCount)
            {
                return true;
            }

            // Whole-script Greek confusable spoofing (e.g. αpple / οοο)
            if (greekCount > 0 && greekConfusableCount == greekCount)
            {
                return true;
            }
        }

        return false;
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
