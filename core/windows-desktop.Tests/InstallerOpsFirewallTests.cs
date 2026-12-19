using ShomerDesktop;
using Xunit;

namespace ShomerDesktop.Tests;

/// <summary>
/// Pure unit tests for InstallerOps DoT/DoQ 853 firewall rule definitions and Anti-Lockout teardown contract.
/// NEVER invokes PowerShell, netsh, or Windows Firewall on the host OS.
/// </summary>
public sealed class InstallerOpsFirewallTests
{
    [Fact]
    public void SystemLockFirewallRules_IncludeDoT853TcpAndUdpBlockRules()
    {
        var rules = InstallerOps.GetSystemLockFirewallRules();

        Assert.Contains(rules, r =>
            r.DisplayName == InstallerOps.DoTBlockRuleName &&
            r.Direction == "Outbound" &&
            r.Protocol == "TCP" &&
            r.RemotePort == 853 &&
            r.Action == "Block");

        Assert.Contains(rules, r =>
            r.DisplayName == InstallerOps.DoTBlockUdpRuleName &&
            r.Direction == "Outbound" &&
            r.Protocol == "UDP" &&
            r.RemotePort == 853 &&
            r.Action == "Block");
    }

    [Fact]
    public void AllSystemLockFirewallRules_MustStartWithShomerPrefixForGuaranteedTeardown()
    {
        var rules = InstallerOps.GetSystemLockFirewallRules();
        Assert.NotEmpty(rules);
        Assert.All(rules, r => Assert.StartsWith(InstallerOps.FirewallRulePrefix, r.DisplayName, StringComparison.Ordinal));
    }

    [Fact]
    public void BuildFirewallRuleCommand_RejectsRuleWithoutShomerPrefix()
    {
        var unsafeRule = new InstallerOps.FirewallRuleSpec("Block-Random-Port", "Outbound", "TCP", 853, null, "Block");
        Assert.Throws<InvalidOperationException>(() => InstallerOps.BuildFirewallRuleCommand(unsafeRule));
    }

    [Fact]
    public void BuildApplyFirewallRulesScript_RemovesOldRulesFirstAndCreatesTcpUdp853()
    {
        string script = InstallerOps.BuildApplyFirewallRulesScript();

        int cleanupIdx = script.IndexOf("Remove-NetFirewallRule", StringComparison.Ordinal);
        int tcp853Idx = script.IndexOf("New-NetFirewallRule -DisplayName 'Shomer-Block-DoT-853' -Direction Outbound -Protocol TCP -RemotePort 853 -Action Block", StringComparison.Ordinal);
        int udp853Idx = script.IndexOf("New-NetFirewallRule -DisplayName 'Shomer-Block-DoT-853-UDP' -Direction Outbound -Protocol UDP -RemotePort 853 -Action Block", StringComparison.Ordinal);

        Assert.True(cleanupIdx >= 0, "Cleanup must run before adding rules");
        Assert.True(tcp853Idx > cleanupIdx, "TCP 853 rule must be added after cleanup");
        Assert.True(udp853Idx > cleanupIdx, "UDP 853 rule must be added after cleanup");
    }

    [Fact]
    public void BuildRemoveAllShomerFirewallRulesScript_CoversWildcardAndDoT853Explicitly()
    {
        string teardown = InstallerOps.BuildRemoveAllShomerFirewallRulesScript();

        Assert.Contains("Get-NetFirewallRule -DisplayName 'Shomer-*'", teardown, StringComparison.Ordinal);
        Assert.Contains("Remove-NetFirewallRule", teardown, StringComparison.Ordinal);
        Assert.Contains("Shomer-Block-DoT-853*", teardown, StringComparison.Ordinal);
    }

    [Fact]
    public void ResetShomerNetworkPs1_GuaranteesAntiLockoutTeardown()
    {
        string scriptPath = Path.GetFullPath(Path.Combine(
            AppContext.BaseDirectory, "..", "..", "..", "..", "windows-desktop", "Reset-ShomerNetwork.ps1"));

        Assert.True(File.Exists(scriptPath), $"Expected Reset-ShomerNetwork.ps1 at {scriptPath}");
        string content = File.ReadAllText(scriptPath);

        Assert.Contains("Set-DnsClientServerAddress", content, StringComparison.Ordinal);
        Assert.Contains("-ResetServerAddresses", content, StringComparison.Ordinal);
        Assert.Contains("Get-NetFirewallRule -DisplayName \"Shomer-*\"", content, StringComparison.Ordinal);
        Assert.Contains("Remove-NetFirewallRule -DisplayName \"Shomer-Block-DoT-853*\"", content, StringComparison.Ordinal);
        Assert.Contains("ipconfig.exe /flushdns", content, StringComparison.Ordinal);
    }
}
