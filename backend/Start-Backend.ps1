$ErrorActionPreference = 'Stop'
$backend = $PSScriptRoot
Push-Location $backend
try {
  docker compose up -d --wait
  npm run db:migrate

  $ready = $false
  try { $null = Invoke-RestMethod 'http://127.0.0.1:38701/health/ready' -TimeoutSec 2; $ready = $true } catch { }
  $runtime = Join-Path $backend '.runtime'
  New-Item -ItemType Directory -Path $runtime -Force | Out-Null
  $node = (Get-Command node.exe).Source
  if (-not $ready) {
    $api = Start-Process -FilePath $node -ArgumentList @('--env-file=.env','dist/server.js') -WorkingDirectory $backend -WindowStyle Hidden -PassThru
    Set-Content -LiteralPath (Join-Path $runtime 'api.pid') -Value $api.Id -Encoding ascii
  }
  $workerPidFile = Join-Path $runtime 'worker.pid'
  $workerAlive = $false
  if (Test-Path -LiteralPath $workerPidFile) {
    try {
      $pidValue = [int](Get-Content -LiteralPath $workerPidFile -Raw)
      $process = Get-CimInstance Win32_Process -Filter "ProcessId = $pidValue" -ErrorAction Stop
      $workerAlive = $process.CommandLine -like '*dist/worker.js*'
    } catch { }
  }
  if (-not $workerAlive) {
    $worker = Start-Process -FilePath $node -ArgumentList @('--env-file=.env','dist/worker.js') -WorkingDirectory $backend -WindowStyle Hidden -PassThru
    Set-Content -LiteralPath $workerPidFile -Value $worker.Id -Encoding ascii
  }
  $deadline = (Get-Date).AddSeconds(30)
  do {
    try { $health = Invoke-RestMethod 'http://127.0.0.1:38701/health/ready' -TimeoutSec 2; break } catch { Start-Sleep -Milliseconds 500 }
  } while ((Get-Date) -lt $deadline)
  if (-not $health -or $health.status -ne 'ready') { throw 'API readiness check failed. Inspect backend logs and service status.' }
  Write-Host 'mindNest backend ready: http://127.0.0.1:38701'
  Write-Host 'To stop API/worker and local services, run backend\Stop-Backend.ps1.'
} finally { Pop-Location }
