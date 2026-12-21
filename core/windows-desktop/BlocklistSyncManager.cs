using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace ShomerDesktop;

/// <summary>
/// Manages downloading, SHA-256 verification, gzip decompression, and atomic hot-swapping
/// of open-source HaGeZi / OISD blocklist packs from GitHub Releases (blocklists-latest)
/// into <see cref="DnsEngine"/> (ADR-0032 / Issue #170).
/// </summary>
public sealed class BlocklistSyncManager
{
    public const string DefaultBaseUrl = "https://github.com/Shomer-Plus/shomer/releases/download/blocklists-latest";
    public const int SupportedSchemaVersion = 1;

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true,
        ReadCommentHandling = JsonCommentHandling.Skip,
        AllowTrailingCommas = true,
    };

    private static readonly HttpClient SharedHttp = new(new SocketsHttpHandler
    {
        PooledConnectionLifetime = TimeSpan.FromMinutes(5),
        ConnectTimeout = TimeSpan.FromSeconds(10),
    })
    {
        Timeout = TimeSpan.FromSeconds(30),
    };

    private readonly HttpClient _http;
    private readonly string _baseUrl;
    private readonly string? _cacheDir;

    public BlocklistSyncManager(
        HttpClient? httpClient = null,
        string? baseUrl = null,
        string? cacheDir = null)
    {
        _http = httpClient ?? SharedHttp;
        _baseUrl = (string.IsNullOrWhiteSpace(baseUrl) ? DefaultBaseUrl : baseUrl).TrimEnd('/');
        _cacheDir = string.IsNullOrWhiteSpace(cacheDir) ? null : cacheDir;
    }

    public sealed record BlocklistPackEntry(
        [property: JsonPropertyName("category")] string Category,
        [property: JsonPropertyName("fileName")] string FileName,
        [property: JsonPropertyName("domainCount")] int DomainCount,
        [property: JsonPropertyName("gzipBytes")] long GzipBytes,
        [property: JsonPropertyName("sha256")] string Sha256,
        [property: JsonPropertyName("sourceName")] string SourceName,
        [property: JsonPropertyName("sourceUrl")] string SourceUrl);

    public sealed record BlocklistManifest(
        [property: JsonPropertyName("schemaVersion")] int SchemaVersion,
        [property: JsonPropertyName("generatedAt")] string GeneratedAt,
        [property: JsonPropertyName("totalDomains")] int TotalDomains,
        [property: JsonPropertyName("packs")] IReadOnlyList<BlocklistPackEntry> Packs);

    public sealed record BlocklistSyncResult(
        bool Success,
        int PacksLoaded,
        int TotalDomains,
        string? Error = null,
        IReadOnlyList<string>? FailedPacks = null);

    public static BlocklistManifest ParseManifest(string json)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            throw new InvalidDataException("Blocklist manifest JSON is empty.");
        }

        BlocklistManifest? manifest;
        try
        {
            manifest = JsonSerializer.Deserialize<BlocklistManifest>(json, JsonOptions);
        }
        catch (JsonException ex)
        {
            throw new InvalidDataException($"Invalid blocklist manifest JSON: {ex.Message}", ex);
        }

        if (manifest is null)
        {
            throw new InvalidDataException("Blocklist manifest deserialized to null.");
        }

        if (manifest.SchemaVersion != SupportedSchemaVersion)
        {
            throw new InvalidDataException(
                $"Unsupported blocklist manifest schemaVersion {manifest.SchemaVersion} (expected {SupportedSchemaVersion}).");
        }

        if (manifest.Packs is null || manifest.Packs.Count == 0)
        {
            throw new InvalidDataException("Blocklist manifest contains no packs.");
        }

        foreach (var pack in manifest.Packs)
        {
            if (string.IsNullOrWhiteSpace(pack.Category))
            {
                throw new InvalidDataException("Blocklist pack entry is missing a category.");
            }
            if (!IsSafePackFileName(pack.FileName))
            {
                throw new InvalidDataException($"Unsafe or invalid blocklist pack fileName: '{pack.FileName}'.");
            }
            if (!IsValidSha256Hex(pack.Sha256))
            {
                throw new InvalidDataException($"Invalid SHA-256 hex digest for pack '{pack.Category}'.");
            }
        }

        return manifest;
    }

    public static bool IsSafePackFileName(string? fileName)
    {
        if (string.IsNullOrWhiteSpace(fileName)) return false;
        if (fileName.Contains("..", StringComparison.Ordinal) ||
            fileName.Contains('/') ||
            fileName.Contains('\\') ||
            Path.IsPathRooted(fileName))
        {
            return false;
        }
        return fileName.EndsWith(".txt.gz", StringComparison.OrdinalIgnoreCase);
    }

    public static bool IsValidSha256Hex(string? hex)
    {
        if (string.IsNullOrWhiteSpace(hex)) return false;
        var trimmed = hex.Trim();
        if (trimmed.Length != 64) return false;
        foreach (char c in trimmed)
        {
            bool isHex = (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
            if (!isHex) return false;
        }
        return true;
    }

    public static string ComputeSha256Hex(byte[] data)
    {
        var hash = SHA256.HashData(data);
        return Convert.ToHexString(hash).ToLowerInvariant();
    }

    public static bool VerifySha256(byte[] gzipBytes, string expectedSha256)
    {
        if (gzipBytes is null || gzipBytes.Length == 0 || !IsValidSha256Hex(expectedSha256))
        {
            return false;
        }

        byte[] actualHash = SHA256.HashData(gzipBytes);
        byte[] expectedHash = Convert.FromHexString(expectedSha256.Trim());
        return CryptographicOperations.FixedTimeEquals(actualHash, expectedHash);
    }

    public static HashSet<string> DecompressAndParseDomains(byte[] gzipBytes)
    {
        if (gzipBytes is null || gzipBytes.Length == 0)
        {
            throw new InvalidDataException("Compressed blocklist pack is empty.");
        }

        var domains = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        using var ms = new MemoryStream(gzipBytes, writable: false);
        using var gz = new GZipStream(ms, CompressionMode.Decompress);
        using var reader = new StreamReader(gz, Encoding.UTF8);

        const long maxDecompressedChars = 50L * 1024L * 1024L;
        const int maxDomains = 3_000_000;
        long totalChars = 0;

        string? rawLine;
        while ((rawLine = reader.ReadLine()) is not null)
        {
            totalChars += rawLine.Length + 1;
            if (totalChars > maxDecompressedChars || domains.Count >= maxDomains)
            {
                throw new InvalidDataException("Blocklist pack exceeded safe decompression cap.");
            }
            var line = rawLine.Trim();
            if (line.Length == 0 || line[0] == '#' || line[0] == '!') continue;

            int inlineComment = line.IndexOf('#');
            if (inlineComment >= 0) line = line[..inlineComment].Trim();

            var normalized = DnsEngine.NormalizeDomain(line);
            if (!string.IsNullOrEmpty(normalized) && normalized.Contains('.'))
            {
                domains.Add(normalized);
            }
        }

        return domains;
    }

    public static IReadOnlyList<BlocklistPackEntry> SelectPacksForLevel(
        BlocklistManifest manifest,
        string level,
        IEnumerable<string>? enabledCategories = null)
    {
        var wanted = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "nsfw",
            "malware_tif",
            "bypass_doh_vpn",
        };

        string normLevel = (level ?? "kosher").Trim().ToLowerInvariant();
        if (normLevel is "family" or "kosher" or "business" or "strict")
        {
            wanted.Add("gambling");
        }
        if (normLevel is "kosher" or "business" or "strict")
        {
            wanted.Add("ads_oisd");
        }

        if (enabledCategories is not null)
        {
            foreach (var cat in enabledCategories)
            {
                if (!string.IsNullOrWhiteSpace(cat))
                {
                    wanted.Add(cat.Trim());
                }
            }
        }

        return manifest.Packs
            .Where(p => wanted.Contains(p.Category))
            .ToList();
    }

    /// <summary>
    /// Fetches manifest.json, verifies SHA-256 of each selected gzipped HaGeZi/OISD pack,
    /// decompresses domains, and atomically swaps them into <paramref name="engine"/>.
    /// If verification fails for a pack, that pack is rejected and never loaded.
    /// If no packs succeed, existing domains in <paramref name="engine"/> are preserved untouched.
    /// </summary>
    public async Task<BlocklistSyncResult> SyncAsync(
        DnsEngine engine,
        string level = "kosher",
        IEnumerable<string>? enabledCategories = null,
        CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(engine);

        BlocklistManifest manifest;
        try
        {
            string manifestUrl = $"{_baseUrl}/manifest.json";
            using var resp = await _http.GetAsync(manifestUrl, ct);
            if (!resp.IsSuccessStatusCode)
            {
                return new BlocklistSyncResult(false, 0, 0, $"Manifest HTTP {(int)resp.StatusCode}");
            }
            string json = await resp.Content.ReadAsStringAsync(ct);
            manifest = ParseManifest(json);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            return new BlocklistSyncResult(false, 0, 0, ex.Message);
        }

        var selectedPacks = SelectPacksForLevel(manifest, level, enabledCategories);
        if (selectedPacks.Count == 0)
        {
            return new BlocklistSyncResult(false, 0, 0, "No matching blocklist packs selected.");
        }

        var combined = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var failedPacks = new List<string>();
        int packsLoaded = 0;

        foreach (var pack in selectedPacks)
        {
            ct.ThrowIfCancellationRequested();
            try
            {
                byte[]? gzBytes = TryReadVerifiedCachedPack(pack);
                if (gzBytes is null)
                {
                    string packUrl = $"{_baseUrl}/{pack.FileName}";
                    using var packResp = await _http.GetAsync(packUrl, ct);
                    if (!packResp.IsSuccessStatusCode)
                    {
                        failedPacks.Add($"{pack.Category}: HTTP {(int)packResp.StatusCode}");
                        continue;
                    }

                    gzBytes = await packResp.Content.ReadAsByteArrayAsync(ct);
                    if (!VerifySha256(gzBytes, pack.Sha256))
                    {
                        failedPacks.Add($"{pack.Category}: SHA-256 mismatch");
                        continue;
                    }

                    TryWriteCachedPackAtomically(pack, gzBytes);
                }

                var packDomains = DecompressAndParseDomains(gzBytes);
                foreach (var d in packDomains)
                {
                    combined.Add(d);
                }
                packsLoaded++;
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                failedPacks.Add($"{pack.Category}: {ex.Message}");
            }
        }

        if (packsLoaded == 0)
        {
            return new BlocklistSyncResult(
                Success: false,
                PacksLoaded: 0,
                TotalDomains: 0,
                Error: "All selected blocklist packs failed download or SHA-256 verification.",
                FailedPacks: failedPacks);
        }

        int swappedCount = engine.SwapSyncedBlocklistDomains(combined);
        return new BlocklistSyncResult(
            Success: failedPacks.Count == 0,
            PacksLoaded: packsLoaded,
            TotalDomains: swappedCount,
            Error: failedPacks.Count > 0 ? $"Partial sync ({failedPacks.Count} pack(s) failed)." : null,
            FailedPacks: failedPacks.Count > 0 ? failedPacks : null);
    }

    private byte[]? TryReadVerifiedCachedPack(BlocklistPackEntry pack)
    {
        if (_cacheDir is null) return null;
        try
        {
            string cachedPath = Path.Combine(_cacheDir, pack.FileName);
            if (!File.Exists(cachedPath)) return null;
            byte[] bytes = File.ReadAllBytes(cachedPath);
            return VerifySha256(bytes, pack.Sha256) ? bytes : null;
        }
        catch
        {
            return null;
        }
    }

    private void TryWriteCachedPackAtomically(BlocklistPackEntry pack, byte[] verifiedBytes)
    {
        if (_cacheDir is null) return;
        try
        {
            Directory.CreateDirectory(_cacheDir);
            string target = Path.Combine(_cacheDir, pack.FileName);
            string tmp = target + ".tmp";
            File.WriteAllBytes(tmp, verifiedBytes);
            File.Move(tmp, target, overwrite: true);
        }
        catch { }
    }
}
