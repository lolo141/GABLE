#!/usr/bin/env bash
# Ejecuta las migraciones y los tests pgTAP contra un Postgres local (sin Supabase).
# Uso: supabase/tests/run-local.sh   (requiere psql, pgTAP y acceso como superusuario)
set -euo pipefail
DIR="$(cd "$(dirname "$0")/.." && pwd)"
DB="${GABLE_TEST_DB:-gable_test}"
PSQL=(psql -v ON_ERROR_STOP=1 -q -X)
"${PSQL[@]}" -d postgres -c "drop database if exists $DB" -c "create database $DB"
"${PSQL[@]}" -d "$DB" -f "$DIR/local-pg/auth_shim.sql"
for f in "$DIR"/migrations/*.sql; do "${PSQL[@]}" -d "$DB" -f "$f"; done
"${PSQL[@]}" -d "$DB" -c "create extension if not exists pgtap"
fail=0
for t in "$DIR"/tests/database/*.test.sql; do
  echo "== $(basename "$t")"
  out=$(psql -X -q -t -A -d "$DB" -v ON_ERROR_STOP=1 -f "$t" 2>&1) || fail=1
  echo "$out" | grep -E "^(not ok|ok|#|psql)" || true
  echo "$out" | grep -qE "^not ok|^# Looks like" && fail=1
done
exit $fail
