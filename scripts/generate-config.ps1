$projectRoot = Split-Path -Parent $PSScriptRoot
$envPath = Join-Path $projectRoot ".env"
$configPath = Join-Path $projectRoot "public\config.js"

if (-not (Test-Path $envPath)) {
  throw ".env file not found at $envPath"
}

$vars = @{}
Get-Content $envPath | ForEach-Object {
  $line = $_.Trim()
  if ($line -eq "" -or $line.StartsWith("#")) { return }

  $parts = $line.Split('=', 2)
  if ($parts.Count -eq 2) {
    $key = $parts[0].Trim()
    $value = $parts[1].Trim()
    $vars[$key] = $value
  }
}

if (-not $vars.ContainsKey("SUPABASE_URL") -or -not $vars.ContainsKey("SUPABASE_ANON_KEY")) {
  throw "SUPABASE_URL and SUPABASE_ANON_KEY are required in .env"
}

# Escape backslashes and quotes to keep valid JS string literals.
$url = $vars["SUPABASE_URL"].Replace("\", "\\").Replace('"', '\"')
$anon = $vars["SUPABASE_ANON_KEY"].Replace("\", "\\").Replace('"', '\"')

$content = @"
// Auto-generated from .env by generate-config.ps1
// Client-safe configuration only. Never place service role key in frontend files.
window.SUPABASE_URL = "$url";
window.SUPABASE_ANON_KEY = "$anon";
"@

Set-Content -Path $configPath -Value $content -Encoding utf8
Write-Output "Generated $configPath from $envPath"
