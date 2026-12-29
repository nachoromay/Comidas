# Comidas

PWA personal para registrar comidas con foto. Fase 1 programada y probada en local. Supabase es la única fuente de verdad.

## Qué hay
- `docs/`: la app que se instala en el iPhone. Se publica con GitHub Pages (rama `main`, carpeta `/docs`). Al publicar cambios, subir `VERSION` en `docs/sw.js`.
- `supabase/migrations/001_base.sql`: tablas, RLS y funciones. **Ya aplicado** en el proyecto Comidas (`ogqasnnpnmblullywxsq`, París).
- `supabase/functions/analizar/`: análisis con IA. **Ya publicada**. Exige sesión y corta a los 20 por día.
- `supabase/carga_usda.sql`: carga de USDA FoodData Central. Corre sola una vez por hora (tarea `usda`) y se apaga al completar 39 páginas.
- `pruebas/`: pruebas automáticas. Necesitan Postgres 16 en `/tmp/pgc` puerto 5544, `npm i`, y `CLAVE_PRUEBA=local-solo-prueba pruebas/levantar.sh && python3 pruebas/app_prueba.py`.

## Claves
Nunca van en el código ni en el chat, solo como secretos de Supabase (Edge Functions, Secrets):
- `GROQ_API_KEY`: gratis, sin tarjeta. Modelo `qwen/qwen3.8-27b`.
- `ANTHROPIC_API_KEY`: opcional. Si está cargada, la app usa `claude-sonnet-5-6` en lugar de Groq.

La clave de `docs/config.js` es la pública de Supabase: sin sesión iniciada no permite leer ni escribir nada.

La fase 2 no está empezada.
