param(
    [ValidateSet('menu','start','stop','web','bot','both','status','check')]
    [string]$Action = 'menu',
    [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$composeArgs = @('compose', '-p', 'oasis-test', '--env-file', '.env.test',
    '-f', 'compose.yaml', '-f', 'compose.local.yaml', '--profile', 'bot')
$site = 'http://localhost:3100/'

function Invoke-OasisLocalCompose([string[]]$Commands) {
    & docker @composeArgs @Commands
    if ($LASTEXITCODE -ne 0) { throw "Docker Compose failed ($($Commands -join ' ')). Check the output above." }
}

function Test-OasisEngine {
    # Native stderr from a stopped engine must not terminate Windows PowerShell.
    $ErrorActionPreference = 'Continue'
    $platform = & docker info --format '{{.OSType}}' 2>$null
    if ($LASTEXITCODE -ne 0) { return $false }
    if ($platform -ne 'linux') { throw 'Switch Docker Desktop to Linux containers first.' }
    return $true
}

function Start-OasisDesktop {
    if (Test-OasisEngine) { return }
    if (-not (Get-Process -Name 'Docker Desktop' -ErrorAction SilentlyContinue)) {
        $desktop = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
        if (-not (Test-Path -LiteralPath $desktop)) { throw 'Open Docker Desktop manually, then try again.' }
        Start-Process -FilePath $desktop -WindowStyle Hidden
    }
    Write-Host 'Waiting for Docker Desktop to start...'
    $deadline = (Get-Date).AddMinutes(3)
    do {
        Start-Sleep -Seconds 3
        if (Test-OasisEngine) { return }
    } while ((Get-Date) -lt $deadline)
    throw 'Docker did not become ready. Check Docker Desktop and try again.'
}

function Invoke-OasisLocalAction([string]$Choice) {
    if ($Choice -eq 'check') {
        & (Join-Path $PSScriptRoot 'check-prerequisites.ps1')
        return
    }
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw 'Docker Desktop is required. Select 6 for diagnostics.' }
    if (-not (Test-Path -LiteralPath '.env.test')) { throw 'Missing .env.test. Select 6 for diagnostics.' }
    $env:OASIS_TEST_SETTINGS_FILE = '.env.test'
    $env:ALLOW_DATABASE_MIGRATIONS = '0'
    if ($Choice -in 'stop','status') {
        if (-not (Test-OasisEngine)) { Write-Host 'Docker is not running.'; return }
        switch ($Choice) {
            'stop' { Invoke-OasisLocalCompose @('stop','web','bot','db') }
            'status' { Invoke-OasisLocalCompose @('ps','--all') }
        }
        return
    }

    Start-OasisDesktop
    Invoke-OasisLocalCompose @('config','--quiet')
    # Never silently initialise a blank database or run the migration job.
    $volume = & docker volume ls --filter 'name=^oasis-test_db_data$' --format '{{.Name}}'
    if ($LASTEXITCODE -ne 0 -or $volume -ne 'oasis-test_db_data') {
        throw 'Existing oasis-test database volume not found. Check the Docker context and local setup before continuing.'
    }
    if ($Choice -ne 'start') {
        $targets = if ($Choice -eq 'both') { 'web','bot' } else { $Choice }
        Invoke-OasisLocalCompose (@('build') + $targets)
    }
    Invoke-OasisLocalCompose @('up','-d','--no-recreate','--wait','--wait-timeout','180','db')
    Invoke-OasisLocalCompose @('up','-d','--no-deps','--wait','--wait-timeout','180','web','bot')
    Write-Host "Virtual Oasis is ready at $site" -ForegroundColor Green
    if (-not $NoBrowser) { Start-Process $site }
}

$previousSettings = $env:OASIS_TEST_SETTINGS_FILE
$previousMigrations = $env:ALLOW_DATABASE_MIGRATIONS
Push-Location -LiteralPath (Join-Path $PSScriptRoot '..')
try {
    if ($Action -ne 'menu') { Invoke-OasisLocalAction $Action; return }
    $choices = @('start','web','bot','both','status','check','stop')
    while ($true) {
        Write-Host "`n  Virtual Oasis  |  Local testing" -ForegroundColor Cyan
        Write-Host @'
  1  Start everything and open the website (Enter)
  2  Rebuild website
  3  Rebuild bot
  4  Rebuild both
  5  Show status
  6  Check prerequisites (read only)
  7  Stop local services
  0  Exit menu (leave services running)
'@
        $answer = Read-Host 'Choose an option'
        if ($answer -eq '0') { break }
        if ($answer -eq '') { $answer = '1' }
        if ($answer -notmatch '^[1-7]$') { continue }
        try { Invoke-OasisLocalAction $choices[([int]$answer - 1)] }
        catch { Write-Host $_.Exception.Message -ForegroundColor Red }
    }
} finally {
    $env:OASIS_TEST_SETTINGS_FILE = $previousSettings
    $env:ALLOW_DATABASE_MIGRATIONS = $previousMigrations
    Pop-Location
}
