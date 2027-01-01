$ErrorActionPreference = 'Stop'
$port = 38467
$address = "http://127.0.0.1:$port"
$browser = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe","$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe","$env:LOCALAPPDATA\Microsoft\Edge\Application\msedge.exe","$env:ProgramFiles\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (!$browser) { throw 'Install Microsoft Edge or Google Chrome and reopen LeafStudy.cmd.' }
$profile = Join-Path $env:LOCALAPPDATA 'LeafStudy\DesktopProfile'
$urlArg = "--app=$address/index.html"
function Open-LeafStudy { Start-Process -FilePath $browser -ArgumentList @("--user-data-dir=`"$profile`"", $urlArg, '--no-first-run') }
try { $existing = (New-Object Net.WebClient).DownloadString("$address/health.txt") } catch { $existing = '' }
if ($existing.Trim() -eq 'leafstudy-desktop-1') { Open-LeafStudy; exit }
Add-Type -Path (Join-Path $PSScriptRoot 'LocalServer.cs')
[LeafServer]::Start((Join-Path $PSScriptRoot 'app'), $port)
Open-LeafStudy
Write-Host 'LeafStudy is running. Close the app to finish. Keep this window open while reading.'
while ([LeafServer]::IsActive()) { Start-Sleep -Seconds 5 }
