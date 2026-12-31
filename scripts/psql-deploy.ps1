param(
  [Parameter(Mandatory=$false)][string]$PgConn = $env:PG_CONN
)

if (-not $PgConn) {
  Write-Host "请通过环境变量 PG_CONN 提供 Postgres 连接字符串，或用 -PgConn 参数传入。"
  exit 1
}

$scriptPath = Split-Path -Parent $MyInvocation.MyCommand.Path
$sqlFile = Join-Path $scriptPath "..\supabase-cis-v2.sql"

Write-Host "正在使用 psql 连接： $PgConn"
& psql $PgConn -f $sqlFile
