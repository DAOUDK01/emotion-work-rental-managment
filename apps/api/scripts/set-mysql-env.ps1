# Points apps/api/.env at the MySQL databases on cPanel (through the SSH tunnel on 127.0.0.1:3307).
# Asks for the database password and the old production Neon address; nothing is printed.
# Old database lines are kept, commented out with "# old: ".
$ErrorActionPreference = 'Stop'
$envFile = Join-Path $PSScriptRoot '..\.env'

$secure = Read-Host 'Password of the MySQL user emotionw_app' -AsSecureString
$password = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
  [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
$neon = Read-Host 'Production Neon address (Railway > api > Variables > DATABASE_URL, starts with postgresql://)'
if (-not $password) { throw 'No password entered.' }
if (-not $neon.StartsWith('postgres')) { throw 'The Neon address must start with postgresql://' }

$pw = [uri]::EscapeDataString($password)
$base = "mysql://emotionw_app:$pw@127.0.0.1:3307"
$names = 'DATABASE_URL', 'DIRECT_URL', 'TEST_DATABASE_URL', 'COPY_TO_MYSQL_URL', 'COPY_FROM_POSTGRES_URL'

$lines = @()
if (Test-Path $envFile) {
  foreach ($line in [IO.File]::ReadAllLines($envFile)) {
    $name = ($line -split '=', 2)[0].Trim()
    if ($names -contains $name) { $lines += "# old: $line" } else { $lines += $line }
  }
}
$lines += ''
$lines += '# MySQL on cPanel, through the SSH tunnel (127.0.0.1:3307)'
$lines += "DATABASE_URL=$base/emotionw_dev"
$lines += "TEST_DATABASE_URL=$base/emotionw_test"
$lines += "COPY_TO_MYSQL_URL=$base/emotionw_app"
$lines += "COPY_FROM_POSTGRES_URL=$neon"
[IO.File]::WriteAllLines((Resolve-Path $envFile), $lines, (New-Object Text.UTF8Encoding $false))
Write-Host 'apps/api/.env updated.' -ForegroundColor Green
