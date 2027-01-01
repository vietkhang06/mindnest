$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
  docker compose --env-file .env.staging -f docker-compose.staging.yml stop
  if ($LASTEXITCODE -ne 0) { throw 'Could not stop staging services.' }
  Write-Host 'Staging services stopped. Persistent volumes were kept.'
} finally { Pop-Location }
