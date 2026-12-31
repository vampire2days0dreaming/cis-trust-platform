#!/usr/bin/env bash
set -euo pipefail

PG_CONN=${PG_CONN:-${1:-}}
if [ -z "$PG_CONN" ]; then
  echo "请设置 PG_CONN 环境变量或将连接字符串作为第一个参数传入。"
  echo "示例： PG_CONN='postgresql://user:pass@host:5432/db' ./scripts/psql-deploy.sh"
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
SQL_FILE="$SCRIPT_DIR/../supabase-cis-v2.sql"

echo "使用连接： $PG_CONN"
psql "$PG_CONN" -f "$SQL_FILE"
