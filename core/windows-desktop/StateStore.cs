using System.Reflection;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace ShomerDesktop;

public sealed class AppState
{
    [JsonPropertyName("serverUrl")] public string ServerUrl { get; set; } = StateStore.DefaultServerUrl;
    [JsonPropertyName("deviceToken")] public string DeviceToken { get; set; } = "";
    [JsonPropertyName("deviceName")] public string DeviceName { get; set; } = Environment.MachineName;
    [JsonPropertyName("familyName")] public string FamilyName { get; set; } = "";
    [JsonPropertyName("level")] public string Level { get; set; } = "kosher";
    [JsonPropertyName("allowedAppIds")] public List<string> AllowedAppIds { get; set; } = ["whatsapp", "gmail", "waze", "moovit", "bit", "paybox", "poalim", "safari"];
    [JsonPropertyName("enabledCategories")] public List<string> EnabledCategories { get; set; } = [];
    [JsonPropertyName("customBlocklist")] public List<string> CustomBlocklist { get; set; } = [];
    [JsonPropertyName("customAllowlist")] public List<string> CustomAllowlist { get; set; } = [];
    [JsonPropertyName("blockGoogleImages")] public bool BlockGoogleImages { get; set; } = true;
    [JsonPropertyName("enforceSafeSearch")] public bool EnforceSafeSearch { get; set; } = true;
    [JsonPropertyName("allowRemoteUninstall")] public bool AllowRemoteUninstall { get; set; } = false;
    [JsonPropertyName("policyVersion")] public int PolicyVersion { get; set; } = 1;
    [JsonPropertyName("lang")] public string Lang { get; set; } = "he";
    [JsonPropertyName("dnsEndpoint")] public string DnsEndpoint { get; set; } = "";
    [JsonPropertyName("isAdmin")] public bool IsAdmin { get; set; } = false;
    [JsonPropertyName("isPaused")] public bool IsPaused { get; set; } = false;
    [JsonPropertyName("systemLockActive")] public bool SystemLockActive { get; set; } = false;
    [JsonPropertyName("lockMode")] public string LockMode { get; set; } = "standard";
    [JsonPropertyName("guardianPinHash")] public string GuardianPinHash { get; set; } = "";
    [JsonPropertyName("hasGuardianPin")] public bool HasGuardianPin { get; set; } = false;
    [JsonPropertyName("effectiveBlockedDomains")] public List<string> EffectiveBlockedDomains { get; set; } = [];
    [JsonPropertyName("effectiveAllowedDomains")] public List<string> EffectiveAllowedDomains { get; set; } = [];
    [JsonPropertyName("effectiveExplicitAllowedDomains")] public List<string> EffectiveExplicitAllowedDomains { get; set; } = [];
    [JsonPropertyName("effectiveAllowlistOnly")] public bool EffectiveAllowlistOnly { get; set; } = false;
}

public static class StateStore
{
    private const string FallbackServerUrl = "http://localhost:6002";

    public static string DefaultServerUrl { get; } = ResolveDefaultServerUrl();

    private static string ResolveDefaultServerUrl()
    {
        var value = typeof(StateStore).Assembly
            .GetCustomAttributes<AssemblyMetadataAttribute>()
            .FirstOrDefault(a => string.Equals(a.Key, "ShomerDefaultServerUrl", StringComparison.Ordinal))
            ?.Value?.Trim();
        return string.IsNullOrWhiteSpace(value) ? FallbackServerUrl : value.TrimEnd('/');
    }

    public static string DataDir =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Shomer");

    public static string StatePath => Path.Combine(DataDir, "state.json");

    public static AppState Load()
    {
        try
        {
            if (File.Exists(StatePath))
            {
                var loaded = JsonSerializer.Deserialize<AppState>(File.ReadAllText(StatePath));
                if (loaded is not null)
                {
                    if (string.IsNullOrWhiteSpace(loaded.ServerUrl))
                        loaded.ServerUrl = DefaultServerUrl;
                    loaded.AllowedAppIds ??= [];
                    loaded.EnabledCategories ??= [];
                    loaded.CustomBlocklist ??= [];
                    loaded.CustomAllowlist ??= [];
                    return loaded;
                }
            }
        }
        catch { }
        return new AppState();
    }

    public static void Save(AppState state)
    {
        try
        {
            Directory.CreateDirectory(DataDir);
            var json = JsonSerializer.Serialize(state, new JsonSerializerOptions { WriteIndented = true });
            File.WriteAllText(StatePath, json);
        }
        catch { }
    }

    public static void Clear()
    {
        try { if (File.Exists(StatePath)) File.Delete(StatePath); } catch { }
    }
}
