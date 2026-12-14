#define MyAppName "Shomer"
#define MyAppVersion "1.0.0"
#define MyAppPublisher "Shomer Content Protection"
#define MyAppURL "https://shomer-plus.onrender.com"
#define MyAppExeName "Shomer.exe"

[Setup]
AppId={{8F4B9A2C-3D1E-4C7A-9B2F-1E6A5C8D4F90}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}
AppUpdatesURL={#MyAppURL}
DefaultDirName={autopf}\{#MyAppName}
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
OutputDir=..\..\apps\web\public\downloads
OutputBaseFilename=ShomerSetup
SetupIconFile=assets\shomer.ico
UninstallDisplayIcon={app}\{#MyAppExeName}
Compression=lzma2/fast
SolidCompression=yes
WizardStyle=modern
ShowLanguageDialog=yes
UsePreviousLanguage=no

[Languages]
Name: "hebrew"; MessagesFile: "compiler:Languages\Hebrew.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"
Name: "startup"; Description: "Launch Shomer automatically when Windows starts / הפעל את שומר אוטומטית עם הדלקת Windows"; GroupDescription: "{cm:AdditionalIcons}"

[InstallDelete]
Type: files; Name: "{localappdata}\Shomer\state.json"

[Files]
Source: "publish-app\{#MyAppExeName}"; DestDir: "{app}"; Flags: ignoreversion
Source: "assets\shomer.ico"; DestDir: "{app}"; Flags: ignoreversion
Source: "Reset-ShomerNetwork.ps1"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\..\lists\builder\dist\adult.txt"; DestDir: "{app}\lists"; Flags: ignoreversion skipifsourcedoesntexist
Source: "..\..\lists\builder\dist\malware.txt"; DestDir: "{app}\lists"; Flags: ignoreversion skipifsourcedoesntexist
Source: "..\..\lists\builder\dist\gambling.txt"; DestDir: "{app}\lists"; Flags: ignoreversion skipifsourcedoesntexist
Source: "..\..\lists\builder\dist\vpn_bypass.txt"; DestDir: "{app}\lists"; Flags: ignoreversion skipifsourcedoesntexist

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\shomer.ico"
Name: "{group}\Shomer - Emergency Network Reset"; Filename: "{app}\{#MyAppExeName}"; Parameters: "--emergency-reset"; IconFilename: "{app}\shomer.ico"
Name: "{group}\{cm:UninstallProgram,{#MyAppName}}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\shomer.ico"; Tasks: desktopicon

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "Shomer"; ValueData: """{app}\{#MyAppExeName}"" --minimized"; Flags: uninsdeletevalue; Tasks: startup

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent

[UninstallRun]
Filename: "{app}\{#MyAppExeName}"; Parameters: "--uninstall-cleanup --silent"; Flags: runhidden waituntilterminated; RunOnceId: "ShomerUninstallCleanup"
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\Reset-ShomerNetwork.ps1"" -Silent"; Flags: runhidden waituntilterminated; RunOnceId: "ShomerResetNetworkFallback"
