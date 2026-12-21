<#
.SYNOPSIS
    Shomer Emergency Network Reset — Restores Windows DNS, Firewall, and Browser DoH settings.
.DESCRIPTION
    Safely resets all network adapters (IPv4 & IPv6, Up and Down) to automatic DHCP DNS,
    removes all Shomer-* Windows Firewall rules, removes Shomer HKLM browser DoH policies
    (Chrome, Edge, Brave, Firefox), removes any legacy ShomerProtectionService scheduled task,
    and flushes the Windows DNS cache.
#>
param(
    [switch]$Silent
)

$ErrorActionPreference = "SilentlyContinue"

# Self-elevate to Administrator if not already elevated
$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    $argList = @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$PSCommandPath`"")
    if ($Silent) { $argList += "-Silent" }
    try {
        Start-Process -FilePath "powershell.exe" -ArgumentList $argList -Verb RunAs -Wait
    } catch {
        if (-not $Silent) {
            Write-Host "Administrator permission is required to reset network settings." -ForegroundColor Red
        }
        exit 1
    }
    exit 0
}

if (-not $Silent) {
    Write-Host "=== Shomer Emergency Network Reset ===" -ForegroundColor Cyan
}

# 1. Stop ShomerDnsService (so it does not re-lock DNS) and remove any legacy scheduled task
sc.exe stop ShomerDnsService 2>$null | Out-Null
schtasks.exe /Delete /F /TN "ShomerProtectionService" 2>$null | Out-Null

# 2. Reset DNS to automatic DHCP on ALL network adapters (IPv4 & IPv6, Up and Down)
try {
    Get-NetAdapter -ErrorAction SilentlyContinue | ForEach-Object {
        Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ResetServerAddresses -ErrorAction SilentlyContinue
    }
    if (-not $Silent) { Write-Host "[OK] Reset DNS to automatic (DHCP) on all network adapters." -ForegroundColor Green }
} catch {}

# 3. Remove all Shomer-* Windows Firewall rules (including Shomer-Block-DoT-853 TCP/UDP 853)
try {
    Get-NetFirewallRule -DisplayName "Shomer-*" -ErrorAction SilentlyContinue | Remove-NetFirewallRule -ErrorAction SilentlyContinue
    Remove-NetFirewallRule -DisplayName "Shomer-Block-DoT-853*" -ErrorAction SilentlyContinue
    if (-not $Silent) { Write-Host "[OK] Removed all Shomer-* Windows Firewall rules (including DoT/DoQ 853)." -ForegroundColor Green }
} catch {}

# 4. Remove all HKLM browser & Windows 11 DoH Group Policy values (Chrome, Edge, Brave, Opera, Firefox)
reg.exe delete "HKLM\SOFTWARE\Policies\Google\Chrome" /v DnsOverHttpsMode /f 2>$null | Out-Null
reg.exe delete "HKLM\SOFTWARE\Policies\Microsoft\Edge" /v DnsOverHttpsMode /f 2>$null | Out-Null
reg.exe delete "HKLM\SOFTWARE\Policies\BraveSoftware\Brave" /v DnsOverHttpsMode /f 2>$null | Out-Null
reg.exe delete "HKLM\SOFTWARE\Policies\Opera Software\Opera Stable" /v DnsOverHttpsMode /f 2>$null | Out-Null
reg.exe delete "HKLM\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHTTPS" /v Enabled /f 2>$null | Out-Null
reg.exe delete "HKLM\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHTTPS" /v Locked /f 2>$null | Out-Null
reg.exe delete "HKLM\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHTTPS" /f 2>$null | Out-Null
reg.exe delete "HKLM\SYSTEM\CurrentControlSet\Services\Dnscache\Parameters" /v EnableAutoDoh /f 2>$null | Out-Null
if (-not $Silent) { Write-Host "[OK] Removed browser DoH Group Policy overrides." -ForegroundColor Green }

# 5. Flush Windows DNS resolver cache
ipconfig.exe /flushdns | Out-Null
if (-not $Silent) {
    Write-Host "[OK] Flushed Windows DNS cache." -ForegroundColor Green
    Write-Host ""
    Write-Host "Network settings have been fully restored!" -ForegroundColor Cyan
}
exit 0
