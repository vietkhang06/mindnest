$ErrorActionPreference = 'Stop'
$secretRoot = Join-Path $PSScriptRoot 'secrets\staging'
if (Test-Path -LiteralPath $secretRoot) { throw 'Staging secret files already exist. Move them to a secure backup before regenerating.' }
New-Item -ItemType Directory -Path $secretRoot -Force | Out-Null
function New-HexSecret([int]$bytes) {
  $buffer = New-Object byte[] $bytes
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($buffer) } finally { $rng.Dispose() }
  return [BitConverter]::ToString($buffer).Replace('-','').ToLowerInvariant()
}
function Write-Secret([string]$name,[string]$value) {
  [IO.File]::WriteAllText((Join-Path $secretRoot $name),$value,[Text.UTF8Encoding]::new($false))
}
$admin = New-HexSecret 32
$app = New-HexSecret 32
$redis = New-HexSecret 32
$token = New-HexSecret 64
$connectorKey = New-HexSecret 32
$githubWebhook = New-HexSecret 32
Write-Secret 'postgres_admin_password' $admin
Write-Secret 'app_database_password' $app
Write-Secret 'redis_password' $redis
Write-Secret 'access_token_secret' $token
Write-Secret 'connector_encryption_key' $connectorKey
Write-Secret 'github_webhook_secret' $githubWebhook
Write-Secret 'agent_api_key' ''
Write-Secret 'database_url' "postgres://mindnest_app:${app}@postgres:5432/mindnest"
Write-Secret 'redis_url' "redis://:${redis}@redis:6379"
Write-Secret 'migration_database_url' "postgres://mindnest:${admin}@postgres:5432/mindnest"
Write-Host 'Local file-backed staging secrets created under backend/secrets/staging.'
Write-Host 'These files are git-ignored and mounted read-only. For hosted production, move them to the platform secret manager.'
