# Local diagnostics only. Never echo environment values, credentials or native stderr.
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
$counts = @{ PASS = 0; FAIL = 0; SKIP = 0 }
$actions = [System.Collections.Generic.List[string]]::new()

function Show-OasisCheck([string]$Name, $Passed, [string]$Advice) {
    if ($null -eq $Passed) { $state = 'SKIP'; $color = 'DarkGray' }
    elseif ($Passed) { $state = 'PASS'; $color = 'Green' }
    else { $state = 'FAIL'; $color = 'Yellow' }
    $counts[$state]++
    Write-Host "  [$state] $Name" -ForegroundColor $color
    if ($state -ne 'PASS' -and $Advice -and !$actions.Contains($Advice)) { $actions.Add($Advice) }
}

function Test-OasisSecret([string]$Name, [string]$Pattern = '\S') {
    try {
        $value = [IO.File]::ReadAllText((Join-Path $root "secrets\$Name")).Trim()
        return $value -match $Pattern
    } catch { return $false }
}

Write-Host "`n  SYSTEM" -ForegroundColor Cyan
function Read-OasisSystemInfo([string]$ClassName) {
    try { Get-CimInstance -ClassName $ClassName -ErrorAction Stop } catch { return $null }
}
$os = Read-OasisSystemInfo Win32_OperatingSystem
$machine = Read-OasisSystemInfo Win32_ComputerSystem
$cpu = Read-OasisSystemInfo Win32_Processor
$windows = if ($os) { $os.ProductType -eq 1 -and [int]$os.BuildNumber -ge 19045 -and [Environment]::Is64BitOperatingSystem }
Show-OasisCheck "Windows desktop $($os.Caption)" $windows 'Review Windows requirements at https://docs.docker.com/desktop/setup/install/windows-install/'
$virtual = if ($machine.HypervisorPresent) { $true } elseif ($cpu) { $cpu.VirtualizationFirmwareEnabled -contains $true }
Show-OasisCheck 'Hardware virtualisation or active hypervisor' $virtual 'Check firmware virtualisation or nested virtualisation in your VM settings.'
# Avoid invoking the Windows wsl.exe installation stub on a fresh machine.
$hasKernel = (Test-Path -LiteralPath "$env:ProgramFiles\WSL\tools\kernel") -or
    (Test-Path -LiteralPath "$env:windir\System32\lxss\tools\kernel")
if (!$hasKernel -and (Get-Command Get-AppxPackage -ErrorAction SilentlyContinue)) {
    $hasKernel = [bool](Get-AppxPackage MicrosoftCorporationII.WindowsSubsystemForLinux -ErrorAction SilentlyContinue)
}
Show-OasisCheck 'WSL 2 installation detected' $hasKernel 'Check WSL with wsl --version. For the WSL backend see https://learn.microsoft.com/windows/wsl/install'
$desktop = (Test-Path -LiteralPath "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe") -or
    (Test-Path -LiteralPath "$env:LOCALAPPDATA\Programs\DockerDesktop\Docker Desktop.exe") -or
    [bool](Get-Process -Name 'Docker Desktop' -ErrorAction SilentlyContinue)
$install = 'Check Docker Desktop installation and PATH. https://docs.docker.com/desktop/setup/install/windows-install/'
Show-OasisCheck 'Docker Desktop detected' $desktop $install
$cli = [bool](Get-Command docker -ErrorAction SilentlyContinue)
Show-OasisCheck 'Docker CLI on PATH' $cli $install
$engine = $null
$compose = $null
if ($cli) {
    $version = & docker compose version --short 2>$null
    $compose = $LASTEXITCODE -eq 0 -and $version -match '(\d+\.\d+\.\d+)' -and [version]$Matches[1] -ge [version]'2.24.4'
    $platform = & docker info --format '{{.OSType}}' 2>$null
    $engine = $LASTEXITCODE -eq 0 -and $platform -eq 'linux'
}
Show-OasisCheck 'Docker Compose 2.24.4 or newer' $compose $(if ($cli) { 'Update Docker Desktop to include a compatible Compose version.' })
Show-OasisCheck 'Linux Docker engine reachable' $engine $(if ($cli) { 'Open Docker Desktop, select Linux containers and check your Docker context. Then run option 6 again.' })

Write-Host "`n  LOCAL CONFIGURATION (presence and format only)" -ForegroundColor Cyan
$settings = @{}
$file = Join-Path $root '.env.test'
$lines = Get-Content -LiteralPath $file -ErrorAction SilentlyContinue
foreach ($line in $lines) {
    if ($line -match '^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$') {
        $settings[$Matches[1]] = ($Matches[2] -replace '\s+#.*$','').Trim().Trim('"',"'")
    }
}
$configured = $settings.APP_URL -eq 'http://localhost:3100' -and $settings.OASIS_LOCAL_TEST -eq '1'
Show-OasisCheck '.env.test with local mode and localhost:3100' $configured 'Check .env.test against .env.test.example and the local setup in docs/DEPLOYMENT.md.'
$roles = @('MEMBER','EVENT_HOST','COMMUNITY_GUIDE','MODERATOR','ADMIN' | ForEach-Object { $settings["ROLE_${_}_ID"] } | Where-Object { $_ })
$validRoles = $roles.Count -gt 0 -and !($roles -notmatch '^\d{17,20}$') -and @($roles | Select-Object -Unique).Count -eq $roles.Count
Show-OasisCheck 'Discord test guild and role IDs' ($settings.OASIS_GUILD_ID -match '^\d{17,20}$' -and $validRoles) 'Set the test guild ID and at least one distinct role ID in .env.test.'
Show-OasisCheck 'Discord OAuth client ID and secret' ($settings.DISCORD_CLIENT_ID -match '^\d{17,20}$' -and (Test-OasisSecret discord_client_secret)) 'Check DISCORD_CLIENT_ID and secrets/discord_client_secret for the test application.'
Show-OasisCheck 'Discord bot token present' (Test-OasisSecret discord_bot_token) 'Check secrets/discord_bot_token for the test bot.'
$missing = @('mysql_root_password','mysql_bot_password','mysql_web_password','mysql_migrate_password' | Where-Object { !(Test-OasisSecret $_) })
$badUrls = @('bot','web','migrate' | Where-Object { !(Test-OasisSecret "${_}_database_url" "^mysql://oasis_${_}:[^@]+@db:3306/oasisbot(\?|$)") })
Show-OasisCheck 'Local database passwords and connection URLs' (!$missing.Count -and !$badUrls.Count) 'Check the MySQL passwords and database URLs in secrets/. Preserve credentials for an existing volume.'
$keys = (Test-OasisSecret token_encryption_key '^[a-f0-9]{64}$') -and (Test-OasisSecret draft_key '^[a-f0-9]{64}$')
Show-OasisCheck 'Session and bot API keys' $keys 'Restore the local token_encryption_key and draft_key files from your secure backup, or follow first-time setup.'
$mounts = @('google_calendar_credentials.json','vrc_username','vrc_password' | Where-Object { !(Test-Path -LiteralPath (Join-Path $root "secrets\$_") -PathType Leaf) })
Show-OasisCheck 'Optional integration files available for mounting' (!$mounts.Count) 'Check the Google and VRChat placeholder files in secrets/. The integrations can remain disabled.'

Write-Host "`n  LOCAL DOCKER RESOURCES" -ForegroundColor Cyan
$volume = $null
$ownPort = $false
if ($engine) {
    & docker volume inspect oasis-test_db_data --format '{{.Name}}' 2>$null | Out-Null
    $volume = $LASTEXITCODE -eq 0
    $ownPort = [bool](& docker ps --filter 'label=com.docker.compose.project=oasis-test' --filter 'label=com.docker.compose.service=web' --format '{{.Ports}}' 2>$null | Select-String '127\.0\.0\.1:3100->3000/tcp')
}
Show-OasisCheck 'Existing local database volume' $volume $(if ($engine) { 'Check the Docker context and restore or initialise the test database before starting. Do not delete existing volumes.' })
$tag = if ($env:RELEASE_TAG) { $env:RELEASE_TAG } elseif ($settings.RELEASE_TAG) { $settings.RELEASE_TAG } else { 'local' }
foreach ($service in 'web','bot') {
    $available = $null
    if ($engine -and $lines) {
        & docker image inspect "oasis-${service}:$tag" --format '{{.Id}}' 2>$null | Out-Null
        $available = $LASTEXITCODE -eq 0
    }
    Show-OasisCheck "Local $service image" $available $(if ($null -ne $available) { 'After configuration and database setup, use option 4 to build both images.' })
}
try {
    $listeners = [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()
    $free = !($listeners | Where-Object { $_.Port -eq 3100 -and $_.Address.ToString() -in '127.0.0.1','0.0.0.0','::' })
    Show-OasisCheck 'Port 3100 free or assigned to the local website' ($free -or $ownPort) 'Identify the other listener on port 3100 and free the port before starting Oasis.'
} catch { Show-OasisCheck 'Port 3100' $null 'Check port 3100 manually with Get-NetTCPConnection.' }

Write-Host "`n  $($counts.PASS) passed | $($counts.FAIL) failed | $($counts.SKIP) skipped"
if ($actions.Count) {
    Write-Host "`n  Recommended actions" -ForegroundColor Cyan
    foreach ($item in $actions) { Write-Host "  - $item" }
} else { Write-Host '  No action needed.' -ForegroundColor Green }
