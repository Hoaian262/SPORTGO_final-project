$ErrorActionPreference = 'Stop'
$path = Join-Path $PSScriptRoot '.env'
if (Test-Path -LiteralPath $path) { throw 'docker/.env already exists. Keep it for the existing volumes.' }
$values = Get-Content (Join-Path $PSScriptRoot '.env.example') | ForEach-Object {
    if ($_ -match '^DEV_(DB_PASSWORD|JWT_SECRET|PGADMIN_PASSWORD|DEMO_PASSWORD)=$') {
        $_ + [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
    } else { $_ }
}
$values | Set-Content -LiteralPath $path -Encoding ASCII
