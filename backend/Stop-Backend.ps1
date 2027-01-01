$ErrorActionPreference = 'Stop'
foreach ($name in @('api.pid','worker.pid')) {
  $path = Join-Path $PSScriptRoot (Join-Path '.runtime' $name)
  if (Test-Path -LiteralPath $path) {
    try {
      $pidValue = [int](Get-Content -LiteralPath $path -Raw)
      $process = Get-CimInstance Win32_Process -Filter "ProcessId = $pidValue" -ErrorAction Stop
      $expected = if ($name -eq 'api.pid') { 'dist/server.js' } else { 'dist/worker.js' }
      if ($process.CommandLine -like "*$expected*") { Stop-Process -Id $pidValue -ErrorAction Stop }
    } catch { }
    Remove-Item -LiteralPath $path -Force
  }
}
docker compose stop
Write-Host 'mindNest API, worker, PostgreSQL and Redis stopped.'
