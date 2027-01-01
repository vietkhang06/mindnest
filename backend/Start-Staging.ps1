$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
  $settings = Join-Path $PSScriptRoot '.env.staging'
  if (-not (Test-Path -LiteralPath $settings)) { throw 'Copy .env.staging.example to .env.staging and set MINDNEST_DOMAIN first.' }
  $domainLine = Get-Content -LiteralPath $settings | Where-Object { $_ -match '^MINDNEST_DOMAIN=' } | Select-Object -First 1
  $domain = if ($domainLine) { $domainLine.Substring('MINDNEST_DOMAIN='.Length).Trim() } else { '' }
  if ($domain -notmatch '^(?=.{4,253}$)[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])\.[A-Za-z]{2,63}$' -or $domain -eq 'staging.example.com') { throw 'Set MINDNEST_DOMAIN to a real public hostname with DNS pointed at this host.' }
  $secretRoot = Join-Path $PSScriptRoot 'secrets\staging'
  $required = @('postgres_admin_password','app_database_password','redis_password','access_token_secret','connector_encryption_key','github_webhook_secret','agent_api_key','database_url','redis_url','migration_database_url')
  $missing = @($required | Where-Object { -not (Test-Path -LiteralPath (Join-Path $secretRoot $_)) })
  if ($missing.Count) { throw 'Run backend\New-StagingSecrets.ps1 before starting staging.' }
  $compose = @('--env-file','.env.staging','-f','docker-compose.staging.yml')
  docker compose @compose build api
  if ($LASTEXITCODE -ne 0) { throw 'Image build failed.' }
  docker compose @compose up -d --wait postgres redis
  if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL/Redis did not become healthy.' }
  docker compose @compose run --rm migrate
  if ($LASTEXITCODE -ne 0) { throw 'Database migration failed.' }
  docker compose @compose run --rm provision-runtime-role
  if ($LASTEXITCODE -ne 0) { throw 'Runtime role provisioning failed.' }
  docker compose @compose up -d --wait api worker caddy
  if ($LASTEXITCODE -ne 0) { throw 'Staging services did not start.' }
  Write-Host "Staging is starting at https://$domain. Caddy needs public DNS and inbound ports 80/443 to issue its certificate."
} finally { Pop-Location }
