param([switch]$Stop)
$ErrorActionPreference = 'Stop'
$taskRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$taskStatePath = Join-Path $taskRoot '.tools/oasis-ngrok.json'
if (Test-Path -LiteralPath $taskStatePath) {
    $taskState = Get-Content -LiteralPath $taskStatePath -Raw | ConvertFrom-Json
    $taskProcess = Get-Process -Id $taskState.pid -ErrorAction SilentlyContinue
    if ($taskProcess -and $taskProcess.ProcessName -eq 'ngrok' -and $taskProcess.StartTime.ToUniversalTime().Ticks.ToString() -eq $taskState.started) {
        if ($Stop) { Stop-Process -Id $taskProcess.Id; Write-Output 'Stopped the test website tunnel.' }
        else { Write-Output "Tunnel already running: $($taskState.url)" }
        return
    }
}
if ($Stop) { Write-Output 'The test website tunnel is already stopped.'; return }
$taskSettings = Get-Content -LiteralPath (Join-Path $taskRoot '.env.public-test')
$taskUrl = ($taskSettings | Where-Object { $_ -match '^OASIS_PUBLIC_URL=' }) -replace '^OASIS_PUBLIC_URL=', ''
$taskOrigin = [Uri]$taskUrl
if ($taskOrigin.Scheme -ne 'https' -or $taskOrigin.AbsolutePath -ne '/' -or $taskOrigin.Query -or $taskOrigin.Fragment -or $taskOrigin.UserInfo) { throw 'Configure a plain HTTPS OASIS_PUBLIC_URL in .env.public-test.' }
$taskHealth = Invoke-WebRequest -Uri 'http://127.0.0.1:3100/api/health' -TimeoutSec 10
if ($taskHealth.StatusCode -ne 200) { throw 'Start the healthy website on loopback port 3100 first.' }
$taskHandler = [System.Net.Http.HttpClientHandler]::new()
$taskHandler.AllowAutoRedirect = $false
$taskClient = [System.Net.Http.HttpClient]::new($taskHandler)
$taskClient.Timeout = [TimeSpan]::FromSeconds(10)
try {
    $taskLogin = $taskClient.GetAsync('http://127.0.0.1:3100/auth/login').GetAwaiter().GetResult()
    $taskCallback = [Uri]::EscapeDataString("$($taskOrigin.GetLeftPart([UriPartial]::Authority))/auth/callback")
    $taskLocation = $taskLogin.Headers.Location.AbsoluteUri
    $taskCookies = $taskLogin.Headers.GetValues('Set-Cookie') -join ';'
    if ($taskLogin.Headers.Location.Host -ne 'discord.com' -or -not $taskLocation.Contains("redirect_uri=$taskCallback") -or $taskCookies -notmatch '__Host-oasis_oauth=' -or $taskCookies -notmatch '(?i); secure' -or $taskCookies -notmatch '(?i); httponly') {
        throw 'Deploy the public HTTPS configuration before starting the tunnel.'
    }
} finally { $taskClient.Dispose(); $taskHandler.Dispose() }
$taskBinary = (Get-Command ngrok -ErrorAction Stop).Source
# Windows Store execution aliases may be inaccessible from automation sessions.
if ($taskBinary -like '*\Microsoft\WindowsApps\*') {
    $taskPackage = Get-AppxPackage ngrok.ngrok
    if ($taskPackage) { $taskBinary = Join-Path $taskPackage.InstallLocation 'ngrok.exe' }
}
New-Item -ItemType Directory -Force -Path (Join-Path $taskRoot '.tools') | Out-Null
# Disable request inspection so OAuth callback codes and cookies are not captured.
$taskProcess = Start-Process -FilePath $taskBinary -ArgumentList @('http', 'http://127.0.0.1:3100', '--url', $taskOrigin.GetLeftPart([UriPartial]::Authority), '--inspect=false', '--log=stdout', '--log-format=json') -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $taskRoot '.tools/ngrok.log') -RedirectStandardError (Join-Path $taskRoot '.tools/ngrok.stderr.log')
@{ pid = $taskProcess.Id; started = $taskProcess.StartTime.ToUniversalTime().Ticks.ToString(); url = $taskUrl } | ConvertTo-Json | Set-Content -LiteralPath $taskStatePath
Write-Output "Started the test website tunnel: $taskUrl"
Write-Output 'Keep this PC awake, Docker running, and this ngrok process running. Check .tools/ngrok.log if the link is unavailable.'
