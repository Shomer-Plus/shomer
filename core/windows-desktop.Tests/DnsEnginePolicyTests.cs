using ShomerDesktop;
using Xunit;

namespace ShomerDesktop.Tests;

public class DnsEnginePolicyTests
{
    [Fact]
    public void ApplyPolicy_KosherLevel_BlocksSocialStreamingAdultAndVpn()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "kosher" });

        Assert.True(engine.IsBlocked("tiktok.com"));
        Assert.True(engine.IsBlocked("vm.tiktok.com"));
        Assert.True(engine.IsBlocked("instagram.com"));
        Assert.True(engine.IsBlocked("youtube.com"));
        Assert.True(engine.IsBlocked("pornhub.com"));
        Assert.True(engine.IsBlocked("nordvpn.com"));
        Assert.False(engine.IsBlocked("bankhapoalim.co.il"));
    }

    [Fact]
    public void ApplyPolicy_FamilyLevel_BlocksAdultGamblingVpnButAllowsYoutube()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "family" });

        Assert.True(engine.IsBlocked("pornhub.com"));
        Assert.True(engine.IsBlocked("bet365.com"));
        Assert.True(engine.IsBlocked("nordvpn.com"));
        Assert.False(engine.IsBlocked("youtube.com"));
        Assert.False(engine.IsBlocked("tiktok.com"));
    }

    [Fact]
    public void ApplyPolicy_BasicLevel_BlocksAdultAndDohCanaries()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "basic" });

        Assert.True(engine.IsBlocked("pornhub.com"));
        Assert.True(engine.IsBlocked("use-application-dns.net"));
        Assert.True(engine.IsBlocked("mask.icloud.com"));
        Assert.True(engine.IsBlocked("dns.google"));
        Assert.False(engine.IsBlocked("instagram.com"));
    }

    [Fact]
    public void ApplyPolicy_BlockGoogleImages_BlocksImagesGoogleComCoIlAndTbn()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "family", BlockGoogleImages = true });

        Assert.True(engine.IsBlocked("images.google.com"));
        Assert.True(engine.IsBlocked("images.google.co.il"));
        Assert.True(engine.IsBlocked("encrypted-tbn0.gstatic.com"));
        Assert.True(engine.IsBlocked("encrypted-tbn3.gstatic.com"));
        Assert.False(engine.IsBlocked("www.google.com"));
    }

    [Fact]
    public void ApplyPolicy_BlockGoogleImagesFalse_AllowsGoogleImages()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "family", BlockGoogleImages = false });

        Assert.False(engine.IsBlocked("images.google.com"));
        Assert.False(engine.IsBlocked("encrypted-tbn0.gstatic.com"));
    }

    [Fact]
    public void ApplyPolicy_CriticalRecoveryDomainsAreNeverBlockableEvenInCustomBlocklist()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState
        {
            Level = "strict",
            CustomBlocklist = ["shomer-plus.onrender.com", "shomer.app", "www.shomer.app", "evil.example.com"],
        });

        Assert.False(engine.IsBlocked("shomer-plus.onrender.com"));
        Assert.False(engine.IsBlocked("shomer.app"));
        Assert.False(engine.IsBlocked("www.shomer.app"));
        Assert.True(engine.IsBlocked("evil.example.com"));
    }

    [Fact]
    public void ApplyPolicy_CustomAllowlistOverridesCategoryBlock()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState
        {
            Level = "kosher",
            CustomAllowlist = ["youtube.com"],
        });

        Assert.False(engine.IsBlocked("youtube.com"));
        Assert.False(engine.IsBlocked("www.youtube.com"));
        Assert.True(engine.IsBlocked("tiktok.com"));
    }

    [Fact]
    public void ApplyPolicy_AllowedAppIdsPermitsWhatsappOnKosher()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState
        {
            Level = "kosher",
            AllowedAppIds = ["whatsapp"],
        });

        Assert.False(engine.IsBlocked("web.whatsapp.com"));
        Assert.True(engine.IsBlocked("spotify.com"));
    }

    [Fact]
    public void ApplyPolicy_EnabledCategoriesActivatesGamingOnFamily()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState
        {
            Level = "family",
            EnabledCategories = ["gaming"],
        });

        Assert.True(engine.IsBlocked("roblox.com"));
        Assert.True(engine.IsBlocked("steampowered.com"));
    }

    [Fact]
    public void IsBlocked_HandlesEmptyAndWhitespaceSafely()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "kosher" });

        Assert.False(engine.IsBlocked(""));
        Assert.False(engine.IsBlocked("   "));
    }

    [Fact]
    public void IsBlocked_DoesNotFalsePositivePartialSuffix()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "kosher" });

        Assert.False(engine.IsBlocked("box.com"));
        Assert.True(engine.IsBlocked("x.com"));
        Assert.True(engine.IsBlocked("api.x.com"));
    }

    [Fact]
    public void ApplyPolicy_HotReloadUpdatesRulesDynamically()
    {
        using var engine = new DnsEngine();
        engine.ApplyPolicy(new AppState { Level = "basic" });
        Assert.False(engine.IsBlocked("tiktok.com"));

        engine.ApplyPolicy(new AppState { Level = "kosher" });
        Assert.True(engine.IsBlocked("tiktok.com"));
    }
}
