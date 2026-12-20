using ShomerDesktop;
using Xunit;

namespace ShomerDesktop.Tests;

public sealed class GuardianPinGateTests
{
    [Fact]
    public void HashPin_UsesPbkdf2Sha256With100kIterationsAndRandom16ByteSalt()
    {
        string hash1 = GuardianPinGate.HashPin("246810");
        string hash2 = GuardianPinGate.HashPin("246810");

        Assert.NotEqual(hash1, hash2);

        string[] parts = hash1.Split('$');
        Assert.Equal(4, parts.Length);
        Assert.Equal("pbkdf2-sha256", parts[0]);
        Assert.Equal("100000", parts[1]);

        byte[] salt = Convert.FromBase64String(parts[2]);
        byte[] derived = Convert.FromBase64String(parts[3]);
        Assert.Equal(16, salt.Length);
        Assert.Equal(32, derived.Length);
    }

    [Fact]
    public void VerifyPin_AcceptsCorrectPinAndRejectsWrongOrMalformedInputs()
    {
        string stored = GuardianPinGate.HashPin("770613");

        Assert.True(GuardianPinGate.VerifyPin("770613", stored));
        Assert.True(GuardianPinGate.VerifyPin(" 770613 ", stored));
        Assert.False(GuardianPinGate.VerifyPin("770614", stored));
        Assert.False(GuardianPinGate.VerifyPin("", stored));
        Assert.False(GuardianPinGate.VerifyPin(null, stored));
        Assert.False(GuardianPinGate.VerifyPin("770613", ""));
        Assert.False(GuardianPinGate.VerifyPin("770613", "not-a-valid-hash"));
        Assert.False(GuardianPinGate.VerifyPin("770613", "pbkdf2-sha256$100$AAAA$BBBB"));
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("123")]
    [InlineData("123456789012345678901234567890123")]
    public void HashPin_RejectsInvalidPinLengths(string invalidPin)
    {
        Assert.Throws<ArgumentException>(() => GuardianPinGate.HashPin(invalidPin));
    }

    [Fact]
    public void IsProtectedActionGated_GatesDisableAndExitButNeverEmergencyReset()
    {
        var state = new AppState
        {
            LockMode = GuardianPinGate.GuardianPinLockMode,
            GuardianPinHash = GuardianPinGate.HashPin("4829")
        };

        Assert.True(GuardianPinGate.IsProtectedActionGated(state, GuardianPinGate.ProtectedAction.DisableProtection));
        Assert.True(GuardianPinGate.IsProtectedActionGated(state, GuardianPinGate.ProtectedAction.ExitApplication));

        // Anti-Lockout Contract: Emergency Network Reset MUST NEVER be gated!
        Assert.False(GuardianPinGate.IsProtectedActionGated(state, GuardianPinGate.ProtectedAction.EmergencyNetworkReset));
    }

    [Fact]
    public void IsProtectedActionGated_ReturnsFalseWhenNotInGuardianPinModeOrNoHash()
    {
        var standardState = new AppState
        {
            LockMode = "standard",
            GuardianPinHash = GuardianPinGate.HashPin("4829")
        };
        Assert.False(GuardianPinGate.IsProtectedActionGated(standardState, GuardianPinGate.ProtectedAction.DisableProtection));
        Assert.False(GuardianPinGate.IsProtectedActionGated(standardState, GuardianPinGate.ProtectedAction.ExitApplication));

        var noHashState = new AppState
        {
            LockMode = GuardianPinGate.GuardianPinLockMode,
            GuardianPinHash = ""
        };
        Assert.False(GuardianPinGate.IsProtectedActionGated(noHashState, GuardianPinGate.ProtectedAction.DisableProtection));
        Assert.False(GuardianPinGate.IsProtectedActionGated(noHashState, GuardianPinGate.ProtectedAction.ExitApplication));
        Assert.False(GuardianPinGate.IsProtectedActionGated(null, GuardianPinGate.ProtectedAction.ExitApplication));
    }
}
