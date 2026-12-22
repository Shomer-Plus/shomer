using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace ShomerDesktop;

/// <summary>
/// Pure Guardian PIN Anti-Tamper Gate for Shomer+ Windows Client (#56).
/// Uses PBKDF2-SHA256 (100,000 iterations, 16-byte random salt) and constant-time comparison
/// to gate sensitive protection actions (Disable Protection, Tray Exit) when LockMode == "guardian_pin".
/// Anti-Lockout Contract: Emergency Network Reset is NEVER gated.
/// </summary>
public static class GuardianPinGate
{
    public const string GuardianPinLockMode = "guardian_pin";
    public const string HashFormatPrefix = "pbkdf2-sha256";
    public const int Iterations = 100_000;
    public const int MinAllowedIterations = 10_000;
    public const int MaxAllowedIterations = 1_000_000;
    public const int SaltSizeBytes = 16;
    public const int HashSizeBytes = 32;
    public const int MinPinLength = 4;
    public const int MaxPinLength = 32;

    public enum ProtectedAction
    {
        DisableProtection,
        ExitApplication,
        EmergencyNetworkReset
    }

    /// <summary>
    /// Hashes a guardian PIN with PBKDF2-SHA256 (100,000 iterations, random 16-byte salt).
    /// Format: pbkdf2-sha256$&lt;iterations&gt;$&lt;base64-salt&gt;$&lt;base64-hash&gt;
    /// </summary>
    public static string HashPin(string pin)
    {
        if (string.IsNullOrWhiteSpace(pin))
        {
            throw new ArgumentException("Guardian PIN cannot be empty.", nameof(pin));
        }

        string normalized = pin.Trim();
        if (normalized.Length < MinPinLength || normalized.Length > MaxPinLength)
        {
            throw new ArgumentException(
                $"Guardian PIN length must be between {MinPinLength} and {MaxPinLength} characters.",
                nameof(pin));
        }

        byte[] salt = RandomNumberGenerator.GetBytes(SaltSizeBytes);
        byte[] derived = Rfc2898DeriveBytes.Pbkdf2(
            Encoding.UTF8.GetBytes(normalized),
            salt,
            Iterations,
            HashAlgorithmName.SHA256,
            HashSizeBytes);

        return $"{HashFormatPrefix}${Iterations}${Convert.ToBase64String(salt)}${Convert.ToBase64String(derived)}";
    }

    /// <summary>
    /// Verifies a candidate PIN against a stored PBKDF2-SHA256 hash using constant-time comparison.
    /// </summary>
    public static bool VerifyPin(string? candidatePin, string? storedHash)
    {
        if (string.IsNullOrWhiteSpace(candidatePin) || string.IsNullOrWhiteSpace(storedHash))
        {
            return false;
        }

        string[] parts = storedHash.Trim().Split('$');
        if (parts.Length != 4)
        {
            return false;
        }

        if (!string.Equals(parts[0], HashFormatPrefix, StringComparison.Ordinal))
        {
            return false;
        }

        if (!int.TryParse(parts[1], out int iterations) ||
            iterations < MinAllowedIterations ||
            iterations > MaxAllowedIterations)
        {
            return false;
        }

        byte[] salt;
        byte[] expectedHash;
        try
        {
            salt = Convert.FromBase64String(parts[2]);
            expectedHash = Convert.FromBase64String(parts[3]);
        }
        catch (FormatException)
        {
            return false;
        }

        if (salt.Length < SaltSizeBytes || expectedHash.Length != HashSizeBytes)
        {
            return false;
        }

        byte[] actualHash = Rfc2898DeriveBytes.Pbkdf2(
            Encoding.UTF8.GetBytes(candidatePin.Trim()),
            salt,
            iterations,
            HashAlgorithmName.SHA256,
            expectedHash.Length);

        return CryptographicOperations.FixedTimeEquals(actualHash, expectedHash);
    }

    /// <summary>
    /// Determines whether an action requires Guardian PIN verification.
    /// Anti-Lockout Contract: EmergencyNetworkReset is NEVER gated.
    /// </summary>
    public static bool IsProtectedActionGated(AppState? state, ProtectedAction action)
    {
        if (action == ProtectedAction.EmergencyNetworkReset)
        {
            return false;
        }

        if (state is null)
        {
            return false;
        }

        return string.Equals(state.LockMode?.Trim(), GuardianPinLockMode, StringComparison.OrdinalIgnoreCase)
               && (!string.IsNullOrWhiteSpace(state.GuardianPinHash) || state.HasGuardianPin);
    }

    private static readonly HttpClient VerifyPinHttp = new() { Timeout = TimeSpan.FromSeconds(5) };

    private static bool VerifyPinAgainstServer(string candidatePin, AppState state)
    {
        if (string.IsNullOrWhiteSpace(candidatePin) ||
            string.IsNullOrWhiteSpace(state.DeviceToken) ||
            string.IsNullOrWhiteSpace(state.ServerUrl))
        {
            return false;
        }
        try
        {
            string url = $"{state.ServerUrl.TrimEnd('/')}/api/sync/verify-pin";
            using var req = new HttpRequestMessage(HttpMethod.Post, url);
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", state.DeviceToken);
            req.Content = new StringContent(
                JsonSerializer.Serialize(new { pin = candidatePin.Trim() }),
                Encoding.UTF8,
                "application/json");
            using var resp = VerifyPinHttp.Send(req);
            if (!resp.IsSuccessStatusCode) return false;
            using var stream = resp.Content.ReadAsStream();
            using var doc = JsonDocument.Parse(stream);
            return doc.RootElement.TryGetProperty("valid", out var v) && v.ValueKind == JsonValueKind.True;
        }
        catch
        {
            // Fail closed when online PIN verification cannot be reached
            return false;
        }
    }

    /// <summary>
    /// Prompts the user for the Guardian PIN via a clean WinForms modal dialog when required.
    /// Returns true if the action is allowed (either not gated or PIN verified).
    /// </summary>
    public static bool PromptAndVerifyPin(
        IWin32Window? owner,
        AppState state,
        ProtectedAction action)
    {
        if (!IsProtectedActionGated(state, action))
        {
            return true;
        }

        bool isHebrew = string.Equals(state.Lang, "he", StringComparison.OrdinalIgnoreCase);
        string title = isHebrew ? "שומר — אימות קוד הורה (PIN)" : "Shomer — Guardian PIN Required";
        string actionDesc = action switch
        {
            ProtectedAction.DisableProtection => isHebrew ? "להשהיית ההגנה" : "to pause protection",
            ProtectedAction.ExitApplication => isHebrew ? "ליציאה משומר" : "to exit Shomer",
            _ => isHebrew ? "להמשך" : "to continue"
        };
        string promptText = isHebrew
            ? $"הזן קוד הורה (PIN) {actionDesc}:"
            : $"Enter Guardian PIN {actionDesc}:";

        using var dialog = new Form
        {
            Text = title,
            Width = 380,
            Height = 185,
            FormBorderStyle = FormBorderStyle.FixedDialog,
            StartPosition = FormStartPosition.CenterParent,
            MaximizeBox = false,
            MinimizeBox = false,
            ShowInTaskbar = false,
            RightToLeft = isHebrew ? RightToLeft.Yes : RightToLeft.No,
            RightToLeftLayout = isHebrew
        };

        var label = new Label
        {
            Text = promptText,
            Left = 18,
            Top = 18,
            Width = 330,
            AutoSize = false,
            Height = 24
        };

        var pinBox = new TextBox
        {
            Left = 18,
            Top = 48,
            Width = 330,
            UseSystemPasswordChar = true,
            MaxLength = MaxPinLength
        };

        var okBtn = new Button
        {
            Text = isHebrew ? "אישור" : "Verify",
            DialogResult = DialogResult.OK,
            Left = 180,
            Top = 96,
            Width = 80
        };

        var cancelBtn = new Button
        {
            Text = isHebrew ? "ביטול" : "Cancel",
            DialogResult = DialogResult.Cancel,
            Left = 268,
            Top = 96,
            Width = 80
        };

        dialog.Controls.Add(label);
        dialog.Controls.Add(pinBox);
        dialog.Controls.Add(okBtn);
        dialog.Controls.Add(cancelBtn);
        dialog.AcceptButton = okBtn;
        dialog.CancelButton = cancelBtn;

        if (dialog.ShowDialog(owner) != DialogResult.OK)
        {
            return false;
        }

        bool verified = !string.IsNullOrWhiteSpace(state.GuardianPinHash)
            ? VerifyPin(pinBox.Text, state.GuardianPinHash)
            : VerifyPinAgainstServer(pinBox.Text, state);
        if (verified)
        {
            return true;
        }

        MessageBox.Show(
            owner,
            isHebrew ? "קוד ה-PIN שגוי. הפעולה נחסמה." : "Incorrect Guardian PIN. Action blocked.",
            title,
            MessageBoxButtons.OK,
            MessageBoxIcon.Warning);
        return false;
    }
}
