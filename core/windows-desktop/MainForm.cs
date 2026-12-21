using System.Diagnostics;
using System.Net.Http.Headers;
using System.Reflection;
using System.Text;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace ShomerDesktop;

public sealed class MainForm : Form
{
    private readonly WebView2 _web = new() { Dock = DockStyle.Fill };
    private readonly DnsEngine _dns = new();
    private readonly BlocklistSyncManager _blocklistSync = new(
        cacheDir: Path.Combine(StateStore.DataDir, "blocklists"));
    private readonly CancellationTokenSource _blocklistSyncCts = new();
    private readonly NotifyIcon _tray = new();
    private readonly System.Windows.Forms.Timer _syncTimer = new() { Interval = 15000 };
    private static readonly HttpClient ApiHttp = new() { Timeout = TimeSpan.FromSeconds(8) };
    private static readonly TimeSpan BlocklistRefreshInterval = TimeSpan.FromHours(6);
    private static readonly TimeSpan BlocklistRetryInterval = TimeSpan.FromMinutes(15);
    private int _blocklistSyncInFlight;
    private DateTime _lastBlocklistAttemptUtc = DateTime.MinValue;

    private AppState _state = StateStore.Load();
    private readonly string _initialMode;
    private readonly bool _startMinimized;
    private readonly bool _autoEnableLock;
    private bool _exiting;

    public MainForm(string[] args)
    {
        bool isUninstall = args.Any(a => a.Equals("--uninstall", StringComparison.OrdinalIgnoreCase));
        _startMinimized = args.Any(a => a.Equals("--minimized", StringComparison.OrdinalIgnoreCase));
        _autoEnableLock = args.Any(a => a.Equals("--enable-lock", StringComparison.OrdinalIgnoreCase));

        if (isUninstall)
            _initialMode = "uninstall";
        else if (!string.IsNullOrEmpty(_state.DeviceToken))
            _initialMode = "dashboard";
        else
            _initialMode = "login";

        Text = "Shomer";
        Size = new Size(900, 600);
        MinimumSize = new Size(780, 540);
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(251, 251, 250);
        LoadEmbeddedIcon();

        Controls.Add(_web);
        BuildTray();

        Program.RegisterCrashStopHook(() =>
        {
            try { _syncTimer.Stop(); } catch { }
            try { _dns.Stop(); } catch { }
        });

        _dns.OnLog += (kind, text) =>
        {
            string line = $"{DateTime.Now:HH:mm:ss}  ·  {text}";
            PostToWeb(new { type = "log", kind, text = line });
        };

        _syncTimer.Tick += async (_, _) =>
        {
            await SyncPolicyAsync();
            if (InstallerOps.IsAdministrator() && !_state.IsPaused && _state.SystemLockActive && _dns.ListeningPort == 53)
            {
                _ = Task.Run(() => InstallerOps.ReapplyAdapterDnsIfAdmin(_dns));
            }
        };

        Load += async (_, _) => await InitWebViewAsync();
        FormClosing += (_, e) =>
        {
            if (!_exiting && e.CloseReason == CloseReason.UserClosing && !string.IsNullOrEmpty(_state.DeviceToken) && _initialMode == "dashboard")
            {
                e.Cancel = true;
                Hide();
            }
            else
            {
                ShutdownAndRestoreNetwork();
            }
        };
    }

    private void ShutdownAndRestoreNetwork()
    {
        try { _blocklistSyncCts.Cancel(); } catch { }
        try { _syncTimer.Stop(); } catch { }
        try { _dns.Dispose(); } catch { }
        try { _tray.Visible = false; } catch { }

        if (_state.SystemLockActive || InstallerOps.IsAdministrator())
        {
            InstallerOps.RestoreNetworkSettings(forceElevateIfNeeded: _state.SystemLockActive);
            _state.SystemLockActive = false;
            StateStore.Save(_state);
        }
    }

    private void LoadEmbeddedIcon()
    {
        try
        {
            using var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("ShomerDesktop.shomer.ico");
            if (s is not null) Icon = new Icon(s);
        }
        catch { }
    }

    private void BuildTray()
    {
        var menu = new ContextMenuStrip();
        menu.Items.Add("Open Shomer / פתח את שומר", null, (_, _) => { Show(); WindowState = FormWindowState.Normal; Activate(); });
        menu.Items.Add("Open Web Dashboard / לוח הבקרה", null, (_, _) => OpenWebDashboard());
        menu.Items.Add("Sync Now / סנכרן עכשיו", null, async (_, _) =>
        {
            await SyncPolicyAsync();
            _ = SyncBlocklistsSafelyAsync(force: true);
        });
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("Pause / Resume Protection / השהה / הפעל הגנה", null, async (_, _) =>
        {
            if (_state.IsPaused) await ResumeProtectionAsync();
            else if (GuardianPinGate.PromptAndVerifyPin(this, _state, GuardianPinGate.ProtectedAction.DisableProtection))
                await DisableProtectionAsync();
        });
        menu.Items.Add("Emergency Reset Network / איפוס רשת חירום", null, async (_, _) => await EmergencyResetNetworkAsync());
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("Exit / יציאה", null, (_, _) =>
        {
            if (GuardianPinGate.PromptAndVerifyPin(this, _state, GuardianPinGate.ProtectedAction.ExitApplication))
            {
                _exiting = true;
                Close();
            }
        });

        _tray.Icon = Icon ?? SystemIcons.Shield;
        _tray.Text = "Shomer — Content Protection";
        _tray.ContextMenuStrip = menu;
        _tray.Visible = true;
        _tray.DoubleClick += (_, _) => { Show(); WindowState = FormWindowState.Normal; Activate(); };
    }

    private async Task InitWebViewAsync()
    {
        string userData = Path.Combine(StateStore.DataDir, "WebView2");
        Directory.CreateDirectory(userData);
        var env = await CoreWebView2Environment.CreateAsync(null, userData);
        await _web.EnsureCoreWebView2Async(env);

        _web.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
        _web.CoreWebView2.Settings.AreDevToolsEnabled = false;
        _web.CoreWebView2.Settings.IsStatusBarEnabled = false;
        _web.CoreWebView2.WebMessageReceived += async (_, e) => await HandleWebMessageAsync(e.TryGetWebMessageAsString());

        using var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("ShomerDesktop.ui.index.html")!;
        using var sr = new StreamReader(s, Encoding.UTF8);
        _web.NavigateToString(sr.ReadToEnd());

        if (_startMinimized && _initialMode == "dashboard")
        {
            Hide();
            await StartProtectionIfPairedAsync();
        }
    }

    private async Task StartProtectionIfPairedAsync()
    {
        if (string.IsNullOrEmpty(_state.DeviceToken)) return;
        _state.IsAdmin = InstallerOps.IsAdministrator();

        if (_state.IsPaused)
        {
            _dns.Stop();
            _state.DnsEndpoint = "";
            _state.SystemLockActive = false;
            _syncTimer.Start();
            _ = SyncPolicyAsync();
            return;
        }

        _dns.ApplyPolicy(_state);
        _dns.Start(tryPort53: _state.IsAdmin);
        _state.DnsEndpoint = _dns.ListeningPort > 0 ? $"127.0.0.1:{_dns.ListeningPort}" : "";
        _syncTimer.Start();

        if (_autoEnableLock && _state.IsAdmin)
        {
            await EnableSystemLockAsync();
        }

        _ = SyncPolicyAsync();
        _ = SyncBlocklistsSafelyAsync(force: true);
    }

    private async Task DisableProtectionAsync()
    {
        _state.IsPaused = true;
        _dns.Stop();
        _state.DnsEndpoint = "";

        if (_state.SystemLockActive || InstallerOps.IsAdministrator())
        {
            await Task.Run(() => InstallerOps.RestoreNetworkSettings(forceElevateIfNeeded: _state.SystemLockActive));
            _state.SystemLockActive = false;
        }

        StateStore.Save(_state);
        PostToWeb(new { type = "state_update", state = _state });
        PostToWeb(new { type = "log", kind = "sync", text = $"{DateTime.Now:HH:mm:ss}  ·  Protection paused — Original OS DNS restored" });
    }

    private async Task ResumeProtectionAsync()
    {
        _state.IsPaused = false;
        _state.IsAdmin = InstallerOps.IsAdministrator();
        _dns.ApplyPolicy(_state);
        _dns.Start(tryPort53: _state.IsAdmin);
        _state.DnsEndpoint = _dns.ListeningPort > 0 ? $"127.0.0.1:{_dns.ListeningPort}" : "";
        _state.SystemLockActive = false;
        StateStore.Save(_state);

        PostToWeb(new { type = "state_update", state = _state });
        PostToWeb(new { type = "log", kind = "sync", text = $"{DateTime.Now:HH:mm:ss}  ·  Protection resumed ({_state.DnsEndpoint})" });
        await SyncPolicyAsync();
    }

    private async Task EmergencyResetNetworkAsync()
    {
        _state.IsPaused = true;
        _dns.Stop();
        _state.DnsEndpoint = "";
        _state.SystemLockActive = false;
        StateStore.Save(_state);

        bool ok = await Task.Run(() => InstallerOps.RestoreNetworkSettings(forceElevateIfNeeded: true));
        PostToWeb(new { type = "state_update", state = _state });
        PostToWeb(new
        {
            type = "emergency_reset_result",
            ok,
            message = ok
                ? (_state.Lang == "he"
                    ? "איפוס הרשת הושלם בהצלחה! ה-DNS, חומת האש ומדיניות הדפדפנים שוחזרו למצב אוטומטי."
                    : "Emergency network reset complete! DNS, Firewall, and browser DoH policies restored to automatic.")
                : (_state.Lang == "he"
                    ? "נדרשת הרשאת מנהל לאיפוס הרשת. אשר את חלון ה-UAC או הפעל את Reset-ShomerNetwork.ps1."
                    : "Administrator permission is required to reset network settings. Approve UAC or run Reset-ShomerNetwork.ps1.")
        });
        PostToWeb(new
        {
            type = "log",
            kind = ok ? "sync" : "blocked",
            text = $"{DateTime.Now:HH:mm:ss}  ·  Emergency Network Reset: {(ok ? "SUCCESS" : "ADMIN REQUIRED")}"
        });
    }

    private async Task HandleWebMessageAsync(string raw)
    {
        try
        {
            using var doc = JsonDocument.Parse(raw);
            string action = doc.RootElement.GetProperty("action").GetString() ?? "";
            var payload = doc.RootElement.TryGetProperty("payload", out var p) ? p : default;

            switch (action)
            {
                case "ready":
                    if (_initialMode == "dashboard") await StartProtectionIfPairedAsync();
                    _state.IsAdmin = InstallerOps.IsAdministrator();
                    PostToWeb(new
                    {
                        type = "init",
                        mode = _initialMode,
                        machineName = Environment.MachineName,
                        state = _state
                    });
                    if (_initialMode == "uninstall") await CheckUninstallPermissionAsync();
                    break;

                case "set_lang":
                    _state.Lang = payload.GetProperty("lang").GetString() ?? "he";
                    StateStore.Save(_state);
                    break;

                case "run_login":
                    await RunLoginAsync(payload);
                    break;

                case "sync_now":
                    await SyncPolicyAsync();
                    _ = SyncBlocklistsSafelyAsync(force: true);
                    break;

                case "run_live_check":
                    _ = Task.Run(RunQuickLiveCheck);
                    break;

                case "disable_protection":
                    if (GuardianPinGate.PromptAndVerifyPin(this, _state, GuardianPinGate.ProtectedAction.DisableProtection))
                        await DisableProtectionAsync();
                    break;

                case "resume_protection":
                    await ResumeProtectionAsync();
                    break;

                case "emergency_reset":
                    await EmergencyResetNetworkAsync();
                    break;

                case "switch_account":
                    if (!GuardianPinGate.PromptAndVerifyPin(this, _state, GuardianPinGate.ProtectedAction.DisableProtection))
                    {
                        break;
                    }
                    if (!_state.SystemLockActive || _state.AllowRemoteUninstall)
                    {
                        _syncTimer.Stop();
                        _dns.Stop();
                        if (_state.SystemLockActive || InstallerOps.IsAdministrator())
                        {
                            await Task.Run(() => InstallerOps.RestoreNetworkSettings(forceElevateIfNeeded: _state.SystemLockActive));
                        }
                        _state.SystemLockActive = false;
                        _state.IsPaused = false;
                        _state.DnsEndpoint = "";
                        _state.DeviceToken = "";
                        StateStore.Save(_state);
                        PostToWeb(new { type = "init", mode = "login", machineName = Environment.MachineName, state = _state });
                    }
                    else
                    {
                        PostToWeb(new
                        {
                            type = "uninstall_status",
                            allowed = false,
                            message = _state.Lang == "he"
                                ? "לא ניתן להחליף חשבון בזמן שנעילת מנהל פעילה — אפשר הסרה מרחוק בלוח הבקרה תחילה."
                                : "Cannot switch account while Admin Lock is active — unlock in Web Dashboard first."
                        });
                    }
                    break;

                case "open_web":
                    OpenWebDashboard();
                    break;

                case "minimize_tray":
                    Hide();
                    break;

                case "enable_system_lock":
                    await EnableSystemLockAsync();
                    break;

                case "check_uninstall":
                    await CheckUninstallPermissionAsync();
                    break;

                case "confirm_uninstall":
                    if (_state.AllowRemoteUninstall)
                    {
                        _syncTimer.Stop();
                        _dns.Stop();
                        _state.SystemLockActive = false;
                        InstallerOps.PerformUninstall();
                        MessageBox.Show(
                            _state.Lang == "he" ? "שומר הוסר בהצלחה והגדרות הרשת שוחזרו." : "Shomer has been uninstalled and network settings restored.",
                            "Shomer", MessageBoxButtons.OK, MessageBoxIcon.Information);
                        _exiting = true;
                        Close();
                    }
                    break;
            }
        }
        catch { }
    }

    private async Task RunLoginAsync(JsonElement payload)
    {
        try
        {
            string authTab = payload.GetProperty("authTab").GetString() ?? "email";
            string rawServer = payload.TryGetProperty("serverUrl", out var sv) ? (sv.GetString() ?? "") : "";
            string server = string.IsNullOrWhiteSpace(rawServer) ? StateStore.DefaultServerUrl : rawServer.Trim().TrimEnd('/');
            if (!Uri.TryCreate(server, UriKind.Absolute, out var serverUri) ||
                (!string.Equals(serverUri.Scheme, "https", StringComparison.OrdinalIgnoreCase) &&
                 !(string.Equals(serverUri.Scheme, "http", StringComparison.OrdinalIgnoreCase) &&
                   (string.Equals(serverUri.Host, "localhost", StringComparison.OrdinalIgnoreCase) || serverUri.Host == "127.0.0.1"))))
            {
                PostToWeb(new { type = "login_error", message = _state.Lang == "he" ? "כתובת שרת חייבת להשתמש ב-HTTPS מאובטח." : "Server URL must use HTTPS." });
                return;
            }
            string devName = (payload.GetProperty("deviceName").GetString() ?? Environment.MachineName).Trim();

            string endpoint = authTab == "email" ? $"{server}/api/sync/login-pair" : $"{server}/api/sync/pair";
            object reqBody = authTab == "email"
                ? new { email = payload.GetProperty("email").GetString(), password = payload.GetProperty("password").GetString(), deviceName = devName }
                : new { code = (payload.GetProperty("code").GetString() ?? "").Trim().ToUpperInvariant() };

            using var content = new StringContent(JsonSerializer.Serialize(reqBody), Encoding.UTF8, "application/json");
            using var resp = await ApiHttp.PostAsync(endpoint, content);
            string body = await resp.Content.ReadAsStringAsync();

            if (!resp.IsSuccessStatusCode)
            {
                string errMsg = _state.Lang == "he"
                    ? $"שגיאת התחברות ({(int)resp.StatusCode}): בדוק אימייל/סיסמה או קוד חיבור ושהאתר רץ."
                    : $"Sign-in failed ({(int)resp.StatusCode}): check email/password or pairing code.";
                PostToWeb(new { type = "login_error", message = errMsg });
                return;
            }

            using var jdoc = JsonDocument.Parse(body);
            var root = jdoc.RootElement;
            _state.ServerUrl = server;
            _state.DeviceToken = root.GetProperty("deviceToken").GetString() ?? "";
            _state.IsPaused = false;
            if (root.TryGetProperty("familyName", out var fn)) _state.FamilyName = fn.GetString() ?? "";
            if (root.TryGetProperty("device", out var dev))
            {
                _state.DeviceName = dev.TryGetProperty("name", out var dn) ? (dn.GetString() ?? devName) : devName;
                if (dev.TryGetProperty("policy", out var pol)) ApplyPolicyJson(pol);
            }
            StateStore.Save(_state);

            await StartProtectionIfPairedAsync();
            PostToWeb(new { type = "login_success", state = _state });
        }
        catch (Exception ex)
        {
            PostToWeb(new { type = "login_error", message = ex.Message });
        }
    }

    private async Task SyncPolicyAsync()
    {
        if (string.IsNullOrEmpty(_state.DeviceToken)) return;
        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, $"{_state.ServerUrl.TrimEnd('/')}/api/sync/policy");
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _state.DeviceToken);
            using var resp = await ApiHttp.SendAsync(req);
            if (resp.StatusCode == System.Net.HttpStatusCode.NotFound || resp.StatusCode == System.Net.HttpStatusCode.Unauthorized)
            {
                _syncTimer.Stop();
                _dns.Stop();
                if (_state.SystemLockActive || InstallerOps.IsAdministrator())
                {
                    await Task.Run(() => InstallerOps.RestoreNetworkSettings(forceElevateIfNeeded: _state.SystemLockActive));
                }
                _state.SystemLockActive = false;
                _state.DnsEndpoint = "";
                _state.DeviceToken = "";
                StateStore.Save(_state);
                PostToWeb(new { type = "init", mode = "login", machineName = Environment.MachineName, state = _state });
                return;
            }
            if (!resp.IsSuccessStatusCode) return;

            using var jdoc = JsonDocument.Parse(await resp.Content.ReadAsStringAsync());
            var root = jdoc.RootElement;
            string prevLevel = _state.Level;
            var prevCategories = string.Join(",", _state.EnabledCategories ?? []);
            if (root.TryGetProperty("policyVersion", out var pv)) _state.PolicyVersion = pv.GetInt32();
            if (root.TryGetProperty("policy", out var pol)) ApplyPolicyJson(pol);
            if (root.TryGetProperty("effectiveDnsFilter", out var eff))
            {
                if (TryReadStringList(eff, "blockedDomains", out var effBlk)) _state.EffectiveBlockedDomains = effBlk;
                if (TryReadStringList(eff, "allowedDomains", out var effAlw)) _state.EffectiveAllowedDomains = effAlw;
                if (TryReadStringList(eff, "explicitAllowedDomains", out var effExp)) _state.EffectiveExplicitAllowedDomains = effExp;
                if (eff.TryGetProperty("allowlistOnly", out var effOnly) && effOnly.ValueKind is JsonValueKind.True or JsonValueKind.False)
                    _state.EffectiveAllowlistOnly = effOnly.GetBoolean();
            }
            _state.IsAdmin = InstallerOps.IsAdministrator();
            _state.DnsEndpoint = (!_state.IsPaused && _dns.ListeningPort > 0) ? $"127.0.0.1:{_dns.ListeningPort}" : "";
            StateStore.Save(_state);
            _dns.ApplyPolicy(_state);

            bool policyCategoriesChanged =
                !string.Equals(prevLevel, _state.Level, StringComparison.OrdinalIgnoreCase) ||
                !string.Equals(prevCategories, string.Join(",", _state.EnabledCategories ?? []), StringComparison.OrdinalIgnoreCase);
            if (!_state.IsPaused)
            {
                _ = SyncBlocklistsSafelyAsync(force: policyCategoriesChanged);
            }

            PostToWeb(new { type = "state_update", state = _state });
            PostToWeb(new { type = "log", kind = "sync", text = $"{DateTime.Now:HH:mm:ss}  ·  Synced Policy v{_state.PolicyVersion} ({_state.Level})" });
        }
        catch { }
    }

    /// <summary>
    /// Safely refreshes HaGeZi/OISD blocklists in the background without ever throwing
    /// or interrupting local DNS / Anti-Lockout when offline or when releases return 404.
    /// </summary>
    private async Task SyncBlocklistsSafelyAsync(bool force = false)
    {
        if (_exiting || _blocklistSyncCts.IsCancellationRequested) return;

        var elapsed = DateTime.UtcNow - _lastBlocklistAttemptUtc;
        var minInterval = _dns.SyncedPackDomainCount > 0 ? BlocklistRefreshInterval : BlocklistRetryInterval;
        if (!force && elapsed < minInterval) return;

        if (Interlocked.CompareExchange(ref _blocklistSyncInFlight, 1, 0) != 0) return;

        try
        {
            _lastBlocklistAttemptUtc = DateTime.UtcNow;
            string level = _state.Level;
            var categories = (_state.EnabledCategories ?? []).ToArray();

            var result = await Task.Run(
                () => _blocklistSync.SyncAsync(_dns, level, categories, _blocklistSyncCts.Token),
                _blocklistSyncCts.Token);

            if (result.PacksLoaded > 0 && result.TotalDomains > 0)
            {
                PostToWeb(new
                {
                    type = "log",
                    kind = "sync",
                    text = $"{DateTime.Now:HH:mm:ss}  ·  Synced {result.TotalDomains:N0} OSS blocklist domains ({result.PacksLoaded} packs)"
                });
            }
        }
        catch
        {
            // Offline, HTTP 404 (release not yet published), or shutdown cancellation:
            // preserve existing DNS engine domains untouched and never interrupt Anti-Lockout.
        }
        finally
        {
            Interlocked.Exchange(ref _blocklistSyncInFlight, 0);
        }
    }

    private async Task CheckUninstallPermissionAsync()
    {
        await SyncPolicyAsync();
        string msg = _state.AllowRemoteUninstall
            ? (_state.Lang == "he" ? "הרשאת הסרה מרחוק מאושרת. ניתן להסיר עכשיו." : "Remote uninstall approved. You can uninstall now.")
            : (_state.Lang == "he" ? "הסרה חסומה מרחוק ע\"י החשבון המשפחתי." : "Uninstall is locked remotely by your Family Account.");
        PostToWeb(new { type = "uninstall_status", allowed = _state.AllowRemoteUninstall, message = msg });
    }

    private void ApplyPolicyJson(JsonElement pol)
    {
        if (pol.TryGetProperty("level", out var lv)) _state.Level = lv.GetString() ?? "kosher";
        if (pol.TryGetProperty("blockGoogleImages", out var bi)) _state.BlockGoogleImages = bi.GetBoolean();
        if (pol.TryGetProperty("enforceSafeSearch", out var ss)) _state.EnforceSafeSearch = ss.GetBoolean();
        if (pol.TryGetProperty("allowRemoteUninstall", out var ru)) _state.AllowRemoteUninstall = ru.GetBoolean();
        if (pol.TryGetProperty("lockMode", out var lm) && !string.IsNullOrWhiteSpace(lm.GetString()))
            _state.LockMode = lm.GetString()!.Trim();
        if (pol.TryGetProperty("guardianPinHash", out var pinHash))
            _state.GuardianPinHash = pinHash.GetString() ?? "";
        if (pol.TryGetProperty("hasGuardianPin", out var hasPin) && hasPin.ValueKind is JsonValueKind.True or JsonValueKind.False)
            _state.HasGuardianPin = hasPin.GetBoolean();

        if (TryReadStringList(pol, "allowedAppIds", out var apps)) _state.AllowedAppIds = apps;
        if (TryReadStringList(pol, "enabledCategories", out var cats)) _state.EnabledCategories = cats;
        if (TryReadStringList(pol, "customBlocklist", out var blk)) _state.CustomBlocklist = blk;
        if (TryReadStringList(pol, "customAllowlist", out var alw)) _state.CustomAllowlist = alw;
    }

    private static bool TryReadStringList(JsonElement obj, string propName, out List<string> result)
    {
        result = [];
        if (!obj.TryGetProperty(propName, out var arr) || arr.ValueKind != JsonValueKind.Array)
            return false;
        foreach (var item in arr.EnumerateArray())
        {
            var s = item.GetString();
            if (!string.IsNullOrWhiteSpace(s)) result.Add(s.Trim());
        }
        return true;
    }

    private async Task EnableSystemLockAsync()
    {
        if (!InstallerOps.IsAdministrator())
        {
            try
            {
                // Release local DNS port & stop sync timer BEFORE spawning elevated instance (prevents port/DNS handoff race)
                _syncTimer.Stop();
                _dns.Stop();
                string target = InstallerOps.GetCurrentExePath();
                Process.Start(new ProcessStartInfo(target, "--enable-lock")
                {
                    Verb = "runas",
                    UseShellExecute = true
                });
                _exiting = true;
                Close();
            }
            catch (Exception ex)
            {
                _dns.Start(tryPort53: false);
                _syncTimer.Start();
                PostToWeb(new { type = "system_lock_error", message = ex.Message });
            }
            return;
        }

        // Bind-Before-Lock: ensure local DNS is bound to port 53 FIRST
        _state.IsPaused = false;
        _dns.ApplyPolicy(_state);
        if (_dns.ListeningPort != 53 || !_dns.IsRunning)
        {
            _dns.Start(tryPort53: true);
        }

        var (success, message) = await InstallerOps.EnableSystemWideLockAsync(_dns);
        if (!success)
        {
            _state.SystemLockActive = false;
            _state.DnsEndpoint = _dns.ListeningPort > 0 ? $"127.0.0.1:{_dns.ListeningPort}" : "";
            StateStore.Save(_state);
            PostToWeb(new { type = "state_update", state = _state });
            PostToWeb(new { type = "system_lock_error", message });
            PostToWeb(new { type = "log", kind = "blocked", text = $"{DateTime.Now:HH:mm:ss}  ·  System Lock ABORTED: {message}" });
            return;
        }

        _state.IsAdmin = true;
        _state.SystemLockActive = true;
        _state.DnsEndpoint = "127.0.0.1:53";
        StateStore.Save(_state);
        PostToWeb(new { type = "state_update", state = _state });
        PostToWeb(new { type = "log", kind = "sync", text = $"{DateTime.Now:HH:mm:ss}  ·  System-Wide Admin Lock ACTIVE (127.0.0.1:53 verified)" });
    }

    private void RunQuickLiveCheck()
    {
        if (_dns.ListeningPort == 0)
        {
            PostToWeb(new { type = "log", kind = "blocked", text = $"{DateTime.Now:HH:mm:ss}  ·  DNS Engine is paused — resume protection to test." });
            return;
        }
        string[] tests = ["shomer-health.local", "pornhub.com", "croxyproxy.com", "www.google.com", "chase.com"];
        foreach (var dom in tests)
        {
            try
            {
                using var udp = new System.Net.Sockets.UdpClient();
                udp.Client.ReceiveTimeout = 3000;
                var q = DnsEngine.BuildDnsAQuery(dom);
                udp.Send(q, q.Length, new System.Net.IPEndPoint(System.Net.IPAddress.Loopback, _dns.ListeningPort));
                var ep = new System.Net.IPEndPoint(System.Net.IPAddress.Any, 0);
                var resp = udp.Receive(ref ep);
                int rcode = resp.Length >= 4 ? (resp[3] & 0x0F) : -1;
                if (rcode == 0 && (dom == "chase.com" || dom == "shomer-health.local"))
                    PostToWeb(new { type = "log", kind = "sync", text = $"{DateTime.Now:HH:mm:ss}  ·  ALLOWED  {dom} (OK)" });
            }
            catch { }
        }
    }

    private void OpenWebDashboard()
    {
        try { Process.Start(new ProcessStartInfo($"{_state.ServerUrl.TrimEnd('/')}/dashboard") { UseShellExecute = true }); } catch { }
    }

    private void PostToWeb(object payload)
    {
        if (IsDisposed || _web.CoreWebView2 is null) return;
        string json = JsonSerializer.Serialize(payload);
        if (InvokeRequired)
            BeginInvoke(() => { try { _web.CoreWebView2?.ExecuteScriptAsync($"window.onNativeMessage({json})"); } catch { } });
        else
            try { _web.CoreWebView2?.ExecuteScriptAsync($"window.onNativeMessage({json})"); } catch { }
    }
}
