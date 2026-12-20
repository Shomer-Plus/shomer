using ShomerDesktop;
using Xunit;

namespace ShomerDesktop.Tests;

/// <summary>
/// Pure unit tests for ServiceManagerOps sc.exe command specifications.
/// NEVER invokes sc.exe or mutates Windows Services on the host OS.
/// </summary>
public sealed class ServiceManagerOpsTests
{
    [Fact]
    public void BuildInstallCommands_GeneratesLocalSystemAutoStartAndRecoverySpecs()
    {
        const string exePath = @"C:\Program Files\Shomer\Shomer.exe";
        var commands = ServiceManagerOps.BuildInstallCommands(exePath);

        Assert.Equal(5, commands.Count);
        Assert.All(commands, c => Assert.Equal("sc.exe", c.FileName));

        var create = commands[0];
        Assert.Equal("create_service", create.Purpose);
        Assert.Contains($"create {ServiceManagerOps.ServiceName}", create.Arguments, StringComparison.Ordinal);
        Assert.Contains(@"binPath= ""\""C:\Program Files\Shomer\Shomer.exe\"" --service""", create.Arguments, StringComparison.Ordinal);
        Assert.Contains("start= auto", create.Arguments, StringComparison.Ordinal);
        Assert.Contains("obj= LocalSystem", create.Arguments, StringComparison.Ordinal);

        var recovery = commands[2];
        Assert.Equal("configure_recovery", recovery.Purpose);
        Assert.Equal(
            $"failure {ServiceManagerOps.ServiceName} reset= 60 actions= restart/5000/restart/5000/restart/5000",
            recovery.Arguments);

        var start = commands[4];
        Assert.Equal("start_service", start.Purpose);
        Assert.Equal($"start {ServiceManagerOps.ServiceName}", start.Arguments);
    }

    [Fact]
    public void BuildUninstallCommands_StopsThenDeletesServiceCleanly()
    {
        var commands = ServiceManagerOps.BuildUninstallCommands();

        Assert.Equal(2, commands.Count);
        Assert.Equal("sc.exe", commands[0].FileName);
        Assert.Equal($"stop {ServiceManagerOps.ServiceName}", commands[0].Arguments);
        Assert.Equal("sc.exe", commands[1].FileName);
        Assert.Equal($"delete {ServiceManagerOps.ServiceName}", commands[1].Arguments);
    }

    [Fact]
    public void BuildQueryCommand_TargetsShomerDnsService()
    {
        var query = ServiceManagerOps.BuildQueryCommand();
        Assert.Equal("sc.exe", query.FileName);
        Assert.Equal($"query {ServiceManagerOps.ServiceName}", query.Arguments);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData(@"C:\Program Files\Shomer\Shomer.bat")]
    [InlineData(@"C:\Shomer\Shomer.exe"" & calc.exe")]
    [InlineData(@"C:\Shomer\Shomer.exe | whoami")]
    [InlineData("C:\\Shomer\\Shomer.exe\nsc delete foo")]
    public void BuildInstallCommands_RejectsUnsafeExePaths(string unsafePath)
    {
        Assert.Throws<ArgumentException>(() => ServiceManagerOps.BuildInstallCommands(unsafePath));
    }
}
