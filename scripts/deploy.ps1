param([switch]$IncludeBot, [switch]$LocalTest)
$ErrorActionPreference = 'Stop'
if ($env:ALLOW_DATABASE_MIGRATIONS -ne '1') {
    throw 'Review the migrations against a restored backup, then set ALLOW_DATABASE_MIGRATIONS=1 for this deployment.'
}
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw 'Install a supported Docker engine with Linux containers first.' }
$taskDeploymentRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
Push-Location $taskDeploymentRoot
try {
    $taskSettingsFile = if ($LocalTest) { '.env.test' } else { '.env.production' }
    $taskOverrideFile = if ($LocalTest) { 'compose.local.yaml' } else { 'compose.production.yaml' }
    if (-not (Test-Path -LiteralPath $taskSettingsFile)) { throw "Configure $taskSettingsFile and secrets/ first." }
    $taskComposeArguments = @('compose', '--env-file', $taskSettingsFile, '-f', 'compose.yaml', '-f', $taskOverrideFile)
    if ($LocalTest) { $taskComposeArguments += @('--project-name', 'oasis-test') }
    if ($IncludeBot) { $taskComposeArguments += @('--profile', 'bot') }
    function Invoke-OasisCompose {
        param([string[]]$CommandArguments)
        & docker @taskComposeArguments @CommandArguments
        if ($LASTEXITCODE -ne 0) { throw "Docker Compose failed with exit code $LASTEXITCODE. Deployment stopped." }
    }
    Invoke-OasisCompose @('config', '--quiet')
    $taskImageCommand = if ($LocalTest) { 'build' } else { 'pull' }
    $taskImageServices = @($taskImageCommand, 'web', 'migrate')
    if ($IncludeBot) { $taskImageServices += 'bot' }
    Invoke-OasisCompose $taskImageServices
    Invoke-OasisCompose @('up', '-d', '--wait', 'db')
    Invoke-OasisCompose @('up', '--no-deps', '--force-recreate', '--exit-code-from', 'migrate', 'migrate')
    $taskRunServices = @('up', '-d', 'web')
    if (-not $LocalTest) { $taskRunServices += 'proxy' }
    if ($IncludeBot) { $taskRunServices += 'bot' }
    Invoke-OasisCompose $taskRunServices
    Invoke-OasisCompose @('ps')
} finally { Pop-Location }
