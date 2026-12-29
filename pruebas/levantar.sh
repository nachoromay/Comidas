#!/bin/bash
# Borra y crea la base LOCAL de pruebas (nunca toca Supabase).
cd "$(dirname "$0")/.."; P="psql -h /tmp/pgc -p 5544 -U postgres -v ON_ERROR_STOP=1 -q"
[ -f /tmp/loc.pids ] && kill $(cat /tmp/loc.pids) 2>/dev/null; sleep .5
$P -c "drop database if exists comidas with (force)" -c "drop role if exists anon" -c "drop role if exists authenticated" -c "drop role if exists service_role" -c "create database comidas"
$P -d comidas -f pruebas/base_local.sql -f supabase/migrations/001_base.sql -f supabase/migrations/002_secciones_platos_peso.sql -f supabase/migrations/003_aprendizaje.sql -f pruebas/usda_muestra.sql
$P -d comidas -c "insert into auth.users(email,clave_hash) values ('prueba@local.test', encode(sha256('$CLAVE_PRUEBA'),'hex'))"
node pruebas/servidor_local.mjs >/tmp/loc1.log 2>&1 & echo $! >/tmp/loc.pids; sleep 1
SUPABASE_URL=http://localhost:54321 SUPABASE_ANON_KEY=sb_publishable_local SUPABASE_SERVICE_ROLE_KEY=$(cat /tmp/servicio.jwt) GROQ_API_KEY=x DENO_SERVE_ADDRESS=tcp:127.0.0.1:8001 node_modules/.bin/deno run -A pruebas/funcion_local.ts >/tmp/loc2.log 2>&1 & echo $! >>/tmp/loc.pids; sleep 3
curl -s --noproxy localhost -o /dev/null -w 'app %{http_code}\n' localhost:8080/comidas/; curl -s --noproxy localhost -w ' funcion sin sesion %{http_code}\n' -X POST localhost:54321/functions/v1/analizar -d '{}'
