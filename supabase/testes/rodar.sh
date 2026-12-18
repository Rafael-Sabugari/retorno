#!/usr/bin/env bash
# Roda as migrações + testes de RLS num Postgres temporário (sem precisar do Supabase).
set -euo pipefail
cd "$(dirname "$0")/.."
PGBIN=$(ls -d /usr/lib/postgresql/*/bin | tail -1)
DIR=$(mktemp -d); PORT=55432
RUN=()
if [ "$(id -u)" = 0 ]; then chmod 777 "$DIR"; RUN=(sudo -u postgres); fi
"${RUN[@]}" "$PGBIN/initdb" -D "$DIR/data" -U postgres >/dev/null
"${RUN[@]}" "$PGBIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR" -l "$DIR/log" -w start >/dev/null
parar() { "${RUN[@]}" "$PGBIN/pg_ctl" -D "$DIR/data" stop >/dev/null || true; rm -rf "$DIR"; }
trap parar EXIT
P=(psql -h "$DIR" -p "$PORT" -U postgres -v ON_ERROR_STOP=1 -q)
"${P[@]}" -f testes/stub_auth.sql
for f in migrations/*.sql; do "${P[@]}" -f "$f"; done
"${P[@]}" -f testes/rls.sql
