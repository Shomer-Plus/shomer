using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Sockets;
using System.Text;

namespace ShomerDesktop;

public sealed class DnsEngine : IDisposable
{
    private const int SIO_UDP_CONNRESET = -1744830452;
    private const int MaxCacheEntries = 10_000;
    private const int MinCacheTtlSeconds = 30;
    private const int MaxCacheTtlSeconds = 300;
    private const int DefaultCacheTtlSeconds = 120;

    private sealed record CacheEntry(byte[] Payload, long ExpiresAtTicks);

    private UdpClient? _udp;
    private UdpClient? _udpV6;
    private CancellationTokenSource? _cts;
    private HashSet<string> _blocked = new(StringComparer.OrdinalIgnoreCase);
    private HashSet<string> _allowed = new(StringComparer.OrdinalIgnoreCase);
    private HashSet<string> _allowlistOnlyAllowed = new(StringComparer.OrdinalIgnoreCase);
    private HashSet<string> _syncedPackDomains = new(StringComparer.OrdinalIgnoreCase);
    private readonly ConcurrentDictionary<string, CacheEntry> _dnsCache = new(StringComparer.OrdinalIgnoreCase);
    private long _policyEpoch;
    private string[]? _ossListDomains;
    private bool _enforceSafeSearch = true;
    private bool _allowlistOnly = false;
    private string _level = "kosher";
    private readonly object _lock = new();
    private readonly SemaphoreSlim _inflightLimiter = new(256, 256);
    internal Func<byte[], string, CancellationToken, Task<byte[]?>>? UpstreamForwarderOverride { get; set; }

    private static readonly HttpClient DohHttp = new(new SocketsHttpHandler
    {
        PooledConnectionLifetime = TimeSpan.FromMinutes(5),
        ConnectTimeout = TimeSpan.FromSeconds(2),
    })
    {
        Timeout = TimeSpan.FromSeconds(3)
    };

    private static readonly Dictionary<string, string[]> AppDomains = new(StringComparer.OrdinalIgnoreCase)
    {
        ["whatsapp"] = ["whatsapp.com", "web.whatsapp.com", "whatsapp.net"],
        ["spotify"] = ["spotify.com", "scdn.co"],
        ["amazon"] = ["amazon.com", "amazon.co.uk"],
        ["slack"] = ["slack.com"],
        ["zoom"] = ["zoom.us"],
        ["notion"] = ["notion.so"],
        ["dropbox"] = ["dropbox.com"],
        ["wolt"] = ["wolt.com"],
    };

    private static readonly Dictionary<string, string[]> CategoryDomains = new(StringComparer.OrdinalIgnoreCase)
    {
        ["adult"] = [
            "pornhub.com", "xvideos.com", "xnxx.com", "xhamster.com", "onlyfans.com",
            "redtube.com", "youporn.com", "chaturbate.com", "brazzers.com", "spankbang.com",
            "eporner.com", "stripchat.com", "camsoda.com", "livejasmin.com"
        ],
        ["social"] = [
            "tiktok.com", "tiktokcdn.com", "musical.ly", "instagram.com", "cdninstagram.com",
            "facebook.com", "fbcdn.net", "snapchat.com", "reddit.com", "redd.it",
            "x.com", "twitter.com", "twimg.com", "telegram.org", "t.me", "discord.com"
        ],
        ["streaming"] = [
            "twitch.tv", "youtube.com", "youtu.be", "ytimg.com", "googlevideo.com",
            "ggpht.com", "youtubei.googleapis.com", "netflix.com", "disneyplus.com"
        ],
        ["video"] = [
            "twitch.tv", "youtube.com", "youtu.be", "ytimg.com", "googlevideo.com",
            "ggpht.com", "youtubei.googleapis.com", "netflix.com", "disneyplus.com"
        ],
        ["vpn"] = [
            "nordvpn.com", "expressvpn.com", "protonvpn.com", "surfshark.com",
            "cyberghostvpn.com", "hidemyass.com", "croxyproxy.com", "proxysite.com",
            "hide.me", "psiphon.ca", "torproject.org", "blockaway.net", "plainproxies.com"
        ],
        ["bypass"] = [
            "nordvpn.com", "expressvpn.com", "protonvpn.com", "surfshark.com",
            "cyberghostvpn.com", "hidemyass.com", "croxyproxy.com", "proxysite.com",
            "hide.me", "psiphon.ca", "torproject.org", "blockaway.net", "plainproxies.com"
        ],
        ["gambling"] = [
            "winner.co.il", "toto.org.il", "winnerline.co.il", "7xl.com", "ggpoker.co.il",
            "bet365.com", "1xbet.com", "pokerstars.com", "ggpoker.com", "draftkings.com",
            "fanduel.com", "888casino.com", "888sport.com", "888poker.com", "betmgm.com",
            "williamhill.com", "ladbrokes.com", "paddypower.com", "betfair.com",
            "betway.com", "unibet.com", "bwin.com", "stake.com", "roobet.com",
            "bc.game", "rollbit.com", "polymarket.com", "kalshi.com"
        ],
        ["gaming"] = [
            "steampowered.com", "store.steampowered.com", "epicgames.com",
            "roblox.com", "minecraft.net", "ea.com", "battlenet.com"
        ],
        ["drugs"] = [
            "leafly.com", "weedmaps.com", "erowid.org"
        ],
    };

    private static readonly Dictionary<string, byte[]> SafeSearchVips = new(StringComparer.OrdinalIgnoreCase)
    {
        ["google.com"] = [216, 239, 38, 120],
        ["www.google.com"] = [216, 239, 38, 120],
        ["google.co.il"] = [216, 239, 38, 120],
        ["www.google.co.il"] = [216, 239, 38, 120],
        ["google.co.uk"] = [216, 239, 38, 120],
        ["www.google.co.uk"] = [216, 239, 38, 120],
        ["youtube.com"] = [216, 239, 38, 120],
        ["www.youtube.com"] = [216, 239, 38, 120],
        ["m.youtube.com"] = [216, 239, 38, 120],
        ["youtubei.googleapis.com"] = [216, 239, 38, 120],
        ["bing.com"] = [204, 79, 197, 220],
        ["www.bing.com"] = [204, 79, 197, 220],
        ["duckduckgo.com"] = [52, 149, 246, 39],
        ["www.duckduckgo.com"] = [52, 149, 246, 39],
    };

    public int ListeningPort { get; private set; }
    public bool IsRunning => _udp is not null && ListeningPort > 0;
    public bool IsIpv6Running => _udpV6 is not null && ListeningPort > 0;
    public int SyncedPackDomainCount => Volatile.Read(ref _syncedPackDomains).Count;
    public event Action<string, string>? OnLog;

    private static readonly HashSet<string> CriticalRecoveryDomains = new(StringComparer.OrdinalIgnoreCase)
    {
        "shomer-plus.onrender.com",
        "shomer.app",
        "www.shomer.app",
    };

    internal static string NormalizeDomain(string raw)
    {
        string d = (raw ?? "").Trim().ToLowerInvariant();
        if (d.StartsWith("https://")) d = d[8..];
        else if (d.StartsWith("http://")) d = d[7..];
        int slash = d.IndexOf('/');
        if (slash >= 0) d = d[..slash];
        int colon = d.IndexOf(':');
        if (colon >= 0) d = d[..colon];
        d = d.TrimStart('*', '.');
        d = d.TrimEnd('.');
        return d;
    }

    public void ApplyPolicy(AppState st)
    {
        var list = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            // Adult & explicit (always blocked in every level) + stranger cam platforms
            "pornhub.com", "xvideos.com", "xnxx.com", "xhamster.com", "onlyfans.com", "fansly.com",
            "redtube.com", "youporn.com", "chaturbate.com", "brazzers.com", "spankbang.com",
            "eporner.com", "stripchat.com", "camsoda.com", "livejasmin.com",
            "ometv.chat", "ome.tv", "azarlive.com", "azar.live", "monkey.app", "chatroulette.com",
            "omegle.com", "camsurf.com", "shagle.com",
            // Anti-bypass: DoH canary & Private Relay & public DoH bootstrap domains (1-to-1 with Web DOH_BYPASS_DOMAINS)
            "use-application-dns.net", "mask.icloud.com", "mask-h2.icloud.com",
            "canary.mask.apple-dns.net", "dns.google", "dns.google.com",
            "cloudflare-dns.com", "mozilla.cloudflare-dns.com", "chrome.cloudflare-dns.com",
            "one.one.one.one", "dns.quad9.net", "doh.opendns.com", "dns.adguard.com",
            "dns.adguard-dns.com", "dns.nextdns.io", "doh.cleanbrowsing.org", "dns.mullvad.net",
            "sky.rethinkdns.com", "max.rethinkdns.com", "dns.controld.com", "doh.dns.sb", "doh.libredns.gr", "dns.yandex.ru"
        };

        string level = (st.Level ?? "kosher").Trim().ToLowerInvariant();

        if (level is "kosher" or "business" or "strict")
        {
            foreach (var d in CategoryDomains["social"]) list.Add(d);
            foreach (var d in CategoryDomains["streaming"]) list.Add(d);
            foreach (var d in CategoryDomains["vpn"]) list.Add(d);
            foreach (var d in CategoryDomains["gambling"]) list.Add(d);

            // Per-app policy sync from Family Dashboard
            var allowedApps = new HashSet<string>(st.AllowedAppIds ?? [], StringComparer.OrdinalIgnoreCase);
            foreach (var kv in AppDomains)
            {
                if (!allowedApps.Contains(kv.Key))
                {
                    foreach (var dom in kv.Value) list.Add(dom);
                }
            }
        }
        else if (level == "family")
        {
            foreach (var d in CategoryDomains["gambling"]) list.Add(d);
            foreach (var d in CategoryDomains["vpn"]) list.Add(d);
        }

        // Enabled categories from synced policy
        if (st.EnabledCategories is not null)
        {
            foreach (var cat in st.EnabledCategories)
            {
                if (CategoryDomains.TryGetValue(cat.Trim(), out var doms))
                {
                    foreach (var d in doms) list.Add(d);
                }
            }
        }

        // Custom blocklist from synced policy
        if (st.CustomBlocklist is not null)
        {
            foreach (var raw in st.CustomBlocklist)
            {
                var d = NormalizeDomain(raw);
                if (!string.IsNullOrEmpty(d)) list.Add(d);
            }
        }

        if (st.BlockGoogleImages)
        {
            list.Add("images.google.com");
            list.Add("images.google.co.il");
            list.Add("lens.google.com");
            list.Add("encrypted-tbn0.gstatic.com");
            list.Add("encrypted-tbn1.gstatic.com");
            list.Add("encrypted-tbn2.gstatic.com");
            list.Add("encrypted-tbn3.gstatic.com");
            list.Add("giphy.com");
            list.Add("tenor.com");
        }
        if (level is "kosher" or "business" or "strict" or "family")
        {
            list.Add("translate.goog");
            list.Add("web.archive.org");
            list.Add("archive.ph");
            list.Add("archive.is");
            list.Add("archive.today");
            list.Add("yewtu.be");
            list.Add("invidious.io");
            list.Add("piped.video");
            list.Add("plainproxy.com");
            list.Add("yandex.com");
            list.Add("yandex.ru");
            list.Add("ya.ru");
        }

        // Optional external OSS blocklists in AppContext.BaseDirectory/lists/*.txt
        foreach (var d in LoadOptionalOssLists())
        {
            list.Add(d);
        }

        // Merge server-computed effectiveDnsFilter (21 services, 11 categories, schedules, fullLockActive, 50+ Google Image hosts)
        if (st.EffectiveBlockedDomains is not null)
        {
            foreach (var raw in st.EffectiveBlockedDomains)
            {
                var d = NormalizeDomain(raw);
                if (!string.IsNullOrEmpty(d)) list.Add(d);
            }
        }

        // Explicit parent overrides + Shomer+ recovery hosts ALWAYS win over blocklists.
        // Broad Kosher allowlist parents (e.g. google.com, whatsapp.com) live in _allowlistOnlyAllowed
        // so they NEVER unblock images.google.com, dns.google.com, youtubei.googleapis.com, or channels.whatsapp.com!
        var explicitAllow = new HashSet<string>(CriticalRecoveryDomains, StringComparer.OrdinalIgnoreCase);
        if (st.EffectiveExplicitAllowedDomains is not null)
        {
            foreach (var raw in st.EffectiveExplicitAllowedDomains)
            {
                var d = NormalizeDomain(raw);
                if (!string.IsNullOrEmpty(d)) explicitAllow.Add(d);
            }
        }
        if (st.CustomAllowlist is not null)
        {
            foreach (var raw in st.CustomAllowlist)
            {
                var d = NormalizeDomain(raw);
                if (!string.IsNullOrEmpty(d)) explicitAllow.Add(d);
            }
        }
        var allowlistOnlyAllowed = new HashSet<string>(explicitAllow, StringComparer.OrdinalIgnoreCase);
        if (st.EffectiveAllowedDomains is not null)
        {
            foreach (var raw in st.EffectiveAllowedDomains)
            {
                var d = NormalizeDomain(raw);
                if (!string.IsNullOrEmpty(d)) allowlistOnlyAllowed.Add(d);
            }
        }
        foreach (var critical in CriticalRecoveryDomains)
        {
            list.Remove(critical);
        }

        bool allowlistOnly = st.EffectiveAllowlistOnly && allowlistOnlyAllowed.Count > CriticalRecoveryDomains.Count;

        lock (_lock)
        {
            _blocked = list;
            _allowed = explicitAllow;
            _allowlistOnlyAllowed = allowlistOnlyAllowed;
            _enforceSafeSearch = st.EnforceSafeSearch;
            _allowlistOnly = allowlistOnly;
            _level = level;
        }
        Interlocked.Increment(ref _policyEpoch);
        _dnsCache.Clear();
    }

    /// <summary>
    /// Atomically swaps the synced open-source blocklist pack domains (HaGeZi / OISD)
    /// into the live engine without interrupting concurrent DNS queries.
    /// Critical recovery domains are always stripped and custom allowlists still take precedence.
    /// </summary>
    public int SwapSyncedBlocklistDomains(IEnumerable<string>? domains)
    {
        var next = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        if (domains is not null)
        {
            foreach (var raw in domains)
            {
                var clean = NormalizeDomain(raw);
                if (!string.IsNullOrEmpty(clean) && !CriticalRecoveryDomains.Contains(clean))
                {
                    next.Add(clean);
                }
            }
        }

        Interlocked.Exchange(ref _syncedPackDomains, next);
        Interlocked.Increment(ref _policyEpoch);
        _dnsCache.Clear();
        OnLog?.Invoke("sync", $"Blocklist packs swapped atomically ({next.Count:N0} domains)");
        return next.Count;
    }

    private string[] LoadOptionalOssLists()
    {
        var cached = Volatile.Read(ref _ossListDomains);
        if (cached is not null) return cached;

        var loaded = new List<string>();
        try
        {
            string listsDir = Path.Combine(AppContext.BaseDirectory, "lists");
            if (Directory.Exists(listsDir))
            {
                foreach (var file in Directory.EnumerateFiles(listsDir, "*.txt"))
                {
                    try
                    {
                        foreach (var rawLine in File.ReadLines(file))
                        {
                            var line = rawLine.Trim();
                            if (line.Length == 0 || line[0] == '#' || line[0] == '!') continue;
                            loaded.Add(line.ToLowerInvariant());
                        }
                    }
                    catch { }
                }
            }
        }
        catch { }

        var result = loaded.ToArray();
        Volatile.Write(ref _ossListDomains, result);
        return result;
    }

    public void Start(bool tryPort53)
    {
        int[] ports = tryPort53 ? [53, 15353, 15354, 15355] : [15353, 15354, 15355, 15356];
        StartOnCandidatePorts(ports);
    }

    internal void StartOnPort(int port)
    {
        if (port < 1024 || port > 65535)
        {
            throw new ArgumentOutOfRangeException(nameof(port), "Test port must be an unprivileged port (>= 1024).");
        }
        StartOnCandidatePorts([port, port + 1, port + 2]);
    }

    private void StartOnCandidatePorts(int[] ports)
    {
        Stop();
        foreach (int p in ports)
        {
            UdpClient? candidate = null;
            try
            {
                candidate = new UdpClient(new IPEndPoint(IPAddress.Loopback, p));
                DisableUdpConnReset(candidate);
                _udp = candidate;
                ListeningPort = p;
                break;
            }
            catch
            {
                try { candidate?.Dispose(); } catch { }
            }
        }
        if (_udp is null)
        {
            ListeningPort = 0;
            OnLog?.Invoke("blocked", "Failed to bind local DNS UDP port");
            return;
        }

        // Optional IPv6 loopback [::1] listener on the same port with graceful fallback
        // if the OS has IPv6 disabled — NEVER breaks Bind-Before-Lock on IPv4 127.0.0.1.
        if (Socket.OSSupportsIPv6)
        {
            UdpClient? candidateV6 = null;
            try
            {
                candidateV6 = new UdpClient(AddressFamily.InterNetworkV6);
                candidateV6.Client.Bind(new IPEndPoint(IPAddress.IPv6Loopback, ListeningPort));
                DisableUdpConnReset(candidateV6);
                _udpV6 = candidateV6;
            }
            catch
            {
                try { candidateV6?.Dispose(); } catch { }
                _udpV6 = null;
            }
        }

        _cts = new CancellationTokenSource();
        var token = _cts.Token;
        var ipv4Socket = _udp;
        _ = Task.Run(() => LoopAsync(ipv4Socket, token), token);
        if (_udpV6 is not null)
        {
            var ipv6Socket = _udpV6;
            _ = Task.Run(() => LoopAsync(ipv6Socket, token), token);
            OnLog?.Invoke("sync", $"DNS Shield active on 127.0.0.1:{ListeningPort} and [::1]:{ListeningPort}");
        }
        else
        {
            OnLog?.Invoke("sync", $"DNS Shield active on 127.0.0.1:{ListeningPort}");
        }
    }

    public void Stop()
    {
        try { _cts?.Cancel(); } catch { }
        try { _cts?.Dispose(); } catch { }
        try { _udp?.Close(); _udp?.Dispose(); } catch { }
        try { _udpV6?.Close(); _udpV6?.Dispose(); } catch { }
        _udp = null;
        _udpV6 = null;
        _cts = null;
        ListeningPort = 0;
    }

    private static void DisableUdpConnReset(UdpClient client)
    {
        try
        {
            client.Client.IOControl((IOControlCode)SIO_UDP_CONNRESET, new byte[] { 0, 0, 0, 0 }, null);
        }
        catch { }
    }

    public async Task<bool> VerifySelfQueryAsync(int port)
    {
        if (port <= 0) return false;
        try
        {
            using var probe = new UdpClient();
            DisableUdpConnReset(probe);
            var query = BuildDnsAQuery("shomer-health.local");
            await probe.SendAsync(query, query.Length, new IPEndPoint(IPAddress.Loopback, port));

            using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(2));
            var recv = await probe.ReceiveAsync(cts.Token);
            var buf = recv.Buffer;
            if (buf.Length < 12) return false;
            // Verify matching transaction ID and QR=1 (response)
            bool idMatch = buf[0] == query[0] && buf[1] == query[1];
            bool isResponse = (buf[2] & 0x80) != 0;
            int rcode = buf[3] & 0x0F;
            return idMatch && isResponse && rcode == 0;
        }
        catch
        {
            return false;
        }
    }

    public async Task<bool> VerifySelfQueryIpv6Async(int port)
    {
        if (port <= 0 || !Socket.OSSupportsIPv6) return false;
        try
        {
            using var probe = new UdpClient(AddressFamily.InterNetworkV6);
            DisableUdpConnReset(probe);
            var query = BuildDnsAQuery("shomer-health.local");
            await probe.SendAsync(query, query.Length, new IPEndPoint(IPAddress.IPv6Loopback, port));

            using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(2));
            var recv = await probe.ReceiveAsync(cts.Token);
            var buf = recv.Buffer;
            if (buf.Length < 12) return false;
            bool idMatch = buf[0] == query[0] && buf[1] == query[1];
            bool isResponse = (buf[2] & 0x80) != 0;
            int rcode = buf[3] & 0x0F;
            return idMatch && isResponse && rcode == 0;
        }
        catch
        {
            return false;
        }
    }

    private async Task LoopAsync(UdpClient udp, CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            try
            {
                var res = await udp.ReceiveAsync(ct);
                var buf = res.Buffer;
                var remote = res.RemoteEndPoint;
                _ = Task.Run(() => HandleAsync(udp, buf, remote, ct));
            }
            catch (OperationCanceledException)
            {
                break;
            }
            catch (ObjectDisposedException)
            {
                break;
            }
            catch (SocketException ex)
            {
                if (ct.IsCancellationRequested) break;
                // NEVER exit the receive loop on transient Windows UDP socket errors!
                OnLog?.Invoke("sync", $"Transient UDP socket error ({ex.SocketErrorCode}) — continuing");
            }
            catch
            {
                if (ct.IsCancellationRequested) break;
            }
        }
    }

    private async Task HandleAsync(UdpClient udp, byte[] req, IPEndPoint ep, CancellationToken ct)
    {
        if (req.Length < 12) return;
        if (!_inflightLimiter.Wait(0)) return;

        try
        {
            var (domain, qtype, questionEnd) = ParseQuestion(req);
            if (string.IsNullOrEmpty(domain) || qtype == 0)
            {
                // Drop malformed / QR=1 / QDCOUNT=0 packets before cache or upstream forwarding
                return;
            }

            // Instant local health-check responder (used by VerifySelfQueryAsync)
            if (domain.Equals("shomer-health.local", StringComparison.OrdinalIgnoreCase))
            {
                byte[] healthResp = BuildARecordResponse(req, questionEnd, [127, 0, 0, 1]);
                await SafeSendAsync(udp, healthResp, ep);
                return;
            }

            // Snapshot policy epoch before evaluation so a mid-flight SwapSyncedBlocklistDomains / ApplyPolicy
            // cannot have its cache clear raced and poisoned by an older in-flight upstream response.
            long policyEpoch = Volatile.Read(ref _policyEpoch);

            if (IsBlocked(domain))
            {
                byte[] nx = BuildNxDomain(req, questionEnd);
                await SafeSendAsync(udp, nx, ep);
                OnLog?.Invoke("blocked", $"BLOCKED  {domain}");
                return;
            }

            // IDN Homograph Guard (ADR-0032 / Issue #189): block deceptive xn-- punycode spoofing
            if (!IsExplicitlyAllowed(domain) && DnsSecurityInspector.IsSuspiciousIdnHomograph(domain))
            {
                byte[] nx = BuildNxDomain(req, questionEnd);
                await SafeSendAsync(udp, nx, ep);
                OnLog?.Invoke("blocked", $"BLOCKED [idn_homograph] {domain}");
                return;
            }

            // Enforce Google/Bing SafeSearch VIP on A-record queries (qtype == 1)
            bool safeOn;
            string level;
            lock (_lock)
            {
                safeOn = _enforceSafeSearch;
                level = _level;
            }
            if (safeOn && SafeSearchVips.TryGetValue(domain, out var vip))
            {
                if (qtype == 1)
                {
                    byte[] ssResp = BuildARecordResponse(req, questionEnd, vip);
                    await SafeSendAsync(udp, ssResp, ep);
                    OnLog?.Invoke("sync", $"SAFESEARCH  {domain} -> {vip[0]}.{vip[1]}.{vip[2]}.{vip[3]}");
                    return;
                }
                if (qtype == 28 || qtype == 64 || qtype == 65)
                {
                    // Suppress AAAA / SVCB / HTTPS so IPv6 & QUIC cannot bypass SafeSearch VIP
                    byte[] noData = BuildNoDataResponse(req, questionEnd);
                    await SafeSendAsync(udp, noData, ep);
                    return;
                }
            }

            // Fast in-memory TTL cache hit (< 0.2ms)
            string cacheKey = $"{domain}:{qtype}";
            if (TryGetCachedResponse(cacheKey, req, out var cachedReply))
            {
                await SafeSendAsync(udp, cachedReply, ep);
                return;
            }

            // Multi-upstream resilient forwarding
            byte[]? upstreamAnswer = UpstreamForwarderOverride is not null
                ? await UpstreamForwarderOverride(req, level, ct)
                : await ForwardUpstreamAsync(req, level, ct);
            if (upstreamAnswer is not null && upstreamAnswer.Length >= 12)
            {
                // If policy/blocklist swapped while upstream was in-flight, re-verify domain block status
                // and skip caching so stale pre-swap answers can never poison the post-swap cache.
                bool epochUnchanged = Volatile.Read(ref _policyEpoch) == policyEpoch;
                if (!epochUnchanged && IsBlocked(domain))
                {
                    byte[] nx = BuildNxDomain(req, questionEnd);
                    await SafeSendAsync(udp, nx, ep);
                    OnLog?.Invoke("blocked", $"BLOCKED [post_swap] {domain}");
                    return;
                }

                // CNAME Uncloaking & DNS Rebinding Shield (ADR-0032 / Issue #189)
                var (filteredReply, verdict) = InspectAndFilterUpstreamResponse(domain, req, questionEnd, upstreamAnswer);
                if (verdict.Blocked)
                {
                    await SafeSendAsync(udp, filteredReply, ep);
                    OnLog?.Invoke("blocked", $"BLOCKED [{verdict.Reason}] {domain} ({verdict.MatchedValue})");
                    return;
                }

                if (epochUnchanged && Volatile.Read(ref _policyEpoch) == policyEpoch)
                {
                    CacheResponse(cacheKey, filteredReply);
                }
                await SafeSendAsync(udp, filteredReply, ep);
                return;
            }

            // Total upstream failure -> always return SERVFAIL (never silently drop!)
            byte[] servfail = BuildServFail(req);
            await SafeSendAsync(udp, servfail, ep);
            OnLog?.Invoke("blocked", $"SERVFAIL  {domain} (all upstreams unreachable)");
        }
        catch
        {
            try
            {
                byte[] servfail = BuildServFail(req);
                await SafeSendAsync(udp, servfail, ep);
            }
            catch { }
        }
        finally
        {
            _inflightLimiter.Release();
        }
    }

    private static async Task SafeSendAsync(UdpClient udp, byte[] data, IPEndPoint ep)
    {
        try
        {
            await udp.SendAsync(data, data.Length, ep);
        }
        catch { }
    }

    private static byte[] BuildNoDataResponse(byte[] req, int questionEnd)
    {
        int end = Math.Max(12, Math.Min(questionEnd, req.Length));
        byte[] resp = new byte[end];
        Buffer.BlockCopy(req, 0, resp, 0, end);
        resp[2] = (byte)(0x80 | (req[2] & 0x01)); // QR=1, RD preserved
        resp[3] = 0x80; // RA=1, NOERROR (RCODE=0), ANCOUNT=0
        resp[4] = 0; resp[5] = (byte)(end > 12 ? 1 : 0);
        for (int i = 6; i < 12; i++) resp[i] = 0;
        return resp;
    }

    private async Task<byte[]?> ForwardUpstreamAsync(byte[] req, string level, CancellationToken ct)
    {
        // Direct IP Family-Safe DoH endpoints: zero DNS bootstrap loop & NEVER fail-open to 9.9.9.9/1.1.1.1!
        string[] dohEndpoints =
        [
            "https://1.1.1.3/dns-query",
            "https://1.0.0.3/dns-query",
            "https://94.140.14.15/dns-query",
        ];

        foreach (var endpoint in dohEndpoints)
        {
            if (ct.IsCancellationRequested) return null;
            try
            {
                using var msg = new HttpRequestMessage(HttpMethod.Post, endpoint);
                msg.Content = new ByteArrayContent(req);
                msg.Content.Headers.ContentType = new MediaTypeHeaderValue("application/dns-message");
                msg.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/dns-message"));
                using var resp = await DohHttp.SendAsync(msg, ct);
                if (resp.IsSuccessStatusCode)
                {
                    var ans = await resp.Content.ReadAsByteArrayAsync(ct);
                    if (ans.Length >= 12) return ans;
                }
            }
            catch { }
        }

        // Last-resort direct UDP fallback (strictly family-safe 1.1.1.3)
        string fallbackIp = "1.1.1.3";
        try
        {
            using var fallbackUdp = new UdpClient();
            DisableUdpConnReset(fallbackUdp);
            var expectedEp = new IPEndPoint(IPAddress.Parse(fallbackIp), 53);
            await fallbackUdp.SendAsync(req, req.Length, expectedEp);
            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeoutCts.CancelAfter(TimeSpan.FromSeconds(2));
            var recv = await fallbackUdp.ReceiveAsync(timeoutCts.Token);
            if (recv.Buffer.Length >= 12 &&
                recv.RemoteEndPoint.Address.Equals(expectedEp.Address) &&
                recv.RemoteEndPoint.Port == 53 &&
                recv.Buffer[0] == req[0] &&
                recv.Buffer[1] == req[1] &&
                (recv.Buffer[2] & 0x80) != 0)
            {
                return recv.Buffer;
            }
        }
        catch { }

        return null;
    }

    private bool TryGetCachedResponse(string key, byte[] req, out byte[] reply)
    {
        if (_dnsCache.TryGetValue(key, out var entry))
        {
            if (DateTime.UtcNow.Ticks <= entry.ExpiresAtTicks)
            {
                var clone = (byte[])entry.Payload.Clone();
                clone[0] = req[0];
                clone[1] = req[1];
                reply = clone;
                return true;
            }
            _dnsCache.TryRemove(key, out _);
        }
        reply = [];
        return false;
    }

    private void CacheResponse(string key, byte[] resp)
    {
        if (resp.Length < 12) return;
        int rcode = resp[3] & 0x0F;
        if (rcode != 0 && rcode != 3) return;

        int ttlSeconds = ExtractMinTtlSeconds(resp);
        long nowTicks = DateTime.UtcNow.Ticks;

        if (_dnsCache.Count >= MaxCacheEntries && !_dnsCache.ContainsKey(key))
        {
            // Prune expired entries first, then cap size
            foreach (var kv in _dnsCache)
            {
                if (nowTicks > kv.Value.ExpiresAtTicks)
                {
                    _dnsCache.TryRemove(kv.Key, out _);
                }
            }
            if (_dnsCache.Count >= MaxCacheEntries)
            {
                int evicted = 0;
                foreach (var kv in _dnsCache)
                {
                    if (_dnsCache.TryRemove(kv.Key, out _))
                    {
                        evicted++;
                        if (evicted >= 1000) break;
                    }
                }
            }
        }

        long expiresAt = DateTime.UtcNow.AddSeconds(ttlSeconds).Ticks;
        _dnsCache[key] = new CacheEntry((byte[])resp.Clone(), expiresAt);
    }

    private static int ExtractMinTtlSeconds(byte[] buf)
    {
        if (buf.Length < 12) return DefaultCacheTtlSeconds;
        int qdcount = (buf[4] << 8) | buf[5];
        int ancount = (buf[6] << 8) | buf[7];
        if (ancount == 0) return DefaultCacheTtlSeconds;

        int offset = 12;
        for (int q = 0; q < qdcount; q++)
        {
            while (offset < buf.Length)
            {
                byte len = buf[offset];
                if (len == 0) { offset++; break; }
                if ((len & 0xC0) == 0xC0) { offset += 2; break; }
                offset += 1 + len;
            }
            offset += 4;
            if (offset > buf.Length) return DefaultCacheTtlSeconds;
        }

        uint minTtl = uint.MaxValue;
        for (int a = 0; a < ancount; a++)
        {
            if (offset >= buf.Length) break;
            while (offset < buf.Length)
            {
                byte len = buf[offset];
                if (len == 0) { offset++; break; }
                if ((len & 0xC0) == 0xC0) { offset += 2; break; }
                offset += 1 + len;
            }
            if (offset + 10 > buf.Length) break;
            uint ttl = (uint)((buf[offset + 4] << 24) | (buf[offset + 5] << 16) | (buf[offset + 6] << 8) | buf[offset + 7]);
            int rdlength = (buf[offset + 8] << 8) | buf[offset + 9];
            if (ttl < minTtl) minTtl = ttl;
            offset += 10 + rdlength;
        }

        if (minTtl == uint.MaxValue) return DefaultCacheTtlSeconds;
        return (int)Math.Clamp(minTtl, MinCacheTtlSeconds, MaxCacheTtlSeconds);
    }

    private static bool MatchesDomainSet(string domain, HashSet<string> set)
    {
        if (set.Count == 0) return false;
        if (set.Contains(domain)) return true;
        int dot = domain.IndexOf('.');
        while (dot >= 0 && dot + 1 < domain.Length)
        {
            string suffix = domain[(dot + 1)..];
            if (set.Contains(suffix)) return true;
            dot = domain.IndexOf('.', dot + 1);
        }
        return false;
    }

    internal bool IsExplicitlyAllowed(string domain)
    {
        if (string.IsNullOrEmpty(domain)) return false;
        string clean = NormalizeDomain(domain);
        if (string.IsNullOrEmpty(clean)) return false;
        if (CriticalRecoveryDomains.Contains(clean)) return true;
        HashSet<string> allowed;
        lock (_lock)
        {
            allowed = _allowed;
        }
        return MatchesDomainSet(clean, allowed);
    }

    internal (byte[] Response, DnsSecurityInspector.SecurityVerdict Verdict) InspectAndFilterUpstreamResponse(
        string domain,
        byte[] req,
        int questionEnd,
        byte[] upstreamAnswer)
    {
        // Keep DNS Rebinding Shield active even for explicitly allowlisted domains
        bool explicitlyAllowed = IsExplicitlyAllowed(domain);
        var records = DnsSecurityInspector.ExtractResponseRecords(upstreamAnswer);
        var verdict = DnsSecurityInspector.EvaluateResponse(
            domain,
            records,
            d => !explicitlyAllowed && IsBlocked(d));
        if (verdict.Blocked)
        {
            return (BuildNxDomain(req, questionEnd), verdict);
        }

        return (upstreamAnswer, explicitlyAllowed ? new DnsSecurityInspector.SecurityVerdict(false, "allowlisted") : verdict);
    }

    internal bool IsBlocked(string domain)
    {
        if (string.IsNullOrEmpty(domain)) return false;
        string clean = NormalizeDomain(domain);
        if (string.IsNullOrEmpty(clean)) return false;
        if (CriticalRecoveryDomains.Contains(clean)) return false;

        HashSet<string> explicitAllowed;
        HashSet<string> allowlistOnlyAllowed;
        HashSet<string> blocked;
        bool allowlistOnly;
        lock (_lock)
        {
            explicitAllowed = _allowed;
            allowlistOnlyAllowed = _allowlistOnlyAllowed;
            blocked = _blocked;
            allowlistOnly = _allowlistOnly;
        }

        // Explicit parent overrides ALWAYS win over both policy blocklist and synced HaGeZi/OISD packs
        if (MatchesDomainSet(clean, explicitAllowed)) return false;
        if (MatchesDomainSet(clean, blocked)) return true;

        var synced = Volatile.Read(ref _syncedPackDomains);
        if (MatchesDomainSet(clean, synced)) return true;

        if (allowlistOnly && !MatchesDomainSet(clean, allowlistOnlyAllowed)) return true;
        return false;
    }

    internal static (string domain, ushort qtype, int questionEnd) ParseQuestion(byte[] buf)
    {
        if (buf.Length < 17) return ("", 0, buf.Length);
        // Reject DNS responses (QR bit == 1) and zero-question packets
        if ((buf[2] & 0x80) != 0) return ("", 0, buf.Length);
        int qdCount = (buf[4] << 8) | buf[5];
        if (qdCount < 1) return ("", 0, buf.Length);

        int i = 12;
        var sb = new StringBuilder();
        int guard = 0;
        while (i < buf.Length && guard < 128)
        {
            guard++;
            int len = buf[i++];
            if (len == 0)
            {
                if (i + 4 > buf.Length) return ("", 0, buf.Length);
                ushort qtype = (ushort)((buf[i] << 8) | buf[i + 1]);
                return (sb.ToString().ToLowerInvariant(), qtype, i + 4);
            }
            // Reject DNS compression pointers (top 2 bits != 0) in Question section
            if ((len & 0xC0) != 0) return ("", 0, buf.Length);
            if (i + len > buf.Length) return ("", 0, buf.Length);
            if (sb.Length > 0) sb.Append('.');
            sb.Append(Encoding.ASCII.GetString(buf, i, len));
            i += len;
        }
        return ("", 0, buf.Length);
    }

    public static byte[] BuildDnsAQuery(string domain)
    {
        using var ms = new MemoryStream();
        ms.Write([0x53, 0x48, 0x01, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00], 0, 12);
        foreach (var part in domain.Split('.', StringSplitOptions.RemoveEmptyEntries))
        {
            var b = Encoding.ASCII.GetBytes(part);
            ms.WriteByte((byte)b.Length);
            ms.Write(b, 0, b.Length);
        }
        ms.Write([0x00, 0x00, 0x01, 0x00, 0x01], 0, 5);
        return ms.ToArray();
    }

    internal static byte[] BuildNxDomain(byte[] req, int questionEnd = -1)
    {
        int len = questionEnd >= 12 && questionEnd <= req.Length ? questionEnd : req.Length;
        var resp = new byte[len];
        Array.Copy(req, 0, resp, 0, len);
        if (resp.Length >= 12)
        {
            resp[2] = (byte)(resp[2] | 0x80);
            resp[3] = (byte)((resp[3] & 0xF0) | 0x83);
            resp[4] = 0; resp[5] = (byte)(len > 12 ? 1 : 0);
            for (int i = 6; i < 12; i++) resp[i] = 0;
        }
        return resp;
    }

    internal static byte[] BuildServFail(byte[] req)
    {
        var resp = (byte[])req.Clone();
        if (resp.Length >= 12)
        {
            resp[2] = (byte)(resp[2] | 0x80); // QR = 1
            resp[3] = (byte)((resp[3] & 0xF0) | 0x82); // RA = 1, RCODE = 2 (SERVFAIL)
            for (int i = 6; i < 12; i++) resp[i] = 0; // Zero ANCOUNT/NSCOUNT/ARCOUNT
        }
        return resp;
    }

    internal static byte[] BuildARecordResponse(byte[] req, int questionEnd, byte[] ipv4)
    {
        using var ms = new MemoryStream();
        ms.Write(req, 0, questionEnd);
        var header = ms.ToArray();
        header[2] = 0x81; // QR=1, RD=1
        header[3] = 0x80; // RA=1, RCODE=0
        header[6] = 0x00; header[7] = 0x01; // ANCOUNT=1
        header[8] = 0x00; header[9] = 0x00; // NSCOUNT=0
        header[10] = 0x00; header[11] = 0x00; // ARCOUNT=0
        ms.Position = 0;
        ms.Write(header, 0, header.Length);
        // Pointer to question name (0xC00C), Type A (1), Class IN (1), TTL 300s, RDLENGTH 4, IPv4
        ms.Write([0xC0, 0x0C, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0x01, 0x2C, 0x00, 0x04], 0, 12);
        ms.Write(ipv4, 0, 4);
        return ms.ToArray();
    }

    public void Dispose() => Stop();
}
