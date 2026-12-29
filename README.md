# Comidas

App personal (PWA para iPhone) para registrar comidas con foto y seguir un volumen limpio. Supabase es la única fuente de verdad.

App: https://nachoromay.github.io/Comidas/

## Qué hace
- Hoy: lo que falta de calorías y proteína, y secciones de desayuno, almuerzo, merienda, snacks y cena con lo sugerido para cada una.
- Carga por foto, por texto, a mano, o repitiendo una comida o un plato guardado con un toque. Las recetas guardan cuántas porciones rinden.
- Sin conexión, lo cargado queda "Pendiente" en el teléfono y se envía una sola vez al volver.
- Peso: con 2 o 3 semanas de datos propone ±150 kcal en carbohidratos. Siempre pide confirmación.
- Exporta todo en JSON y CSV.

## Qué hay
- `docs/`: la app (GitHub Pages, rama `main`, carpeta `/docs`). Al publicar cambios, subir `VERSION` en `docs/sw.js`.
- `docs/plan.js`: metas por sección, reparto, sugerencias y regla de ajuste por peso.
- `supabase/migrations/`: tablas, RLS y funciones, en orden. Ya aplicadas en el proyecto Comidas.
- `supabase/functions/analizar/`: análisis con IA. Exige sesión y corta a los 20 por día.
- `supabase/lector_usda.ts`: con qué se cargaron los 7.831 alimentos de USDA FoodData Central (Foundation y SR Legacy).
- `pruebas/`: `npm i`, Postgres 16 en `/tmp/pgc` puerto 5544, y después
  `CLAVE_PRUEBA=local-solo-prueba pruebas/levantar.sh && python3 pruebas/app_prueba.py`, `node pruebas/plan_prueba.mjs` y `npx deno run -A pruebas/logica_prueba.ts`.

## Claves
Nunca van en el código ni en el chat, solo como secretos de Supabase (Edge Functions, Secrets):
- `GROQ_API_KEY`: gratis, sin tarjeta. Modelo `qwen/qwen3.8-27b`. El plan gratis permite unas 2 fotos por minuto; si se satura, el servidor espera y reintenta.
- `ANTHROPIC_API_KEY`: opcional. Si está cargada, la app usa `claude-sonnet-5-6` en lugar de Groq.

La clave de `docs/config.js` es la pública de Supabase: sin sesión iniciada no permite leer ni escribir nada.
