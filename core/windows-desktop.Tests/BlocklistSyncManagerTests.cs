using System.IO.Compression;
using System.Net;
using System.Text;
using System.Text.Json;
using ShomerDesktop;
using Xunit;

namespace ShomerDesktop.Tests;

/// <summary>
/// Pure unit tests for BlocklistSyncManager (Issue #170):
/// manifest.json parsing, SHA-256 verification, gzip decompression,
/// tamper rejection, local cache reuse, and atomic swap into DnsEngine.
/// </summary>
public sealed class BlocklistSyncManagerTests
{
    private static byte[] GzipUtf8(string text)
    {
        using var ms = new MemoryStream();
        using (var gz = new GZipStream(ms, CompressionLevel.Optimal, leaveOpen: true))
        using (var writer = new StreamWriter(gz, Encoding.UTF8))
        {
            writer.Write(text);
        }
        return ms.ToArray();
    }

    private static string BuildManifestJson(params (string Category, string FileName, byte[] GzBytes, string? OverrideSha)[] packs)
    {
        var packObjs = packs.Select(p => new
        {
            category = p.Category,
            fileName = p.FileName,
            domainCount = 2,
            gzipBytes = p.GzBytes.Length,
            sha256 = p.OverrideSha ?? BlocklistSyncManager.ComputeSha256Hex(p.GzBytes),
            sourceName = $"Test {p.Category}",
            sourceUrl = $"https://example.invalid/{p.FileName}"
        }).ToArray();

        return JsonSerializer.Serialize(new
        {
            schemaVersion = 1,
            generatedAt = "2026-04-01T03:00:00.000Z",
            totalDomains = packObjs.Length * 2,
            packs = packObjs,
        });
    }

    private sealed class StubHttpHandler : HttpMessageHandler
    {
        private readonly Dictionary<string, byte[]> _routes;
        public int RequestCount { get; private set; }
        public List<string> RequestedPaths { get; } = [];

        public StubHttpHandler(Dictionary<string, byte[]> routes) => _routes = routes;

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            RequestCount++;
            string path = request.RequestUri?.AbsolutePath.TrimStart('/') ?? "";
            RequestedPaths.Add(path);

            if (_routes.TryGetValue(path, out var payload))
            {
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
                {
                    Content = new ByteArrayContent(payload)
                });
            }
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
        }
    }

    [Fact]
    public void ParseManifest_ValidSchemaVersion1_ParsesAllPacks()
    {
        var nsfwGz = GzipUtf8("bad-adult.example\n*.tracker.example\n");
        string json = BuildManifestJson(("nsfw", "nsfw.txt.gz", nsfwGz, null));

        var manifest = BlocklistSyncManager.ParseManifest(json);
        Assert.Equal(1, manifest.SchemaVersion);
        Assert.Single(manifest.Packs);
        Assert.Equal("nsfw", manifest.Packs[0].Category);
        Assert.Equal("nsfw.txt.gz", manifest.Packs[0].FileName);
    }

    [Fact]
    public void ParseManifest_RejectsUnsupportedSchemaVersion()
    {
        string json = """{"schemaVersion":99,"generatedAt":"2026-04-01T00:00:00Z","totalDomains":1,"packs":[]}""";
        Assert.Throws<InvalidDataException>(() => BlocklistSyncManager.ParseManifest(json));
    }

    [Fact]
    public void ParseManifest_RejectsPathTraversalFileName()
    {
        var gz = GzipUtf8("bad.example\n");
        string json = BuildManifestJson(("nsfw", "../evil.txt.gz", gz, null));
        Assert.Throws<InvalidDataException>(() => BlocklistSyncManager.ParseManifest(json));
    }

    [Fact]
    public void VerifySha256_AcceptsValidDigestAndRejectsTamperedPayload()
    {
        var gz = GzipUtf8("bad-adult.example\n");
        string sha = BlocklistSyncManager.ComputeSha256Hex(gz);

        Assert.True(BlocklistSyncManager.VerifySha256(gz, sha));
        Assert.True(BlocklistSyncManager.VerifySha256(gz, sha.ToUpperInvariant()));

        var tampered = (byte[])gz.Clone();
        tampered[^1] ^= 0x01;
        Assert.False(BlocklistSyncManager.VerifySha256(tampered, sha));
    }

    [Fact]
    public void DecompressAndParseDomains_NormalizesWildcardsCommentsAndDuplicates()
    {
        var gz = GzipUtf8("""
            # HaGeZi NSFW comment
            ! AdGuard comment

            *.Bad-Site.Example.
            bad-site.example # inline comment
            sub.evil.org
            """);

        var domains = BlocklistSyncManager.DecompressAndParseDomains(gz);
        Assert.Equal(2, domains.Count);
        Assert.Contains("bad-site.example", domains);
        Assert.Contains("sub.evil.org", domains);
    }

    [Fact]
    public async Task SyncAsync_VerifiesSha256AndAtomicallySwapsIntoDnsEngine()
    {
        var nsfwGz = GzipUtf8("hagezi-nsfw.example\nshomer-plus.onrender.com\n");
        var adsGz = GzipUtf8("oisd-adtracker.example\n");
        string manifestJson = BuildManifestJson(
            ("nsfw", "nsfw.txt.gz", nsfwGz, null),
            ("ads_oisd", "ads_oisd.txt.gz", adsGz, null));

        var handler = new StubHttpHandler(new Dictionary<string, byte[]>
        {
            ["manifest.json"] = Encoding.UTF8.GetBytes(manifestJson),
            ["nsfw.txt.gz"] = nsfwGz,
            ["ads_oisd.txt.gz"] = adsGz,
        });

        using var http = new HttpClient(handler);
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState
        {
            Level = "kosher",
            CustomAllowlist = ["oisd-adtracker.example"]
        });

        var manager = new BlocklistSyncManager(http, "https://cdn.test");
        var result = await manager.SyncAsync(engine, level: "kosher");

        Assert.True(result.Success);
        Assert.Equal(2, result.PacksLoaded);
        Assert.Equal(2, engine.SyncedPackDomainCount); // shomer-plus.onrender.com stripped by CriticalRecoveryDomains
        Assert.True(engine.IsBlocked("hagezi-nsfw.example"));
        Assert.True(engine.IsBlocked("sub.hagezi-nsfw.example"));
        Assert.False(engine.IsBlocked("shomer-plus.onrender.com")); // never blockable
        Assert.False(engine.IsBlocked("oisd-adtracker.example")); // custom allowlist overrides synced pack
    }

    [Fact]
    public async Task SyncAsync_RejectsTamperedPackAndPreservesPreviousGoodDomains()
    {
        var goodGz = GzipUtf8("known-good-block.example\n");
        var tamperedGz = GzipUtf8("injected-malicious.example\n");
        string wrongSha = new string('a', 64);
        string manifestJson = BuildManifestJson(("nsfw", "nsfw.txt.gz", tamperedGz, wrongSha));

        var handler = new StubHttpHandler(new Dictionary<string, byte[]>
        {
            ["manifest.json"] = Encoding.UTF8.GetBytes(manifestJson),
            ["nsfw.txt.gz"] = tamperedGz,
        });

        using var http = new HttpClient(handler);
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "basic" });
        engine.SwapSyncedBlocklistDomains(BlocklistSyncManager.DecompressAndParseDomains(goodGz));

        var manager = new BlocklistSyncManager(http, "https://cdn.test");
        var result = await manager.SyncAsync(engine, level: "basic");

        Assert.False(result.Success);
        Assert.Equal(0, result.PacksLoaded);
        Assert.NotNull(result.FailedPacks);
        Assert.Contains(result.FailedPacks!, f => f.Contains("SHA-256 mismatch", StringComparison.Ordinal));
        // Previous known-good synced domains MUST remain intact
        Assert.True(engine.IsBlocked("known-good-block.example"));
        Assert.False(engine.IsBlocked("injected-malicious.example"));
    }

    [Fact]
    public async Task SyncAsync_ReusesVerifiedLocalCacheWithoutRedownloadingPack()
    {
        string tempCache = Path.Combine(Path.GetTempPath(), $"shomer-blocklist-test-{Guid.NewGuid():N}");
        try
        {
            var nsfwGz = GzipUtf8("cached-nsfw.example\n");
            string manifestJson = BuildManifestJson(("nsfw", "nsfw.txt.gz", nsfwGz, null));

            var handler = new StubHttpHandler(new Dictionary<string, byte[]>
            {
                ["manifest.json"] = Encoding.UTF8.GetBytes(manifestJson),
                ["nsfw.txt.gz"] = nsfwGz,
            });

            using var http = new HttpClient(handler);
            using var engine = new DnsEngine();
            var manager = new BlocklistSyncManager(http, "https://cdn.test", tempCache);

            var first = await manager.SyncAsync(engine, level: "basic");
            Assert.True(first.Success);
            Assert.Equal(2, handler.RequestCount); // manifest + pack

            var second = await manager.SyncAsync(engine, level: "basic");
            Assert.True(second.Success);
            Assert.Equal(3, handler.RequestCount); // manifest only! pack served from verified cache
            Assert.True(engine.IsBlocked("cached-nsfw.example"));
        }
        finally
        {
            try { Directory.Delete(tempCache, recursive: true); } catch { }
        }
    }
}
