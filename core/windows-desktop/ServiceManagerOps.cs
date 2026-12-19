using System.Diagnostics;

namespace ShomerDesktop;

/// <summary>
/// Pure, unit-testable Windows Service Control Manager (sc.exe) command specification builder
/// and runtime manager for ShomerDnsService (LocalSystem headless service mode, #56).
/// Anti-Lockout Contract: Uninstall teardown always stops and deletes ShomerDnsService cleanly.
/// </summary>
public static class ServiceManagerOps
{
    public const string ServiceName = "ShomerDnsService";
    public const string ServiceDisplayName = "Shomer Content Protection DNS Service";
    public const string ServiceDescription = "On-device DNS content protection and anti-tamper service for Shomer.";
    public const string ServiceArgFlag = "--service";
    public const string ServiceAccount = "LocalSystem";
    public const int FailureResetSeconds = 60;
    public const int RestartDelayMs = 5000;
    private const int CommandTimeoutMs = 15000;

    public sealed record ServiceCommandSpec(string FileName, string Arguments, string Purpose);

    /// <summary>
    /// Validates an executable path before embedding it into an sc.exe binPath argument.
    /// Rejects quotes, control characters, and shell metacharacters.
    /// </summary>
    public static string ValidateExePath(string exePath)
    {
        if (string.IsNullOrWhiteSpace(exePath))
        {
            throw new ArgumentException("Executable path cannot be empty.", nameof(exePath));
        }

        string trimmed = exePath.Trim();
        foreach (char c in trimmed)
        {
            if (char.IsControl(c) || c is '"' or '&' or '|' or ';' or '<' or '>' or '`' or '$')
            {
                throw new ArgumentException(
                    $"Executable path contains unsafe character '{c}'.",
                    nameof(exePath));
            }
        }

        if (!trimmed.EndsWith(".exe", StringComparison.OrdinalIgnoreCase))
        {
            throw new ArgumentException("Executable path must reference a .exe binary.", nameof(exePath));
        }

        return trimmed;
    }

    /// <summary>
    /// Builds the ordered sc.exe command sequence to create, configure recovery actions for,
    /// and start ShomerDnsService under LocalSystem with automatic restart on failure.
    /// </summary>
    public static IReadOnlyList<ServiceCommandSpec> BuildInstallCommands(string exePath)
    {
        string safeExe = ValidateExePath(exePath);
        string binPath = $"\\\"{safeExe}\\\" {ServiceArgFlag}";
        string failureActions = $"restart/{RestartDelayMs}/restart/{RestartDelayMs}/restart/{RestartDelayMs}";

        return
        [
            new ServiceCommandSpec(
                "sc.exe",
                $"create {ServiceName} binPath= \"{binPath}\" start= auto obj= {ServiceAccount} DisplayName= \"{ServiceDisplayName}\"",
                "create_service"),
            new ServiceCommandSpec(
                "sc.exe",
                $"description {ServiceName} \"{ServiceDescription}\"",
                "set_description"),
            new ServiceCommandSpec(
                "sc.exe",
                $"failure {ServiceName} reset= {FailureResetSeconds} actions= {failureActions}",
                "configure_recovery"),
            new ServiceCommandSpec(
                "sc.exe",
                $"failureflag {ServiceName} 1",
                "enable_failure_actions_on_non_crash_exit"),
            new ServiceCommandSpec(
                "sc.exe",
                $"start {ServiceName}",
                "start_service")
        ];
    }

    /// <summary>
    /// Builds the ordered sc.exe teardown sequence to stop and delete ShomerDnsService on uninstall.
    /// </summary>
    public static IReadOnlyList<ServiceCommandSpec> BuildUninstallCommands() =>
    [
        new ServiceCommandSpec("sc.exe", $"stop {ServiceName}", "stop_service"),
        new ServiceCommandSpec("sc.exe", $"delete {ServiceName}", "delete_service")
    ];

    /// <summary>
    /// Builds the sc.exe query command for checking service status.
    /// </summary>
    public static ServiceCommandSpec BuildQueryCommand() =>
        new("sc.exe", $"query {ServiceName}", "query_service");

    /// <summary>
    /// Installs and starts ShomerDnsService. Requires Administrator privileges.
    /// </summary>
    public static bool InstallService(string exePath)
    {
        if (!InstallerOps.IsAdministrator())
        {
            return false;
        }

        var commands = BuildInstallCommands(exePath);
        bool allSucceeded = true;
        foreach (var cmd in commands)
        {
            int exitCode = RunHidden(cmd.FileName, cmd.Arguments);
            // sc.exe create returns 1073 if service already exists; sc.exe start returns 1056 if already running
            bool acceptable = exitCode == 0 ||
                              (cmd.Purpose == "create_service" && exitCode == 1073) ||
                              (cmd.Purpose == "start_service" && exitCode == 1056);
            if (!acceptable)
            {
                allSucceeded = false;
            }
        }

        return allSucceeded;
    }

    /// <summary>
    /// Stops and deletes ShomerDnsService cleanly on uninstall. Requires Administrator privileges.
    /// </summary>
    public static bool UninstallService()
    {
        if (!InstallerOps.IsAdministrator())
        {
            return false;
        }

        foreach (var cmd in BuildUninstallCommands())
        {
            RunHidden(cmd.FileName, cmd.Arguments);
        }

        return true;
    }

    private static int RunHidden(string exe, string args)
    {
        try
        {
            using var p = Process.Start(new ProcessStartInfo(exe, args)
            {
                WindowStyle = ProcessWindowStyle.Hidden,
                CreateNoWindow = true,
                UseShellExecute = false
            });
            if (p is null) return -1;
            p.WaitForExit(CommandTimeoutMs);
            return p.HasExited ? p.ExitCode : -1;
        }
        catch
        {
            return -1;
        }
    }
}
